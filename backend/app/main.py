import asyncio
import base64
from collections import deque
import hashlib
import hmac
import json
import secrets
import shutil
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse
from pydantic import BaseModel, Field

from app.config import (
    CASHFREE_MODE,
    PAYPAL_CLIENT_ID,
    PAYPAL_MODE,
    VONEER_AUTH_SECRET,
    VONEER_CORS_ORIGINS,
    VONEER_FREE_TEST_MAX_UPLOAD_MB,
    VONEER_MAX_UPLOAD_MB,
    VONEER_STAGING_DIR,
    VONEER_TEMP_ZIP_TTL_HOURS,
    VONEER_WORKER_SECRET,
)
from app.credits import estimate_job_credits
from app.crypto import decrypt_secret, encrypt_secret, mask_key
from app.db import (
    claim_next_job,
    complete_job_and_settle,
    get_or_link_oauth_user,
    delete_destination_doc,
    fulfill_cashfree_order,
    fulfill_paypal_order,
    get_destination,
    get_job_doc,
    get_user_by_api_key,
    hold_credits_and_insert_job,
    init_db,
    insert_destination,
    insert_feedback,
    list_destinations,
    list_jobs_for_user,
    list_transactions,
    set_job_zip_path,
    update_job_progress,
)
from app.cashfree import (
    create_cashfree_order,
    is_cashfree_configured,
    verify_cashfree_order,
    verify_cashfree_webhook,
)
from app.paypal import (
    capture_paypal_order,
    compute_pack_credits,
    create_paypal_order,
    is_paypal_configured,
    verify_paypal_webhook,
)
from app.worker.transcoder import probe_media

app = FastAPI(title="VONEER Transcoding API", version="0.2.0")

_job_loop: Optional[asyncio.AbstractEventLoop] = None
_job_event: Optional[asyncio.Event] = None


def _ensure_job_event() -> asyncio.Event:
    global _job_loop, _job_event
    loop = asyncio.get_running_loop()
    if _job_event is None or _job_loop is not loop:
        _job_loop = loop
        _job_event = asyncio.Event()
    return _job_event


def _notify_job_available() -> None:
    if _job_loop is not None and _job_event is not None:
        _job_loop.call_soon_threadsafe(_job_event.set)


def cleanup_expired_zips() -> None:
    """Deletes temporary 24h ZIP outputs older than VONEER_TEMP_ZIP_TTL_HOURS."""
    zip_dir = VONEER_STAGING_DIR / "zips"
    if not zip_dir.exists():
        return
    cutoff = time.time() - (VONEER_TEMP_ZIP_TTL_HOURS * 3600.0)
    for zf in zip_dir.glob("*.zip"):
        try:
            if zf.stat().st_mtime < cutoff:
                zf.unlink(missing_ok=True)
        except Exception:
            pass


