import os
import shutil
import tempfile
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

# Point staging to an isolated temp dir before importing app
_TMP_DIR = Path(tempfile.mkdtemp(prefix="voneer_test_"))
os.environ["VONEER_STAGING_DIR"] = str(_TMP_DIR / "staging")
os.environ["VONEER_WORKER_SECRET"] = "test-worker-secret"

from app.credits import calculate_credits_per_min, estimate_job_credits  # noqa: E402
from app.crypto import decrypt_secret, encrypt_secret, mask_key  # noqa: E402
from app.main import app  # noqa: E402

WORKER_HEADERS = {"X-Worker-Secret": "test-worker-secret"}


def teardown_module():
    shutil.rmtree(_TMP_DIR, ignore_errors=True)


class _FakeCollection:
    def __init__(self):
        self.docs = []

    def create_index(self, *args, **kwargs):
        return None

    def _match(self, doc, query):
        for k, v in query.items():
            if k == "$expr":
                # Supports {"$gte": [{"$subtract": ["$credits", "$credits_held"]}, needed]}
                needed = v["$gte"][1]
                if (doc.get("credits", 0) - doc.get("credits_held", 0)) < needed:
                    return False
            elif doc.get(k) != v:
                return False
        return True

    def find_one(self, query, projection=None):
        for d in self.docs:
            if self._match(d, query):
                res = dict(d)
                if projection:
                    for pk, pv in projection.items():
                        if pv == 0:
                            res.pop(pk, None)
                return res
        return None

    def find(self, query, projection=None):
        matched = []
        for d in self.docs:
            if self._match(d, query):
                res = dict(d)
                if projection:
                    for pk, pv in projection.items():
                        if pv == 0:
                            res.pop(pk, None)
                matched.append(res)
        return _FakeCursor(matched)

    def insert_one(self, doc):
        self.docs.append(dict(doc))

    def delete_one(self, query):
        for i, d in enumerate(self.docs):
            if self._match(d, query):
                self.docs.pop(i)
                return

    def update_one(self, query, update):
        for d in self.docs:
            if self._match(d, query):
                for k, v in update.get("$set", {}).items():
                    d[k] = v
                for k, v in update.get("$inc", {}).items():
                    d[k] = d.get(k, 0) + v
                return

    def find_one_and_update(self, query, update, sort=None, projection=None, return_document=None):
        candidates = [d for d in self.docs if self._match(d, query)]
        if not candidates:
            return None
        if sort:
            field, direction = sort[0]
            candidates.sort(key=lambda x: x.get(field, 0), reverse=(direction < 0))
        target = candidates[0]
        for k, v in update.get("$set", {}).items():
            target[k] = v
        for k, v in update.get("$inc", {}).items():
            target[k] = target.get(k, 0) + v
        res = dict(target)
        if projection:
            for pk, pv in projection.items():
                if pv == 0:
                    res.pop(pk, None)
        return res


class _FakeCursor(list):
    def sort(self, field, direction):
        super().sort(key=lambda x: x.get(field, 0), reverse=(direction < 0))
        return self

    def limit(self, n):
        return _FakeCursor(self[:n])


class _FakeMongoDB:
    def __init__(self):
        self.users = _FakeCollection()
        self.destinations = _FakeCollection()
        self.jobs = _FakeCollection()
        self.transactions = _FakeCollection()
        self.feedback = _FakeCollection()


def test_credit_math():
    assert calculate_credits_per_min() == 10
    assert calculate_credits_per_min(abr=True, extra_audio_tracks=1, encrypt_and_sprites=True) == 23
    assert estimate_job_credits(10.0) == 20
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


def test_mongodb_api_endpoints():
    fake_db = _FakeMongoDB()
    with patch("app.db.get_mongo_db", return_value=fake_db):
        with TestClient(app) as client:
            h = client.get("/health")
            assert h.status_code == 200
            assert h.json()["db"] == "mongodb"

            r = client.post("/api/users/bootstrap", json={"email": "founder@voneer.dev"})
            assert r.status_code == 200
            api_key = r.json()["api_key"]
            assert api_key.startswith("vn_live_")
            assert r.json()["credits"] == 50
            headers = {"X-API-Key": api_key}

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
            dest_id = d.json()["id"]
            assert d.json()["key_hint"] == "••••9876"

            me = client.get("/api/me", headers=headers).json()
            assert len(me["destinations"]) == 1
            assert len(me["transactions"]) == 1

            del_res = client.delete(f"/api/destinations/{dest_id}", headers=headers)
            assert del_res.status_code == 200
            assert len(client.get("/api/me", headers=headers).json()["destinations"]) == 0

            fb = client.post("/api/feedback", json={"email": "u@x.com", "topic": "feature", "message": "Great UX!"})
            assert fb.status_code == 200
            assert fb.json()["ok"] is True
