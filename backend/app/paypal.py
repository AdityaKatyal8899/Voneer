from typing import Any, Dict, Mapping

import httpx

from app.config import (
    PAYPAL_API_BASE,
    PAYPAL_CLIENT_ID,
    PAYPAL_CLIENT_SECRET,
    PAYPAL_WEBHOOK_ID,
)


def compute_pack_credits(pack_dollars: int) -> int:
    if pack_dollars < 10 or pack_dollars > 100 or pack_dollars % 5 != 0:
        raise ValueError("pack_dollars must be a multiple of 5 between 10 and 100.")
    bonus = 10000 if pack_dollars >= 100 else 4000 if pack_dollars >= 50 else 1000 if pack_dollars >= 25 else 0
    return pack_dollars * 800 + bonus


def is_paypal_configured() -> bool:
    return bool(PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET)


def get_paypal_access_token() -> str:
    if not is_paypal_configured():
        raise RuntimeError("PayPal credentials are not configured.")
    res = httpx.post(
        f"{PAYPAL_API_BASE}/v1/oauth2/token",
        auth=(PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET),
        data={"grant_type": "client_credentials"},
        timeout=15.0,
    )
    res.raise_for_status()
    return res.json()["access_token"]


def create_paypal_order(pack_dollars: int, user_id: str) -> Dict[str, Any]:
    credits = compute_pack_credits(pack_dollars)
    token = get_paypal_access_token()
    res = httpx.post(
        f"{PAYPAL_API_BASE}/v2/checkout/orders",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json={
            "intent": "CAPTURE",
            "purchase_units": [
                {
                    "amount": {"currency_code": "USD", "value": f"{pack_dollars}.00"},
                    "custom_id": f"{user_id}:{pack_dollars}",
                    "description": f"VONEER {credits:,} Credits Pack (${pack_dollars})",
                }
            ],
        },
        timeout=15.0,
    )
    res.raise_for_status()
    data = res.json()
    return {"order_id": data["id"], "amount_usd": pack_dollars, "credits": credits}


def capture_paypal_order(order_id: str) -> Dict[str, Any]:
    token = get_paypal_access_token()
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    res = httpx.post(
        f"{PAYPAL_API_BASE}/v2/checkout/orders/{order_id}/capture",
        headers=headers,
        json={},
        timeout=20.0,
    )
    if res.status_code == 422:
        # Already captured — fetch order details idempotently
        res = httpx.get(f"{PAYPAL_API_BASE}/v2/checkout/orders/{order_id}", headers=headers, timeout=15.0)
    res.raise_for_status()
    data = res.json()
    if data.get("status") != "COMPLETED":
        raise ValueError(f"PayPal order status is {data.get('status')}, expected COMPLETED.")

    unit = (data.get("purchase_units") or [{}])[0]
    custom_id = unit.get("custom_id") or ""
    if ":" not in custom_id:
        captures = (unit.get("payments") or {}).get("captures") or []
        if captures:
            custom_id = captures[0].get("custom_id") or ""
    if ":" not in custom_id:
        raise ValueError("Missing custom_id metadata on PayPal order.")

    owner_id, raw_dollars = custom_id.split(":", 1)
    pack_dollars = int(raw_dollars)
    credits = compute_pack_credits(pack_dollars)
    return {
        "order_id": data["id"],
        "user_id": owner_id,
        "amount_usd": pack_dollars,
        "credits": credits,
    }


def verify_paypal_webhook(headers: Mapping[str, str], event_body: Dict[str, Any]) -> bool:
    if not PAYPAL_WEBHOOK_ID or not is_paypal_configured():
        return False
    lower = {k.lower(): v for k, v in headers.items()}
    required = [
        "paypal-transmission-id",
        "paypal-transmission-time",
        "paypal-cert-url",
        "paypal-auth-algo",
        "paypal-transmission-sig",
    ]
    if any(not lower.get(h) for h in required):
        return False

    token = get_paypal_access_token()
    res = httpx.post(
        f"{PAYPAL_API_BASE}/v1/notifications/verify-webhook-signature",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json={
            "transmission_id": lower["paypal-transmission-id"],
            "transmission_time": lower["paypal-transmission-time"],
            "cert_url": lower["paypal-cert-url"],
            "auth_algo": lower["paypal-auth-algo"],
            "transmission_sig": lower["paypal-transmission-sig"],
            "webhook_id": PAYPAL_WEBHOOK_ID,
            "webhook_event": event_body,
        },
        timeout=15.0,
    )
    if res.status_code != 200:
        return False
    return res.json().get("verification_status") == "SUCCESS"