app.add_middleware(
    CORSMiddleware,
    allow_origins=VONEER_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    VONEER_STAGING_DIR.mkdir(parents=True, exist_ok=True)
    init_db()
    cleanup_expired_zips()


def _verify_web_access_token(token: str) -> Optional[Dict[str, Any]]:
    if not VONEER_AUTH_SECRET:
        return None
    try:
        encoded_header, encoded_payload, encoded_signature = token.split(".")
        unsigned = f"{encoded_header}.{encoded_payload}"
        expected = hmac.new(VONEER_AUTH_SECRET.encode(), unsigned.encode(), hashlib.sha256).digest()
        supplied = base64.urlsafe_b64decode(encoded_signature + "=" * (-len(encoded_signature) % 4))
        if not hmac.compare_digest(expected, supplied):
            return None
        header = json.loads(base64.urlsafe_b64decode(encoded_header + "=" * (-len(encoded_header) % 4)))
        claims = json.loads(base64.urlsafe_b64decode(encoded_payload + "=" * (-len(encoded_payload) % 4)))
        now = int(time.time())
        if header.get("alg") != "HS256":
            return None
        if claims.get("iss") != "voneer-web" or claims.get("aud") != "voneer-api":
            return None
        if not isinstance(claims.get("exp"), int) or claims["exp"] <= now:
            return None
        if not isinstance(claims.get("iat"), int) or claims["iat"] > now + 30 or claims["exp"] - claims["iat"] > 600:
            return None
        identity = claims.get("sub")
        email = claims.get("email")
        if not isinstance(identity, str) or not identity or not isinstance(email, str) or "@" not in email:
            return None
        return get_or_link_oauth_user(email, identity)
    except (ValueError, TypeError, json.JSONDecodeError):
        return None


def require_user(
    request: Request,
    authorization: Optional[str] = Header(default=None),
    x_api_key: Optional[str] = Header(default=None),
):
    user = None
    if authorization and authorization.lower().startswith("bearer "):
        user = _verify_web_access_token(authorization[7:].strip())
    elif x_api_key:
        # Temporary compatibility for existing trusted clients during migration.
        user = get_user_by_api_key(x_api_key)
    if not user:
        check_rate_limit("api_auth_failure", request.client.host if request.client else "unknown", limit=30)
        raise HTTPException(status_code=401, detail="Your session is invalid or expired. Sign in again.")
    check_rate_limit("api_user", user["id"], limit=120)
    return user


def require_worker(request: Request, x_worker_secret: Optional[str] = Header(default=None)):
    if not x_worker_secret or not secrets.compare_digest(x_worker_secret, VONEER_WORKER_SECRET):
        check_rate_limit("worker_auth_failure", request.client.host if request.client else "unknown", limit=30)
        raise HTTPException(status_code=401, detail="Invalid worker secret.")
    check_rate_limit("worker", request.client.host if request.client else "unknown", limit=60)


_rate_lock = threading.Lock()
_rate_buckets: Dict[str, deque] = {}
_rate_checks = 0


def check_rate_limit(bucket: str, subject: str, limit: int, window_sec: float = 60.0) -> None:
    """Process-local sliding window limiter keyed by endpoint class and user/IP."""
    global _rate_checks
    now = time.monotonic()
    key = f"{bucket}:{subject}"
    with _rate_lock:
        # Periodically discard inactive subjects to bound memory under anonymous traffic.
        _rate_checks += 1
        if _rate_checks % 256 == 0:
            stale_before = now - 3600.0
            for stale_key, timestamps in list(_rate_buckets.items()):
                while timestamps and timestamps[0] <= stale_before:
                    timestamps.popleft()
                if not timestamps:
                    _rate_buckets.pop(stale_key, None)
        q = _rate_buckets.setdefault(key, deque())
        while q and now - q[0] >= window_sec:
            q.popleft()
        if len(q) >= limit:
            retry_after = max(1, int(window_sec - (now - q[0])) + 1)
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded. Try again in {retry_after}s.",
                headers={"Retry-After": str(retry_after)},
            )
        q.append(now)


def _client_ip(request: Request) -> str:
    """Use the address Uvicorn resolved from its configured trusted proxy hop."""
    return request.client.host if request.client else "unknown"


class FeedbackRequest(BaseModel):
    email: Optional[str] = None
    topic: str = "experience"
    message: str = Field(..., min_length=3, max_length=2000)


class DestinationRequest(BaseModel):
    provider: str = Field(..., pattern="^(r2|s3)$")
    endpoint_url: Optional[str] = None
    region: str = "auto"
    bucket: str = Field(..., min_length=1)
    prefix: str = ""
    access_key_id: str = Field(..., min_length=4)
    secret_access_key: str = Field(..., min_length=8)


class ProgressUpdate(BaseModel):
    progress: int = Field(..., ge=0, le=100)


class CompletePayload(BaseModel):
    success: bool
    output_url: Optional[str] = None
    output_bytes: int = 0
    error: Optional[str] = None


@app.get("/health")
def health(request: Request) -> Dict[str, str]:
    check_rate_limit("health", _client_ip(request), limit=30)
    return {"status": "ok", "service": "voneer-api", "db": "mongodb"}


@app.post("/api/feedback")
def submit_feedback(request: Request, req: FeedbackRequest) -> Dict[str, Any]:
    check_rate_limit("feedback", _client_ip(request), limit=5, window_sec=3600)
    fb_id = f"fb_{secrets.token_hex(6)}"
    insert_feedback({
        "id": fb_id,
        "email": (req.email or "").strip() or None,
        "topic": req.topic.strip(),
        "message": req.message.strip(),
        "created_at": time.time(),
    })
    return {"ok": True, "id": fb_id}


@app.get("/api/me")
def get_me(user=Depends(require_user)) -> Dict[str, Any]:
    dests = list_destinations(user["id"])
    txns = list_transactions(user["id"])
    total_granted = sum(t.get("credits_added", 0) for t in txns) or max(50, user.get("credits", 50))
    paid_txns = [t for t in txns if t.get("amount_usd", 0) > 0]
    plan_name = paid_txns[0]["description"] if paid_txns else "Free Trial (50 cr + 1-min test)"
    return {
        "id": user["id"],
        "email": user["email"],
        "credits": user["credits"],
        "credits_held": user.get("credits_held", 0),
        "total_credits_granted": total_granted,
        "plan_name": plan_name,
        "free_test_used": bool(user.get("free_test_used", False)),
        "destinations": dests,
        "transactions": txns,
    }


