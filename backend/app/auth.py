import os
import httpx
from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

bearer = HTTPBearer(auto_error=False)

async def require_google_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if not credentials:
        raise HTTPException(401, "Continue with Google first")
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
        raise HTTPException(403, "Google sign-in required")
    if (user.get("app_metadata") or {}).get("provider") != "google":
        raise HTTPException(403, "Google sign-in required")
    return user["id"]
