import hashlib
import secrets
import time
from typing import Any, Dict, List, Optional

from pymongo import ASCENDING, DESCENDING, MongoClient, ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.config import MONGODB_DB_NAME, MONGODB_URI
from app.credits import SIGNUP_BONUS_CREDITS

_client: Optional[MongoClient] = None


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def get_mongo_db():
    global _client
    if _client is None:
        _client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=5000)
    return _client[MONGODB_DB_NAME]


def init_db():
    db = get_mongo_db()
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.users.create_index([("api_key_hash", ASCENDING)])
    db.users.create_index([("oauth_identities", ASCENDING)], unique=True, partialFilterExpression={"oauth_identities": {"$type": "string"}})
    db.destinations.create_index([("user_id", ASCENDING)])
    db.jobs.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.jobs.create_index([("status", ASCENDING), ("created_at", ASCENDING)])
    db.transactions.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.transactions.create_index(
        [("paypal_order_id", ASCENDING)],
        unique=True,
        partialFilterExpression={"paypal_order_id": {"$type": "string"}},
    )
    db.transactions.create_index(
        [("cashfree_order_id", ASCENDING)],
        unique=True,
        partialFilterExpression={"cashfree_order_id": {"$type": "string"}},
    )
    db.feedback.create_index([("created_at", DESCENDING)])


def get_or_link_oauth_user(email: str, identity: str) -> Dict[str, Any]:
    """Resolve an OAuth-authenticated user and safely link legacy email records."""
    clean_email = email.strip().lower()
    db = get_mongo_db()
    existing = db.users.find_one({"oauth_identities": identity}, {"_id": 0})
    if existing:
        return existing

    existing = db.users.find_one({"email": clean_email}, {"_id": 0})
    if existing:
        db.users.update_one({"id": existing["id"]}, {"$addToSet": {"oauth_identities": identity}})
        return db.users.find_one({"id": existing["id"]}, {"_id": 0}) or existing

    now = time.time()
    user_id = f"usr_{secrets.token_hex(8)}"
    user = {
        "id": user_id,
        "email": clean_email,
        "oauth_identities": [identity],
        "credits": SIGNUP_BONUS_CREDITS,
        "credits_held": 0,
        "free_test_used": False,
        "created_at": now,
    }
    try:
        db.users.insert_one(user)
    except DuplicateKeyError:
        # Concurrent first sign-in for the same email/identity: resolve the winner.
        existing = db.users.find_one({"$or": [{"oauth_identities": identity}, {"email": clean_email}]}, {"_id": 0})
        if not existing:
            raise
        db.users.update_one({"id": existing["id"]}, {"$addToSet": {"oauth_identities": identity}})
        return db.users.find_one({"id": existing["id"]}, {"_id": 0}) or existing

    db.transactions.insert_one({
        "id": f"txn_{secrets.token_hex(6)}",
        "user_id": user_id,
        "description": "Welcome Bonus (50 credits + 1-min free test)",
        "amount_usd": 0.0,
        "credits_added": SIGNUP_BONUS_CREDITS,
        "status": "credited",
        "created_at": now,
    })
    return user


def get_user_by_api_key(raw_key: str) -> Optional[Dict[str, Any]]:
    if not raw_key:
        return None
    db = get_mongo_db()
    return db.users.find_one({"api_key_hash": hash_api_key(raw_key.strip())}, {"_id": 0})


def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    if not user_id:
        return None
    return get_mongo_db().users.find_one({"id": user_id}, {"_id": 0})


def list_destinations(user_id: str) -> List[Dict[str, Any]]:
    db = get_mongo_db()
    return list(
        db.destinations.find(
            {"user_id": user_id},
            {"_id": 0, "encrypted_access_key": 0, "encrypted_secret_key": 0},
        )
    )


def insert_destination(doc: Dict[str, Any]) -> None:
    get_mongo_db().destinations.insert_one(dict(doc))


