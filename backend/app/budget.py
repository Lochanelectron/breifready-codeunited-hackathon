"""Durable AI request reservation; deliberately fails closed."""
import os
import httpx
from fastapi import HTTPException

async def reserve_ai_slot(user_id: str, *, max_user_daily: int | None = None) -> None:
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    secret = os.getenv("SUPABASE_SERVER_SECRET", "")
    if not url or not secret:
        raise HTTPException(503, "AI usage protection is not configured")
    try:
        day = int(os.getenv("AI_DAILY_LIMIT", "10000"))
        user = int(os.getenv("AI_PER_USER_DAILY_LIMIT", "25"))
        minute = int(os.getenv("AI_PER_MINUTE_LIMIT", "2"))
        if max_user_daily is not None:
            user = min(user, max_user_daily)
        if min(day,user,minute)<1 or user>day:
            raise ValueError("Invalid limits")
    except (KeyError, ValueError):
        raise HTTPException(503, "AI usage limits are not configured") from None
    headers = {"apikey":secret}
    # Legacy service_role JWTs need Bearer; new sb_secret_ keys use apikey.
    if not secret.startswith("sb_secret_"):
        headers["Authorization"] = "Bearer " + secret
    try:
        async with httpx.AsyncClient(timeout=10,follow_redirects=False) as client:
            response = await client.post(url+"/rest/v1/rpc/reserve_briefready_ai",
                headers=headers,json={"p_user":user_id,"p_day_limit":day,
                                      "p_user_limit":user,"p_minute_limit":minute})
        response.raise_for_status()
        granted = response.json()
        if granted is False:
            raise HTTPException(429, "Free AI usage limit reached. Try again later.")
        if granted is not True:
            raise ValueError("Invalid reservation response")
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "AI usage protection unavailable") from None


async def probe_budget_connection() -> bool:
    """Check the service-only RPC without reserving any quota or storing a user."""
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    secret = os.getenv("SUPABASE_SERVER_SECRET", "")
    if not url or not secret:
        return False
    headers = {"apikey": secret}
    if not secret.startswith("sb_secret_"):
        headers["Authorization"] = "Bearer " + secret
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
            response = await client.post(url+"/rest/v1/rpc/reserve_briefready_ai",
                headers=headers,json={"p_user":None,"p_day_limit":1,
                                      "p_user_limit":1,"p_minute_limit":1})
        # The SQL function rejects a null user before locking or writing counters.
        return response.status_code == 200 and response.json() is False
    except (httpx.HTTPError, ValueError):
        return False
