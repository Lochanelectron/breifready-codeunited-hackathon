import os
import httpx
from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

bearer = HTTPBearer(auto_error=False)

async def require_email_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if not credentials:
        raise HTTPException(401, "Sign in with your email first")
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
    if not url or not key:
        raise HTTPException(503, "Authentication is not configured")
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
            r = await client.get(url + "/auth/v1/user", headers={
                "apikey": key, "Authorization": "Bearer " + credentials.credentials})
        if r.status_code in (401, 403):
            raise HTTPException(401, "Session expired. Sign in again.")
        r.raise_for_status()
        user = r.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Authentication service unavailable") from None
    if not isinstance(user, dict) or not user.get("id") or user.get("is_anonymous"):
        raise HTTPException(403, "Verified email sign-in required")
    if (user.get("app_metadata") or {}).get("provider") != "email" or not user.get("email") or not user.get("email_confirmed_at"):
        raise HTTPException(403, "Verified email sign-in required")
    return user["id"]
