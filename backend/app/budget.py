"""Durable per-account and guest-IP AI request reservation; fails closed."""
import hashlib
import hmac
import ipaddress
import os
import httpx
from fastapi import HTTPException, Request

def error(status, code, message):
    return HTTPException(status, {"code":code,"message":message})

def guest_scope(request: Request) -> str:
    # Production ingress is Vercel directly. Trust only its overwritten IP header.
    # Never accept client-controlled IDs or arbitrary X-Forwarded-For chains.
    secret=os.getenv("SUPABASE_SERVER_SECRET","")
    if not secret:
        raise error(503,"quota_unavailable","AI usage protection is unavailable. Try again later.")
    raw=request.headers.get("x-vercel-forwarded-for","")
    try:
        address=ipaddress.ip_address(raw.strip())
        if isinstance(address,ipaddress.IPv6Address) and address.ipv4_mapped:
            address=address.ipv4_mapped
        # IPv6 privacy addresses rotate; group by /64.
        normalized=str(ipaddress.ip_network((address,64),strict=False)) if address.version==6 else str(address)
    except ValueError:
        raise error(503,"guest_ip_unavailable","Guest network could not be verified. Sign in to continue.") from None
    digest=hmac.new(secret.encode(),("briefready-guest-v1:"+normalized).encode(),hashlib.sha256).hexdigest()
    return "guest:"+digest

def require_guest(request: Request) -> str:
    if os.getenv('GUEST_TEXT_ENABLED') != 'true':
        raise HTTPException(403, 'Public trial is currently disabled.')
    return guest_scope(request)

def config():
    url=os.getenv("SUPABASE_URL","").rstrip("/")
    secret=os.getenv("SUPABASE_SERVER_SECRET","")
    if not url or not secret:
        raise error(503,"quota_unavailable","AI usage protection is unavailable. Try again later.")
    headers={"apikey":secret}
    if not secret.startswith("sb_secret_"):
        headers["Authorization"]="Bearer "+secret
    return url,headers

async def call_reservation(scope, daily, minute):
    url,headers=config()
    async with httpx.AsyncClient(timeout=10,follow_redirects=False) as client:
        response=await client.post(url+"/rest/v1/rpc/reserve_briefready_ai_v2",headers=headers,
            json={"p_scope":scope,"p_daily_limit":daily,"p_minute_limit":minute})
    response.raise_for_status()
    return response.json()

async def reserve_ai_slot(user_id: str, *, guest: bool=False) -> None:
    try:
        daily=int(os.getenv('AI_GUEST_DAILY_LIMIT','20')) if guest else int(os.getenv("AI_PER_USER_DAILY_LIMIT","50"))
        minute=int(os.getenv("AI_PER_USER_MINUTE_LIMIT","2"))
        if min(daily,minute)<1 or guest and not user_id.startswith("guest:"):
            raise ValueError("Invalid limits")
        scope=user_id if guest else "user:"+user_id
        result=await call_reservation(scope,daily,minute)
        if result=="daily":
            if guest:
                raise error(429,"guest_daily_limit",f"This network has used its {daily} public AI requests for today. Try again after the daily reset.")
            raise error(429,"account_daily_limit",f"You have used your {daily} AI requests for today. Try again after the daily reset.")
        if result=="minute":
            raise error(429,"personal_minute_limit",f"Your limit is {minute} AI requests per 60 seconds. Wait a moment before trying again.")
        if result!="ok":
            raise ValueError("Invalid reservation response")
    except (httpx.HTTPError,ValueError):
        raise error(503,"quota_unavailable","AI usage protection is unavailable. Try again later.") from None

async def probe_budget_connection() -> bool:
    try:
        return await call_reservation(None,1,1)=="invalid"
    except (httpx.HTTPError,ValueError,HTTPException):
        return False
