import json
import secrets
import shutil
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.config import (
    VONEER_CORS_ORIGINS,
    VONEER_STAGING_DIR,
    VONEER_TEMP_ZIP_TTL_HOURS,
    VONEER_WORKER_SECRET,
)
from app.credits import estimate_job_credits
from app.crypto import decrypt_secret, encrypt_secret, mask_key
from app.db import create_or_get_user, get_db, get_user_by_api_key, init_db
from app.worker.transcoder import probe_media

app = FastAPI(title="VONEER Transcoding API", version="0.1.0")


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


def require_user(x_api_key: Optional[str] = Header(default=None)):
    user = get_user_by_api_key(x_api_key or "")
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key.")
    return user


def require_worker(x_worker_secret: Optional[str] = Header(default=None)):
    if not x_worker_secret or not secrets.compare_digest(x_worker_secret, VONEER_WORKER_SECRET):
        raise HTTPException(status_code=401, detail="Invalid worker secret.")


class BootstrapRequest(BaseModel):
    email: str = Field(..., min_length=3)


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
def health() -> Dict[str, str]:
    return {"status": "ok", "service": "voneer-api"}


@app.post("/api/users/bootstrap")
def bootstrap_user(req: BootstrapRequest) -> Dict[str, Any]:
    return create_or_get_user(req.email)


@app.post("/api/feedback")
def submit_feedback(req: FeedbackRequest) -> Dict[str, Any]:
    fb_id = f"fb_{secrets.token_hex(6)}"
    with get_db() as db:
        db.execute(
            "INSERT INTO feedback (id, email, topic, message, created_at) VALUES (?, ?, ?, ?, ?)",
            (fb_id, (req.email or "").strip() or None, req.topic.strip(), req.message.strip(), time.time()),
        )
    return {"ok": True, "id": fb_id}


@app.get("/api/me")
def get_me(user=Depends(require_user)) -> Dict[str, Any]:
    with get_db() as db:
        dests = db.execute(
            "SELECT id, provider, endpoint_url, region, bucket, prefix, key_hint, created_at FROM destinations WHERE user_id = ?",
            (user["id"],),
        ).fetchall()
        txns = db.execute(
            "SELECT id, description, amount_usd, credits_added, status, created_at FROM transactions WHERE user_id = ? ORDER BY created_at DESC",
            (user["id"],),
        ).fetchall()
        total_granted = sum(t["credits_added"] for t in txns) or max(50, user["credits"])
        paid_txns = [t for t in txns if t["amount_usd"] > 0]
        plan_name = paid_txns[0]["description"] if paid_txns else "Free Trial (50 cr + 1-min test)"
    return {
        "id": user["id"],
        "email": user["email"],
        "credits": user["credits"],
        "credits_held": user["credits_held"],
        "total_credits_granted": total_granted,
        "plan_name": plan_name,
        "free_test_used": bool(user["free_test_used"]),
        "destinations": [dict(d) for d in dests],
        "transactions": [dict(t) for t in txns],
    }


@app.get("/api/jobs")
def list_jobs(user=Depends(require_user)) -> Dict[str, Any]:
    with get_db() as db:
        rows = db.execute(
            """
            SELECT id, status, progress, input_filename, duration_sec, destination_type,
                   credits_held, credits_charged, is_free_test, output_url, input_bytes,
                   output_bytes, error, created_at, completed_at
            FROM jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 30
            """,
            (user["id"],),
        ).fetchall()
    return {"jobs": [dict(r) for r in rows]}


