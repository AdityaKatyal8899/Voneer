import base64
import hashlib
import hmac
import secrets
from typing import Any, Dict, Mapping

import httpx

from app.config import (
    CASHFREE_API_BASE,
    CASHFREE_APP_ID,
    CASHFREE_SECRET_KEY,
    VONEER_FRONTEND_URL,
)
from app.paypal import compute_pack_credits

CASHFREE_API_VERSION = "2023-08-01"
INR_PER_USD = 93


def compute_pack_inr(pack_dollars: int) -> int:
    compute_pack_credits(pack_dollars)
    return pack_dollars * INR_PER_USD


def is_cashfree_configured() -> bool:
    return bool(CASHFREE_APP_ID and CASHFREE_SECRET_KEY)


def _cashfree_headers() -> Dict[str, str]:
    return {
        "x-api-version": CASHFREE_API_VERSION,
        "x-client-id": CASHFREE_APP_ID,
        "x-client-secret": CASHFREE_SECRET_KEY,
        "Content-Type": "application/json",
    }


def create_cashfree_order(pack_dollars: int, user_id: str, user_email: str) -> Dict[str, Any]:
    if not is_cashfree_configured():
        raise RuntimeError("Cashfree credentials are not configured.")
    credits = compute_pack_credits(pack_dollars)
    amount_inr = compute_pack_inr(pack_dollars)
    order_id = f"vnr_cf_{secrets.token_hex(8)}"

    res = httpx.post(
        f"{CASHFREE_API_BASE}/orders",
        headers=_cashfree_headers(),
        json={
            "order_id": order_id,
            "order_amount": amount_inr,
            "order_currency": "INR",
            "customer_details": {
                "customer_id": user_id,
                "customer_email": user_email,
                "customer_phone": "9999999999",
            },
            "order_meta": {
                "return_url": f"{VONEER_FRONTEND_URL}/profile?cf_order_id={{order_id}}",
            },
            "order_tags": {
                "user_id": user_id,
                "pack_dollars": str(pack_dollars),
            },
            "order_note": f"VONEER {credits:,} Credits Pack (Rs.{amount_inr})",
        },
        timeout=15.0,
    )
    res.raise_for_status()
    data = res.json()
    return {
        "order_id": data["order_id"],
        "payment_session_id": data["payment_session_id"],
        "amount_inr": amount_inr,
        "amount_usd": pack_dollars,
        "credits": credits,
    }


def verify_cashfree_order(order_id: str) -> Dict[str, Any]:
    if not is_cashfree_configured():
        raise RuntimeError("Cashfree credentials are not configured.")
    res = httpx.get(
        f"{CASHFREE_API_BASE}/orders/{order_id}",
        headers=_cashfree_headers(),
        timeout=15.0,
    )
    res.raise_for_status()
    data = res.json()
    if data.get("order_status") != "PAID":
        raise ValueError(f"Cashfree order status is {data.get('order_status')}, expected PAID.")

    tags = data.get("order_tags") or {}
    owner_id = tags.get("user_id") or (data.get("customer_details") or {}).get("customer_id") or ""
    raw_dollars = tags.get("pack_dollars")
    if raw_dollars:
        pack_dollars = int(raw_dollars)
    else:
        pack_dollars = int(round(float(data["order_amount"]) / INR_PER_USD))

    if not owner_id:
        raise ValueError("Missing user metadata on Cashfree order.")

    credits = compute_pack_credits(pack_dollars)
    amount_inr = compute_pack_inr(pack_dollars)
    return {
        "order_id": data["order_id"],
        "user_id": owner_id,
        "amount_usd": pack_dollars,
        "amount_inr": amount_inr,
        "credits": credits,
    }


def verify_cashfree_webhook(headers: Mapping[str, str], raw_body: bytes) -> bool:
    if not CASHFREE_SECRET_KEY:
        return False
    lower = {k.lower(): v for k, v in headers.items()}
    sig = lower.get("x-webhook-signature")
    ts = lower.get("x-webhook-timestamp")
    if not sig or not ts:
        return False
    payload = ts.encode("utf-8") + raw_body
    expected = base64.b64encode(
        hmac.new(CASHFREE_SECRET_KEY.encode("utf-8"), payload, hashlib.sha256).digest()
    ).decode("utf-8")
    return hmac.compare_digest(expected, sig)
