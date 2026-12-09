from cryptography.fernet import Fernet
from app.config import CREDENTIALS_KEY

_fernet = Fernet(CREDENTIALS_KEY)


def encrypt_secret(plaintext: str) -> str:
    """Encrypts a credential string using Fernet symmetric encryption."""
    return _fernet.encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    """Decrypts a Fernet-encrypted credential string."""
    return _fernet.decrypt(ciphertext.encode("utf-8")).decode("utf-8")


def mask_key(key: str) -> str:
    """Returns a non-sensitive display hint showing only the last 4 characters."""
    clean = key.strip()
    if len(clean) <= 4:
        return "••••"
    return f"••••{clean[-4:]}"