@app.get("/api/jobs")
def list_jobs(user=Depends(require_user)) -> Dict[str, Any]:
    now = time.time()
    ttl_sec = VONEER_TEMP_ZIP_TTL_HOURS * 3600.0
    jobs = list_jobs_for_user(user["id"])
    for j in jobs:
        if j.get("destination_type") == "zip" and j.get("status") == "completed":
            base_ts = j.get("completed_at") or j.get("created_at") or now
            expires_at = base_ts + ttl_sec
            j["zip_expires_at"] = expires_at
            j["zip_expired"] = now >= expires_at
    return {"jobs": jobs}


class PayPalCreateOrderRequest(BaseModel):
    pack_dollars: int = Field(..., ge=10, le=100)


class PayPalCaptureOrderRequest(BaseModel):
    order_id: str = Field(..., min_length=4)


@app.get("/api/payments/paypal/config")
def paypal_config() -> Dict[str, Any]:
    return {
        "enabled": is_paypal_configured(),
        "client_id": PAYPAL_CLIENT_ID if is_paypal_configured() else "",
        "mode": PAYPAL_MODE,
    }


@app.post("/api/payments/paypal/create-order")
def paypal_create_order(req: PayPalCreateOrderRequest, user=Depends(require_user)) -> Dict[str, Any]:
    check_rate_limit("paypal_create", user["id"], limit=5)
    if not is_paypal_configured():
        raise HTTPException(status_code=503, detail="PayPal checkout is not configured yet.")
    try:
        return create_paypal_order(req.pack_dollars, user["id"])
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"PayPal order creation failed: {exc}")


