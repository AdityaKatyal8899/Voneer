import os
from pathlib import Path
from cryptography.fernet import Fernet

BASE_DIR = Path(__file__).resolve().parent.parent

VONEER_DB_PATH = os.getenv("VONEER_DB_PATH", str(BASE_DIR / "voneer.db"))
VONEER_STAGING_DIR = Path(os.getenv("VONEER_STAGING_DIR", str(BASE_DIR / "staging")))
VONEER_TEMP_ZIP_TTL_HOURS = float(os.getenv("VONEER_TEMP_ZIP_TTL_HOURS", "24"))
VONEER_WORKER_SECRET = os.getenv("VONEER_WORKER_SECRET", "dev-worker-secret-change-me")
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