@app.post("/api/destinations")
def save_destination(req: DestinationRequest, user=Depends(require_user)) -> Dict[str, Any]:
    dest_id = f"dst_{secrets.token_hex(8)}"
    now = time.time()
    with get_db() as db:
        db.execute(
            """
            INSERT INTO destinations (
                id, user_id, provider, endpoint_url, region, bucket, prefix,
                encrypted_access_key, encrypted_secret_key, key_hint, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                dest_id,
                user["id"],
                req.provider,
                req.endpoint_url,
                req.region,
                req.bucket,
                req.prefix.strip("/"),
                encrypt_secret(req.access_key_id.strip()),
                encrypt_secret(req.secret_access_key.strip()),
                mask_key(req.access_key_id.strip()),
                now,
            ),
        )
    return {
        "id": dest_id,
        "provider": req.provider,
        "bucket": req.bucket,
        "prefix": req.prefix.strip("/"),
        "key_hint": mask_key(req.access_key_id),
    }


@app.delete("/api/destinations/{dest_id}")
def delete_destination(dest_id: str, user=Depends(require_user)) -> Dict[str, bool]:
    with get_db() as db:
        db.execute(
            "DELETE FROM destinations WHERE id = ? AND user_id = ?",
            (dest_id, user["id"]),
        )
    return {"ok": True}


@app.post("/api/jobs")
def submit_job(
    file: UploadFile = File(...),
    abr: bool = Form(False),
    encrypt_and_sprites: bool = Form(False),
    selected_audio_indices: str = Form(""),
    destination_type: str = Form("zip"),
    destination_id: Optional[str] = Form(None),
    use_free_test: bool = Form(False),
    user=Depends(require_user),
) -> Dict[str, Any]:
    if destination_type not in ("zip", "r2", "s3"):
        raise HTTPException(status_code=400, detail="destination_type must be zip, r2, or s3.")

    job_id = f"job_{secrets.token_hex(8)}"
    job_dir = VONEER_STAGING_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename or "input.mp4").name
    input_path = job_dir / safe_name

    try:
        with input_path.open("wb") as out_f:
            shutil.copyfileobj(file.file, out_f)
        input_bytes = input_path.stat().st_size

        meta = probe_media(str(input_path))
        duration_sec = meta["duration_sec"]
        audio_indices: List[int] = [
            int(x.strip()) for x in selected_audio_indices.split(",") if x.strip().isdigit()
        ]
        extra_audio = max(0, len(audio_indices) - 1) if audio_indices else 0

        is_free = bool(use_free_test and not user["free_test_used"])
        if use_free_test and user["free_test_used"]:
            raise HTTPException(status_code=402, detail="Free 1-minute test already used.")

        credits_needed = estimate_job_credits(
            duration_sec=duration_sec,
            abr=abr,
            extra_audio_tracks=extra_audio,
            encrypt_and_sprites=encrypt_and_sprites,
            is_free_test=is_free,
        )

        with get_db() as db:
            if destination_type in ("r2", "s3"):
                if not destination_id:
                    raise HTTPException(status_code=400, detail="destination_id required for r2/s3.")
                dst = db.execute(
                    "SELECT id FROM destinations WHERE id = ? AND user_id = ?",
                    (destination_id, user["id"]),
                ).fetchone()
                if not dst:
                    raise HTTPException(status_code=404, detail="Destination not found.")

            fresh_user = db.execute("SELECT credits, credits_held FROM users WHERE id = ?", (user["id"],)).fetchone()
            available = fresh_user["credits"] - fresh_user["credits_held"]
            if available < credits_needed:
                raise HTTPException(
                    status_code=402,
                    detail=f"Insufficient credits: need {credits_needed}, available {available}.",
                )

            db.execute(
                "UPDATE users SET credits_held = credits_held + ? WHERE id = ?",
                (credits_needed, user["id"]),
            )
            options = {
                "abr": abr,
                "encrypt_and_sprites": encrypt_and_sprites,
                "selected_audio_indices": audio_indices,
            }
            db.execute(
                """
                INSERT INTO jobs (
                    id, user_id, status, progress, input_filename, input_path, duration_sec,
                    options_json, destination_type, destination_id, credits_held, is_free_test,
                    input_bytes, created_at
                ) VALUES (?, ?, 'queued', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    job_id,
                    user["id"],
                    safe_name,
                    str(input_path),
                    duration_sec,
                    json.dumps(options),
                    destination_type,
                    destination_id,
                    credits_needed,
                    1 if is_free else 0,
                    input_bytes,
                    time.time(),
                ),
            )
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
    with get_db() as db:
        row = db.execute(
            "SELECT * FROM jobs WHERE id = ? AND user_id = ?",
            (job_id, user["id"]),
        ).fetchone()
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
        "credits_charged": row["credits_charged"],
        "output_url": row["output_url"],
        "input_bytes": row["input_bytes"],
        "output_bytes": row["output_bytes"],
        "error": row["error"],
    }


