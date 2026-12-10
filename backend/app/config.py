import os
from pathlib import Path
from cryptography.fernet import Fernet

BASE_DIR = Path(__file__).resolve().parent.parent

# Load backend/.env when present (local dev) without requiring python-dotenv
_env_file = BASE_DIR / ".env"
if _env_file.exists():
    for _line in _env_file.read_text(encoding="utf-8").splitlines():
        _line = _line.strip()
        if _line and not _line.startswith("#") and "=" in _line:
            _k, _v = _line.split("=", 1)
            os.environ.setdefault(_k.strip(), _v.strip())

VONEER_STAGING_DIR = Path(os.getenv("VONEER_STAGING_DIR", str(BASE_DIR / "staging")))
VONEER_TEMP_ZIP_TTL_HOURS = float(os.getenv("VONEER_TEMP_ZIP_TTL_HOURS", "24"))
VONEER_MAX_UPLOAD_MB = int(os.getenv("VONEER_MAX_UPLOAD_MB", "500"))
VONEER_FREE_TEST_MAX_UPLOAD_MB = int(os.getenv("VONEER_FREE_TEST_MAX_UPLOAD_MB", "100"))
VONEER_WORKER_SECRET = os.getenv("VONEER_WORKER_SECRET", "dev-worker-secret-change-me")
VONEER_AUTH_SECRET = os.getenv("VONEER_AUTH_SECRET", "")
MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
MONGODB_DB_NAME = os.getenv("MONGODB_DB_NAME", "voneer")
VONEER_CORS_ORIGINS = [
    o.strip() for o in os.getenv("VONEER_CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()
]

# In production, VONEER_CREDENTIALS_KEY must be set in env; dev fallback persists to .voneer_dev_key.
_raw_key = os.getenv("VONEER_CREDENTIALS_KEY", "").strip()
if _raw_key:
    CREDENTIALS_KEY = _raw_key.encode("utf-8")
else:
    _dev_key_file = BASE_DIR / ".voneer_dev_key"
    if _dev_key_file.exists():
        CREDENTIALS_KEY = _dev_key_file.read_bytes().strip()
    else:
        CREDENTIALS_KEY = Fernet.generate_key()
        _dev_key_file.write_bytes(CREDENTIALS_KEY)
