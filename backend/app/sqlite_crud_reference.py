"""Archived SQLite CRUD reference; this module is not imported by the MongoDB app.
Restore and adapt these functions only if the project migrates back to SQLite.
"""
import hashlib
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Optional

VONEER_DB_PATH = Path(__file__).resolve().parent.parent / 'voneer.db'
from app.credits import SIGNUP_BONUS_CREDITS


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


@contextmanager
def get_db():
    conn = sqlite3.connect(VONEER_DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    with get_db() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                api_key_hash TEXT NOT NULL,
                credits INTEGER NOT NULL DEFAULT 0,
                credits_held INTEGER NOT NULL DEFAULT 0,
                free_test_used INTEGER NOT NULL DEFAULT 0,
                created_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS destinations (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                provider TEXT NOT NULL,
                endpoint_url TEXT,
                region TEXT,
                bucket TEXT NOT NULL,
                prefix TEXT NOT NULL,
                encrypted_access_key TEXT NOT NULL,
                encrypted_secret_key TEXT NOT NULL,
                key_hint TEXT NOT NULL,
                created_at REAL NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS jobs (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                status TEXT NOT NULL,
                progress INTEGER NOT NULL DEFAULT 0,
                input_filename TEXT NOT NULL,
                input_path TEXT,
                duration_sec REAL NOT NULL DEFAULT 0,
                options_json TEXT NOT NULL,
                destination_type TEXT NOT NULL,
                destination_id TEXT,
                credits_held INTEGER NOT NULL DEFAULT 0,
                credits_charged INTEGER NOT NULL DEFAULT 0,
                is_free_test INTEGER NOT NULL DEFAULT 0,
                output_url TEXT,
                zip_path TEXT,
                input_bytes INTEGER NOT NULL DEFAULT 0,
                output_bytes INTEGER NOT NULL DEFAULT 0,
                error TEXT,
                created_at REAL NOT NULL,
                completed_at REAL,
                FOREIGN KEY(user_id) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS transactions (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                description TEXT NOT NULL,
                amount_usd REAL NOT NULL DEFAULT 0,
                credits_added INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'paid',
                created_at REAL NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS feedback (
                id TEXT PRIMARY KEY,
                email TEXT,
                topic TEXT NOT NULL DEFAULT 'experience',
                message TEXT NOT NULL,
                created_at REAL NOT NULL
            );
            """
        )


def create_or_get_user(email: str) -> Dict[str, Any]:
    now = time.time()
    clean_email = email.strip().lower()
    with get_db() as db:
        row = db.execute("SELECT * FROM users WHERE email = ?", (clean_email,)).fetchone()
        if row:
            return {
                "id": row["id"],
                "email": row["email"],
                "credits": row["credits"],
                "credits_held": row["credits_held"],
                "free_test_used": bool(row["free_test_used"]),
                "api_key": None,
            }
        user_id = f"usr_{secrets.token_hex(8)}"
        raw_api_key = f"vn_live_{secrets.token_urlsafe(24)}"
        db.execute(
            "INSERT INTO users (id, email, api_key_hash, credits, credits_held, free_test_used, created_at) VALUES (?, ?, ?, ?, 0, 0, ?)",
            (user_id, clean_email, hash_api_key(raw_api_key), SIGNUP_BONUS_CREDITS, now),
        )
        db.execute(
            "INSERT INTO transactions (id, user_id, description, amount_usd, credits_added, status, created_at) VALUES (?, ?, ?, ?, ?, 'credited', ?)",
            (f"txn_{secrets.token_hex(6)}", user_id, "Welcome Bonus (50 credits + 1-min free test)", 0.0, SIGNUP_BONUS_CREDITS, now),
        )
        return {
            "id": user_id,
            "email": clean_email,
            "credits": SIGNUP_BONUS_CREDITS,
            "credits_held": 0,
            "free_test_used": False,
            "api_key": raw_api_key,
        }


def get_user_by_api_key(raw_key: str) -> Optional[sqlite3.Row]:
    if not raw_key:
        return None
    hashed = hash_api_key(raw_key.strip())
    with get_db() as db:
        return db.execute("SELECT * FROM users WHERE api_key_hash = ?", (hashed,)).fetchone()