@app.post("/api/payments/paypal/capture-order")
def paypal_capture_order(req: PayPalCaptureOrderRequest, user=Depends(require_user)) -> Dict[str, Any]:
    check_rate_limit("paypal_capture", user["id"], limit=5)
    if not is_paypal_configured():
        raise HTTPException(status_code=503, detail="PayPal checkout is not configured yet.")
    try:
        captured = capture_paypal_order(req.order_id.strip())
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"PayPal capture failed: {exc}")

    if captured["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="PayPal order does not belong to this account.")

    result = fulfill_paypal_order(
        user_id=user["id"],
        order_id=captured["order_id"],
        amount_usd=captured["amount_usd"],
        credits_added=captured["credits"],
        description=f"PayPal Pack (${captured['amount_usd']} · {captured['credits']:,} cr)",
    )
    return {"ok": True, "order_id": captured["order_id"], **result}


@app.post("/api/webhooks/paypal")
async def paypal_webhook(request: Request) -> Dict[str, Any]:
    body = await request.json()
    if not verify_paypal_webhook(request.headers, body):
        raise HTTPException(status_code=401, detail="Invalid PayPal webhook signature.")

    if body.get("event_type") == "PAYMENT.CAPTURE.COMPLETED":
        resource = body.get("resource") or {}
        custom_id = resource.get("custom_id") or ""
        order_id = ((resource.get("supplementary_data") or {}).get("related_ids") or {}).get("order_id") or resource.get("id")
        if ":" in custom_id and order_id:
            owner_id, raw_dollars = custom_id.split(":", 1)
            pack_dollars = int(raw_dollars)
            credits = compute_pack_credits(pack_dollars)
            fulfill_paypal_order(
                user_id=owner_id,
                order_id=order_id,
                amount_usd=pack_dollars,
                credits_added=credits,
                description=f"PayPal Pack (${pack_dollars} · {credits:,} cr)",
            )
    return {"ok": True}


@app.get("/api/payments/cashfree/config")
def cashfree_config() -> Dict[str, Any]:
    return {
        "enabled": is_cashfree_configured(),
        "mode": "production" if CASHFREE_MODE in ("live", "production") else "sandbox",
    }


@app.post("/api/payments/cashfree/create-order")
def cashfree_create_order(req: PayPalCreateOrderRequest, user=Depends(require_user)) -> Dict[str, Any]:
    check_rate_limit("cashfree_create", user["id"], limit=5)
    if not is_cashfree_configured():
        raise HTTPException(status_code=503, detail="Cashfree checkout is not configured yet.")
    try:
        return create_cashfree_order(req.pack_dollars, user["id"], user["email"])
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Cashfree order creation failed: {exc}")


@app.post("/api/payments/cashfree/verify-order")
def cashfree_verify_order(req: PayPalCaptureOrderRequest, user=Depends(require_user)) -> Dict[str, Any]:
    check_rate_limit("cashfree_verify", user["id"], limit=5)
    if not is_cashfree_configured():
        raise HTTPException(status_code=503, detail="Cashfree checkout is not configured yet.")
    try:
        verified = verify_cashfree_order(req.order_id.strip())
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Cashfree verification failed: {exc}")

    if verified["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Cashfree order does not belong to this account.")

    result = fulfill_cashfree_order(
        user_id=user["id"],
        order_id=verified["order_id"],
        amount_usd=verified["amount_usd"],
        credits_added=verified["credits"],
        description=f"Cashfree UPI/INR Pack (Rs.{verified['amount_inr']} · {verified['credits']:,} cr)",
    )
    return {"ok": True, "order_id": verified["order_id"], **result}


@app.post("/api/webhooks/cashfree")
async def cashfree_webhook(request: Request) -> Dict[str, Any]:
    raw_body = await request.body()
    if not verify_cashfree_webhook(request.headers, raw_body):
        raise HTTPException(status_code=401, detail="Invalid Cashfree webhook signature.")
    body = json.loads(raw_body.decode("utf-8"))
    if body.get("type") == "PAYMENT_SUCCESS_WEBHOOK":
        order = (body.get("data") or {}).get("order") or {}
        order_id = order.get("order_id")
        if order_id:
            verified = verify_cashfree_order(order_id)
            fulfill_cashfree_order(
                user_id=verified["user_id"],
                order_id=verified["order_id"],
                amount_usd=verified["amount_usd"],
                credits_added=verified["credits"],
                description=f"Cashfree UPI/INR Pack (Rs.{verified['amount_inr']} · {verified['credits']:,} cr)",
            )
    return {"ok": True}


@app.post("/api/credits/topup")
def topup_credits(user=Depends(require_user)) -> Dict[str, Any]:
    check_rate_limit("topup", user["id"], limit=2)
    raise HTTPException(
        status_code=503,
        detail="Use /api/payments/paypal/create-order to top up credits.",
    )


@app.get("/api/transactions/{txn_id}/receipt")
def download_transaction_receipt(txn_id: str, user=Depends(require_user)):
    check_rate_limit("receipt_download", user["id"], limit=3)
    txns = list_transactions(user["id"])
    txn = next((t for t in txns if t["id"] == txn_id), None)
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction receipt not found.")
    issued = time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime(txn["created_at"]))
    body = (
        "VONEER TRANSACTION RECEIPT\n"
        "==========================\n"
        f"Receipt ID   : {txn['id']}\n"
        f"Account      : {user['email']}\n"
        f"Issued       : {issued}\n"
        f"Description  : {txn['description']}\n"
        f"Credits      : +{txn['credits_added']}\n"
        f"Amount (USD) : ${txn['amount_usd']:.2f}\n"
        f"Status       : {txn['status'].upper()}\n"
    )
    return PlainTextResponse(
        body,
        headers={"Content-Disposition": f'attachment; filename="{txn_id}_receipt.txt"'},
    )


@app.post("/api/destinations")
def save_destination(req: DestinationRequest, user=Depends(require_user)) -> Dict[str, Any]:
    check_rate_limit("bucket_add", user["id"], limit=3)
    dest_id = f"dst_{secrets.token_hex(8)}"
    clean_access = req.access_key_id.strip()
    clean_secret = req.secret_access_key.strip()
    clean_prefix = req.prefix.strip("/")
    insert_destination({
        "id": dest_id,
        "user_id": user["id"],
        "provider": req.provider,
        "endpoint_url": req.endpoint_url,
        "region": req.region,
        "bucket": req.bucket,
        "prefix": clean_prefix,
        "encrypted_access_key": encrypt_secret(clean_access),
        "encrypted_secret_key": encrypt_secret(clean_secret),
        "key_hint": mask_key(clean_access),
        "created_at": time.time(),
    })
    return {
        "id": dest_id,
        "provider": req.provider,
        "bucket": req.bucket,
        "prefix": clean_prefix,
        "key_hint": mask_key(clean_access),
    }


