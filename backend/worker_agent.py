"""
Standalone outbound-polling VONEER worker.
Run on your RTX 3050 laptop or a Hetzner CX33 box:
  python worker_agent.py
"""
import os
import shutil
import tempfile
import time
from pathlib import Path

import httpx

from app.config import VONEER_WORKER_SECRET
from app.worker.transcoder import (
    package_directory_to_zip,
    transcode_to_hls,
    upload_directory_to_s3,
)

API_URL = os.getenv("VONEER_API_URL", "http://127.0.0.1:8000").rstrip("/")
WORKER_SECRET = VONEER_WORKER_SECRET
LONG_POLL_SECONDS = float(os.getenv("VONEER_LONG_POLL_SECONDS", "30.0"))
RETRY_DELAY = float(os.getenv("VONEER_RETRY_DELAY", "5.0"))
HEADERS = {"X-Worker-Secret": WORKER_SECRET}


def process_one_job(client: httpx.Client, job: dict) -> None:
    job_id = job["job_id"]
    work_dir = Path(tempfile.mkdtemp(prefix=f"voneer_{job_id}_"))
    input_path = work_dir / job["input_filename"]
    output_dir = work_dir / "hls_out"

    try:
        # 1. Download raw input from API staging
        with client.stream("GET", f"{API_URL}/api/worker/input/{job_id}", headers=HEADERS, timeout=120.0) as resp:
            resp.raise_for_status()
            with input_path.open("wb") as f:
                for chunk in resp.iter_bytes(chunk_size=1024 * 1024):
                    f.write(chunk)

        # 2. Transcode with FFmpeg
        opts = job["options"]
        last_pct = 0

        def _on_progress(pct: int) -> None:
            nonlocal last_pct
            if pct - last_pct >= 10 or pct == 100:
                last_pct = pct
                try:
                    client.post(f"{API_URL}/api/worker/progress/{job_id}", json={"progress": pct}, headers=HEADERS, timeout=5.0)
                except Exception:
                    pass

        result = transcode_to_hls(
            input_path=str(input_path),
            output_dir=str(output_dir),
            abr=bool(opts.get("abr", False)),
            selected_audio_indices=opts.get("selected_audio_indices") or None,
            encrypt_aes128=bool(opts.get("encrypt_and_sprites", False)),
            generate_sprites=bool(opts.get("encrypt_and_sprites", False)),
            progress_cb=_on_progress,
        )

        # 3. Deliver to destination
        dest_type = job["destination_type"]
        if dest_type in ("r2", "s3") and job.get("destination"):
            dst = job["destination"]
            output_url = upload_directory_to_s3(
                local_dir=str(output_dir),
                bucket=dst["bucket"],
                prefix=f"{dst['prefix']}/{job_id}".strip("/"),
                access_key_id=dst["access_key_id"],
                secret_access_key=dst["secret_access_key"],
                endpoint_url=dst.get("endpoint_url"),
                region=dst.get("region") or "auto",
            )
        else:
            zip_file = work_dir / f"{job_id}.zip"
            package_directory_to_zip(str(output_dir), str(zip_file))
            with zip_file.open("rb") as zf:
                up = client.post(
                    f"{API_URL}/api/worker/upload-zip/{job_id}",
                    files={"file": (f"{job_id}.zip", zf, "application/zip")},
                    headers=HEADERS,
                    timeout=120.0,
                )
                up.raise_for_status()
                output_url = up.json()["output_url"]

        client.post(
            f"{API_URL}/api/worker/complete/{job_id}",
            json={"success": True, "output_url": output_url, "output_bytes": result["output_bytes"]},
            headers=HEADERS,
            timeout=15.0,
        )
    except Exception as exc:
        try:
            client.post(
                f"{API_URL}/api/worker/complete/{job_id}",
                json={"success": False, "error": str(exc)},
                headers=HEADERS,
                timeout=15.0,
            )
        except Exception:
            pass
    finally:
        # Zero-retention local cleanup
        shutil.rmtree(work_dir, ignore_errors=True)


def main() -> None:
    print(f"[VONEER Worker] Waiting for jobs from {API_URL} (long-poll {LONG_POLL_SECONDS:.0f}s)...", flush=True)
    with httpx.Client() as client:
        while True:
            try:
                res = client.post(
                    f"{API_URL}/api/worker/claim",
                    params={"wait": LONG_POLL_SECONDS},
                    headers=HEADERS,
                    timeout=LONG_POLL_SECONDS + 10.0,
                )
                res.raise_for_status()
                job = res.json().get("job")
                if job:
                    print(f"[VONEER Worker] Claimed {job['job_id']} ({job['input_filename']})", flush=True)
                    process_one_job(client, job)
                    print(f"[VONEER Worker] Finished {job['job_id']} (local files wiped)", flush=True)
            except Exception as err:
                print(f"[VONEER Worker] Poll notice: {err}", flush=True)
                time.sleep(RETRY_DELAY)


if __name__ == "__main__":
    main()