@app.get("/api/jobs/{job_id}/download")
def download_job_zip(job_id: str, user=Depends(require_user)):
    with get_db() as db:
        row = db.execute(
            "SELECT zip_path, input_filename FROM jobs WHERE id = ? AND user_id = ?",
            (job_id, user["id"]),
        ).fetchone()
    if not row or not row["zip_path"] or not Path(row["zip_path"]).exists():
        raise HTTPException(status_code=404, detail="ZIP output not available or already expired.")
    return FileResponse(row["zip_path"], media_type="application/zip", filename=f"{job_id}_hls.zip")


@app.post("/api/worker/claim", dependencies=[Depends(require_worker)])
def worker_claim() -> Dict[str, Any]:
    with get_db() as db:
        job = db.execute(
            "SELECT * FROM jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1"
        ).fetchone()
        if not job:
            return {"job": None}

        db.execute("UPDATE jobs SET status = 'processing', progress = 5 WHERE id = ?", (job["id"],))
        dest_payload = None
        if job["destination_id"]:
            dst = db.execute("SELECT * FROM destinations WHERE id = ?", (job["destination_id"],)).fetchone()
            if dst:
                dest_payload = {
                    "provider": dst["provider"],
                    "endpoint_url": dst["endpoint_url"],
                    "region": dst["region"],
                    "bucket": dst["bucket"],
                    "prefix": dst["prefix"],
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
    with get_db() as db:
        job = db.execute("SELECT input_path, input_filename FROM jobs WHERE id = ?", (job_id,)).fetchone()
    if not job or not job["input_path"] or not Path(job["input_path"]).exists():
        raise HTTPException(status_code=404, detail="Input file missing.")
    return FileResponse(job["input_path"], filename=job["input_filename"])


@app.post("/api/worker/progress/{job_id}", dependencies=[Depends(require_worker)])
def worker_progress(job_id: str, body: ProgressUpdate) -> Dict[str, bool]:
    with get_db() as db:
        db.execute("UPDATE jobs SET progress = ? WHERE id = ?", (body.progress, job_id))
    return {"ok": True}


@app.post("/api/worker/upload-zip/{job_id}", dependencies=[Depends(require_worker)])
def worker_upload_zip(job_id: str, file: UploadFile = File(...)) -> Dict[str, str]:
    zip_dir = VONEER_STAGING_DIR / "zips"
    zip_dir.mkdir(parents=True, exist_ok=True)
    zip_path = zip_dir / f"{job_id}.zip"
    with zip_path.open("wb") as out_f:
        shutil.copyfileobj(file.file, out_f)
    with get_db() as db:
        db.execute("UPDATE jobs SET zip_path = ? WHERE id = ?", (str(zip_path), job_id))
    return {"output_url": f"/api/jobs/{job_id}/download"}


@app.post("/api/worker/complete/{job_id}", dependencies=[Depends(require_worker)])
def worker_complete(job_id: str, payload: CompletePayload) -> Dict[str, Any]:
    now = time.time()
    with get_db() as db:
        job = db.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        if not job:
            raise HTTPException(status_code=404, detail="Job not found.")

        held = job["credits_held"]
        if payload.success:
            db.execute(
                """
                UPDATE jobs SET status = 'completed', progress = 100, output_url = ?,
                output_bytes = ?, credits_charged = ?, completed_at = ? WHERE id = ?
                """,
                (payload.output_url, payload.output_bytes, held, now, job_id),
            )
            if job["is_free_test"]:
                db.execute(
                    "UPDATE users SET free_test_used = 1, credits_held = MAX(0, credits_held - ?) WHERE id = ?",
                    (held, job["user_id"]),
                )
            else:
                db.execute(
                    "UPDATE users SET credits = MAX(0, credits - ?), credits_held = MAX(0, credits_held - ?) WHERE id = ?",
                    (held, held, job["user_id"]),
                )
        else:
            db.execute(
                "UPDATE jobs SET status = 'failed', error = ?, completed_at = ? WHERE id = ?",
                (payload.error or "Processing failed.", now, job_id),
            )
            db.execute(
                "UPDATE users SET credits_held = MAX(0, credits_held - ?) WHERE id = ?",
                (held, job["user_id"]),
            )

    # Zero-retention: immediately delete staged raw input directory & sweep expired ZIPs
    shutil.rmtree(VONEER_STAGING_DIR / job_id, ignore_errors=True)
    cleanup_expired_zips()
    return {"ok": True, "status": "completed" if payload.success else "failed"}