@app.delete("/api/destinations/{dest_id}")
def delete_destination(dest_id: str, user=Depends(require_user)) -> Dict[str, bool]:
    check_rate_limit("destination_delete", user["id"], limit=10)
    delete_destination_doc(dest_id, user["id"])
    return {"ok": True}


@app.post("/api/jobs")
def submit_job(
    request: Request,
    file: UploadFile = File(...),
    abr: bool = Form(False),
    encrypt_and_sprites: bool = Form(False),
    selected_audio_indices: str = Form(""),
    destination_type: str = Form("zip"),
    destination_id: Optional[str] = Form(None),
    use_free_test: bool = Form(False),
    user=Depends(require_user),
) -> Dict[str, Any]:
    check_rate_limit("upload", user["id"], limit=1)
    if destination_type not in ("zip", "r2", "s3"):
        raise HTTPException(status_code=400, detail="destination_type must be zip, r2, or s3.")

    max_mb = VONEER_FREE_TEST_MAX_UPLOAD_MB if use_free_test else VONEER_MAX_UPLOAD_MB
    max_bytes = max_mb * 1024 * 1024
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > max_bytes + (2 * 1024 * 1024):
        raise HTTPException(status_code=413, detail=f"File exceeds {max_mb} MB upload limit.")

    job_id = f"job_{secrets.token_hex(8)}"
    job_dir = VONEER_STAGING_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename or "input.mp4").name
    input_path = job_dir / safe_name

    try:
        input_bytes = 0
        with input_path.open("wb") as out_f:
            while True:
                chunk = file.file.read(1024 * 1024)
                if not chunk:
                    break
                input_bytes += len(chunk)
                if input_bytes > max_bytes:
                    raise HTTPException(status_code=413, detail=f"File exceeds {max_mb} MB upload limit.")
                out_f.write(chunk)

        meta = probe_media(str(input_path))
        duration_sec = meta["duration_sec"]
        audio_indices: List[int] = [
            int(x.strip()) for x in selected_audio_indices.split(",") if x.strip().isdigit()
        ]
        extra_audio = max(0, len(audio_indices) - 1) if audio_indices else 0

        is_free = bool(use_free_test and not user.get("free_test_used", False))
        if use_free_test and user.get("free_test_used", False):
            raise HTTPException(status_code=402, detail="Free 1-minute test already used.")

        credits_needed = estimate_job_credits(
            duration_sec=duration_sec,
            abr=abr,
            extra_audio_tracks=extra_audio,
            encrypt_and_sprites=encrypt_and_sprites,
            is_free_test=is_free,
        )

        if destination_type in ("r2", "s3"):
            if not destination_id:
                raise HTTPException(status_code=400, detail="destination_id required for r2/s3.")
            if not get_destination(destination_id, user["id"]):
                raise HTTPException(status_code=404, detail="Destination not found.")

        options = {
            "abr": abr,
            "encrypt_and_sprites": encrypt_and_sprites,
            "selected_audio_indices": audio_indices,
        }
        ok = hold_credits_and_insert_job(
            user["id"],
            credits_needed,
            {
                "id": job_id,
                "user_id": user["id"],
                "status": "queued",
                "progress": 0,
                "input_filename": safe_name,
                "input_path": str(input_path),
                "duration_sec": duration_sec,
                "options_json": json.dumps(options),
                "destination_type": destination_type,
                "destination_id": destination_id,
                "credits_held": credits_needed,
                "credits_charged": 0,
                "is_free_test": is_free,
                "output_url": None,
                "zip_path": None,
                "input_bytes": input_bytes,
                "output_bytes": 0,
                "error": None,
                "created_at": time.time(),
                "completed_at": None,
            },
        )
        if not ok:
            raise HTTPException(
                status_code=402,
                detail=f"Insufficient credits: need {credits_needed}.",
            )
        _notify_job_available()
    except HTTPException:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise
    except Exception as exc:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "job_id": job_id,
        "status": "queued",
        "duration_sec": duration_sec,
        "credits_held": credits_needed,
        "is_free_test": is_free,
        "audio_tracks": meta["audio_tracks"],
    }


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str, user=Depends(require_user)) -> Dict[str, Any]:
    row = get_job_doc(job_id, user["id"])
    if not row:
        raise HTTPException(status_code=404, detail="Job not found.")
    return {
        "job_id": row["id"],
        "status": row["status"],
        "progress": row["progress"],
        "input_filename": row["input_filename"],
        "duration_sec": row["duration_sec"],
        "destination_type": row["destination_type"],
        "credits_held": row["credits_held"],
        "credits_charged": row.get("credits_charged", 0),
        "output_url": row.get("output_url"),
        "input_bytes": row.get("input_bytes", 0),
        "output_bytes": row.get("output_bytes", 0),
        "error": row.get("error"),
    }


