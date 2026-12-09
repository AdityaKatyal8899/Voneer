import os
import shutil
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Point DB and staging to an isolated temp dir before importing app
_TMP_DIR = Path(tempfile.mkdtemp(prefix="voneer_test_"))
os.environ["VONEER_DB_PATH"] = str(_TMP_DIR / "test.db")
os.environ["VONEER_STAGING_DIR"] = str(_TMP_DIR / "staging")
os.environ["VONEER_WORKER_SECRET"] = "test-worker-secret"

from app.credits import calculate_credits_per_min, estimate_job_credits  # noqa: E402
from app.crypto import decrypt_secret, encrypt_secret, mask_key  # noqa: E402
from app.db import init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.worker.transcoder import package_directory_to_zip, transcode_to_hls  # noqa: E402

DEMO_MP4 = Path(__file__).resolve().parent.parent.parent / "demo.mp4"
WORKER_HEADERS = {"X-Worker-Secret": "test-worker-secret"}


def teardown_module():
    shutil.rmtree(_TMP_DIR, ignore_errors=True)


def test_credit_math():
    assert calculate_credits_per_min() == 10
    assert calculate_credits_per_min(abr=True, extra_audio_tracks=1, encrypt_and_sprites=True) == 23
    assert estimate_job_credits(10.0) == 20  # 20-credit minimum
    assert estimate_job_credits(600.0, abr=True, encrypt_and_sprites=True) == 210
    assert estimate_job_credits(43.7, is_free_test=True) == 0
    with pytest.raises(ValueError):
        estimate_job_credits(65.0, is_free_test=True)


def test_crypto_roundtrip_and_mask():
    secret = "r2_secret_example_123456"
    enc = encrypt_secret(secret)
    assert enc != secret
    assert decrypt_secret(enc) == secret
    assert mask_key("AKIA12345678ABCD") == "••••ABCD"


def test_end_to_end_api_and_demo_transcode():
    init_db()
    with TestClient(app) as client:
        # 1. Bootstrap user
        r = client.post("/api/users/bootstrap", json={"email": "founder@voneer.dev"})
        assert r.status_code == 200
        user_data = r.json()
        api_key = user_data["api_key"]
        assert api_key.startswith("vn_live_")
        assert user_data["credits"] == 50
        headers = {"X-API-Key": api_key}

        # 2. Save R2 destination (verify secret is masked)
        d = client.post(
            "/api/destinations",
            json={
                "provider": "r2",
                "endpoint_url": "https://acct.r2.cloudflarestorage.com",
                "bucket": "my-courses",
                "prefix": "module-1",
                "access_key_id": "R2ACCESSKEY9876",
                "secret_access_key": "R2SECRETKEY_SUPER_SECRET",
            },
            headers=headers,
        )
        assert d.status_code == 200
        assert d.json()["key_hint"] == "••••9876"
        assert "secret" not in str(d.json()).lower()

        # 3. Submit demo.mp4 as free 1-minute test
        assert DEMO_MP4.exists(), f"Missing {DEMO_MP4}"
        with DEMO_MP4.open("rb") as f:
            j = client.post(
                "/api/jobs",
                files={"file": ("demo.mp4", f, "video/mp4")},
                data={
                    "abr": "true",
                    "encrypt_and_sprites": "true",
                    "destination_type": "zip",
                    "use_free_test": "true",
                },
                headers=headers,
            )
        assert j.status_code == 200, j.text
        job_info = j.json()
        job_id = job_info["job_id"]
        assert job_info["is_free_test"] is True
        assert job_info["credits_held"] == 0

        # 4. Worker claims job
        c = client.post("/api/worker/claim", headers=WORKER_HEADERS)
        assert c.status_code == 200
        claimed = c.json()["job"]
        assert claimed["job_id"] == job_id

        # 5. Worker downloads input & runs real FFmpeg (720p ABR + AES-128 + VTT Sprites)
        dl = client.get(f"/api/worker/input/{job_id}", headers=WORKER_HEADERS)
        assert dl.status_code == 200
        local_in = _TMP_DIR / "worker_in.mp4"
        local_in.write_bytes(dl.content)

        out_dir = _TMP_DIR / "worker_out"
        res = transcode_to_hls(
            input_path=str(local_in),
            output_dir=str(out_dir),
            abr=True,
            encrypt_aes128=True,
            generate_sprites=True,
        )
        assert res["encrypted"] is True
        assert res["has_sprites"] is True
        assert (out_dir / "master.m3u8").exists()
        assert (out_dir / "enc.key").exists()
        assert (out_dir / "sprites.vtt").exists()

        zip_file = _TMP_DIR / "out.zip"
        package_directory_to_zip(str(out_dir), str(zip_file))
        with zip_file.open("rb") as zf:
            up = client.post(
                f"/api/worker/upload-zip/{job_id}",
                files={"file": ("out.zip", zf, "application/zip")},
                headers=WORKER_HEADERS,
            )
        assert up.status_code == 200
        out_url = up.json()["output_url"]

        # 6. Worker completes job
        comp = client.post(
            f"/api/worker/complete/{job_id}",
            json={"success": True, "output_url": out_url, "output_bytes": res["output_bytes"]},
            headers=WORKER_HEADERS,
        )
        assert comp.status_code == 200

        # 7. Verify zero-retention cleanup, credits intact (50), free_test_used=True, ZIP downloadable
        me = client.get("/api/me", headers=headers).json()
        assert me["credits"] == 50
        assert me["free_test_used"] is True
        assert not (_TMP_DIR / "staging" / job_id).exists()

        zip_dl = client.get(out_url, headers=headers)
        assert zip_dl.status_code == 200
        assert len(zip_dl.content) > 10000

        # 8. Second free test attempt is blocked (402)
        with DEMO_MP4.open("rb") as f:
            j2 = client.post(
                "/api/jobs",
                files={"file": ("demo.mp4", f, "video/mp4")},
                data={"destination_type": "zip", "use_free_test": "true"},
                headers=headers,
            )
        assert j2.status_code == 402