def get_destination(dest_id: str, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    query: Dict[str, Any] = {"id": dest_id}
    if user_id is not None:
        query["user_id"] = user_id
    return get_mongo_db().destinations.find_one(query, {"_id": 0})


def delete_destination_doc(dest_id: str, user_id: str) -> None:
    get_mongo_db().destinations.delete_one({"id": dest_id, "user_id": user_id})


def list_transactions(user_id: str) -> List[Dict[str, Any]]:
    return list(
        get_mongo_db().transactions.find({"user_id": user_id}, {"_id": 0}).sort("created_at", DESCENDING)
    )


def fulfill_paypal_order(
    user_id: str,
    order_id: str,
    amount_usd: float,
    credits_added: int,
    description: str,
) -> Dict[str, Any]:
    db = get_mongo_db()
    now = time.time()
    try:
        db.transactions.insert_one(
            {
                "id": f"txn_{secrets.token_hex(6)}",
                "user_id": user_id,
                "paypal_order_id": order_id,
                "description": description,
                "amount_usd": float(amount_usd),
                "credits_added": int(credits_added),
                "status": "completed",
                "created_at": now,
            }
        )
    except DuplicateKeyError:
        existing = db.users.find_one({"id": user_id}, {"_id": 0, "credits": 1})
        return {
            "already_credited": True,
            "credits": (existing or {}).get("credits", 0),
            "credits_added": 0,
        }

    updated = db.users.find_one_and_update(
        {"id": user_id},
        {"$inc": {"credits": int(credits_added)}},
        projection={"_id": 0, "credits": 1},
        return_document=ReturnDocument.AFTER,
    )
    return {
        "already_credited": False,
        "credits": (updated or {}).get("credits", 0),
        "credits_added": int(credits_added),
    }


def fulfill_cashfree_order(
    user_id: str,
    order_id: str,
    amount_usd: float,
    credits_added: int,
    description: str,
) -> Dict[str, Any]:
    db = get_mongo_db()
    now = time.time()
    try:
        db.transactions.insert_one(
            {
                "id": f"txn_{secrets.token_hex(6)}",
                "user_id": user_id,
                "cashfree_order_id": order_id,
                "description": description,
                "amount_usd": float(amount_usd),
                "credits_added": int(credits_added),
                "status": "completed",
                "created_at": now,
            }
        )
    except DuplicateKeyError:
        existing = db.users.find_one({"id": user_id}, {"_id": 0, "credits": 1})
        return {
            "already_credited": True,
            "credits": (existing or {}).get("credits", 0),
            "credits_added": 0,
        }

    updated = db.users.find_one_and_update(
        {"id": user_id},
        {"$inc": {"credits": int(credits_added)}},
        projection={"_id": 0, "credits": 1},
        return_document=ReturnDocument.AFTER,
    )
    return {
        "already_credited": False,
        "credits": (updated or {}).get("credits", 0),
        "credits_added": int(credits_added),
    }


def hold_credits_and_insert_job(user_id: str, credits_needed: int, job_doc: Dict[str, Any]) -> bool:
    db = get_mongo_db()
    # Atomic check-and-hold using $expr
    updated = db.users.find_one_and_update(
        {
            "id": user_id,
            "$expr": {"$gte": [{"$subtract": ["$credits", "$credits_held"]}, credits_needed]},
        },
        {"$inc": {"credits_held": credits_needed}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        return False
    db.jobs.insert_one(dict(job_doc))
    return True


def get_job_doc(job_id: str, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    query: Dict[str, Any] = {"id": job_id}
    if user_id is not None:
        query["user_id"] = user_id
    return get_mongo_db().jobs.find_one(query, {"_id": 0})


def list_jobs_for_user(user_id: str, limit: int = 30) -> List[Dict[str, Any]]:
    return list(
        get_mongo_db()
        .jobs.find(
            {"user_id": user_id},
            {"_id": 0, "input_path": 0, "zip_path": 0, "options_json": 0},
        )
        .sort("created_at", DESCENDING)
        .limit(limit)
    )


def claim_next_job() -> Optional[Dict[str, Any]]:
    return get_mongo_db().jobs.find_one_and_update(
        {"status": "queued"},
        {"$set": {"status": "processing", "progress": 5}},
        sort=[("created_at", ASCENDING)],
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )


def update_job_progress(job_id: str, progress: int) -> None:
    get_mongo_db().jobs.update_one({"id": job_id}, {"$set": {"progress": progress}})


def set_job_zip_path(job_id: str, zip_path: str) -> None:
    get_mongo_db().jobs.update_one({"id": job_id}, {"$set": {"zip_path": zip_path}})


def complete_job_and_settle(
    job_id: str,
    success: bool,
    output_url: Optional[str] = None,
    output_bytes: int = 0,
    error: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    db = get_mongo_db()
    job = db.jobs.find_one({"id": job_id}, {"_id": 0})
    if not job:
        return None
    now = time.time()
    held = job.get("credits_held", 0)
    if success:
        db.jobs.update_one(
            {"id": job_id},
            {
                "$set": {
                    "status": "completed",
                    "progress": 100,
                    "output_url": output_url,
                    "output_bytes": output_bytes,
                    "credits_charged": held,
                    "completed_at": now,
                }
            },
        )
        if job.get("is_free_test"):
            db.users.update_one(
                {"id": job["user_id"]},
                {"$set": {"free_test_used": True}, "$inc": {"credits_held": -held}},
            )
        else:
            db.users.update_one(
                {"id": job["user_id"]},
                {"$inc": {"credits": -held, "credits_held": -held}},
            )
    else:
        db.jobs.update_one(
            {"id": job_id},
            {"$set": {"status": "failed", "error": error or "Processing failed.", "completed_at": now}},
        )
        db.users.update_one({"id": job["user_id"]}, {"$inc": {"credits_held": -held}})
    return job


def insert_feedback(doc: Dict[str, Any]) -> None:
    get_mongo_db().feedback.insert_one(dict(doc))