@app.get("/api/jobs/{job_id}/download")
def download_job_zip(job_id: str, user=Depends(require_user)):
    row = get_job_doc(job_id, user["id"])
    if not row:
        raise HTTPException(status_code=404, detail="ZIP output not available or already expired.")
    base_ts = row.get("completed_at") or row.get("created_at") or 0
    if base_ts and time.time() >= base_ts + (VONEER_TEMP_ZIP_TTL_HOURS * 3600.0):
        if row.get("zip_path"):
            Path(row["zip_path"]).unlink(missing_ok=True)
        raise HTTPException(status_code=410, detail="ZIP output expired after 24h.")
    if not row.get("zip_path") or not Path(row["zip_path"]).exists():
        raise HTTPException(status_code=404, detail="ZIP output not available or already expired.")
    return FileResponse(row["zip_path"], media_type="application/zip", filename=f"{job_id}_hls.zip")


@app.post("/api/worker/claim", dependencies=[Depends(require_worker)])
async def worker_claim(wait: float = 0.0) -> Dict[str, Any]:
    job = await asyncio.to_thread(claim_next_job)
    if not job and wait > 0:
        event = _ensure_job_event()
        event.clear()
        job = await asyncio.to_thread(claim_next_job)
        if not job:
            try:
                await asyncio.wait_for(event.wait(), timeout=min(wait, 30.0))
            except asyncio.TimeoutError:
                pass
            job = await asyncio.to_thread(claim_next_job)
    if not job:
        return {"job": None}

    dest_payload = None
    if job.get("destination_id"):
        dst = await asyncio.to_thread(get_destination, job["destination_id"])
        if dst:
            dest_payload = {
                "provider": dst["provider"],
                "endpoint_url": dst.get("endpoint_url"),
                "region": dst.get("region"),
                "bucket": dst["bucket"],
                "prefix": dst.get("prefix", ""),
                "access_key_id": decrypt_secret(dst["encrypted_access_key"]),
                "secret_access_key": decrypt_secret(dst["encrypted_secret_key"]),
            }

    return {
        "job": {
            "job_id": job["id"],
            "input_filename": job["input_filename"],
            "duration_sec": job["duration_sec"],
            "options": json.loads(job["options_json"]),
            "destination_type": job["destination_type"],
            "destination": dest_payload,
        }
    }


@app.get("/api/worker/input/{job_id}", dependencies=[Depends(require_worker)])
def worker_download_input(job_id: str):
    job = get_job_doc(job_id)
    if not job or not job.get("input_path") or not Path(job["input_path"]).exists():
        raise HTTPException(status_code=404, detail="Input file missing.")
    return FileResponse(job["input_path"], filename=job["input_filename"])


@app.post("/api/worker/progress/{job_id}", dependencies=[Depends(require_worker)])
def worker_progress(job_id: str, body: ProgressUpdate) -> Dict[str, bool]:
    update_job_progress(job_id, body.progress)
    return {"ok": True}


@app.post("/api/worker/upload-zip/{job_id}", dependencies=[Depends(require_worker)])
def worker_upload_zip(job_id: str, file: UploadFile = File(...)) -> Dict[str, str]:
    zip_dir = VONEER_STAGING_DIR / "zips"
    zip_dir.mkdir(parents=True, exist_ok=True)
    zip_path = zip_dir / f"{job_id}.zip"
    with zip_path.open("wb") as out_f:
        shutil.copyfileobj(file.file, out_f)
    set_job_zip_path(job_id, str(zip_path))
    return {"output_url": f"/api/jobs/{job_id}/download"}


@app.post("/api/worker/complete/{job_id}", dependencies=[Depends(require_worker)])
def worker_complete(job_id: str, payload: CompletePayload) -> Dict[str, Any]:
    job = complete_job_and_settle(
        job_id=job_id,
        success=payload.success,
        output_url=payload.output_url,
        output_bytes=payload.output_bytes,
        error=payload.error,
    )
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")

    # Zero-retention: immediately delete staged raw input directory & sweep expired ZIPs
    shutil.rmtree(VONEER_STAGING_DIR / job_id, ignore_errors=True)
    cleanup_expired_zips()
    return {"ok": True, "status": "completed" if payload.success else "failed"}
