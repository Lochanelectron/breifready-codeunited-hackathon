"""Free-plan Groq adapter; no automatic fallback or retries."""
import base64
import json
import os
import logging
import httpx
from fastapi import HTTPException

GROQ_MODEL = "qwen/qwen3.8-27b"
GROQ_SPEECH_MODEL = "whisper-large-v3-turbo"
BASE = "https://api.groq.com/openai/v1"

def key():
    # BriefReady is the existing sensitive Vercel variable, not a client key.
    return os.getenv("GROQ_API_KEY") or os.getenv("BriefReady", "")

def configured():
    return bool(key()) and os.getenv("GROQ_FREE_PLAN_CONFIRMED") == "true"

def headers():
    if not configured():
        raise HTTPException(503, "Free Groq inference is not configured")
    return {"Authorization": "Bearer " + key()}

def check_response(r):
    # Only allowlisted machine codes; never log raw provider messages, inputs, or keys.
    if r.status_code >= 400:
        code = "unclassified"
        try:
            candidate = r.json().get("error", {}).get("code")
            if candidate in ("model_permission_blocked_org", "model_permission_blocked_project",
                             "model_terms_required", "model_decommissioned", "model_not_found",
                             "invalid_api_key", "blocked_api_access", "rate_limit_exceeded",
                             "content_policy_violation", "permissions_error"):
                code = candidate
        except (ValueError, AttributeError, TypeError):
            pass
        logging.getLogger(__name__).warning("Groq request failed: status=%s code=%s", r.status_code, code)
        if r.status_code == 403:
            raise HTTPException(503, {"code":"provider_access_denied","message":"The AI provider denied access. This is not your personal quota. Contact the BriefReady team; retrying immediately may not help."})
        if r.status_code == 401:
            raise HTTPException(503, {"code":"provider_auth_failed","message":"The AI provider could not authenticate our service. Contact the BriefReady team."})
    if r.status_code == 429:
        raise HTTPException(429, {"code":"provider_rate_limit","message":"The AI provider has reached its shared free-tier capacity. Your personal quota may still be available. Try again later."})
    r.raise_for_status()

async def groq_complete(system, user, *, schema=None, vision_image=None, audio=None):
    auth = headers()
    try:
        async with httpx.AsyncClient(timeout=float(os.getenv("MODEL_TIMEOUT", "90")), follow_redirects=False) as client:
            if audio is not None:
                mime, encoded = audio
                suffix = {"audio/webm":"webm","audio/ogg":"ogg","audio/wav":"wav",
                          "audio/mpeg":"mp3","audio/mp4":"m4a","audio/flac":"flac"}.get(mime)
                if not suffix:
                    raise HTTPException(415, "Unsupported audio type")
                r = await client.post(BASE + "/audio/transcriptions", headers=auth,
                    files={"file":("recording."+suffix,base64.b64decode(encoded,validate=True),mime)},
                    data={"model":GROQ_SPEECH_MODEL,"response_format":"json","temperature":"0"})
                check_response(r)
                result = r.json()["text"]
            else:
                content = user if vision_image is None else [
                    {"type":"text","text":user},
                    {"type":"image_url","image_url":{"url":vision_image}}]
                if schema is not None:
                    system += "\nReturn JSON matching this schema: " + json.dumps(schema)
                payload = {"model":GROQ_MODEL, "messages":[
                    {"role":"system","content":system},{"role":"user","content":content}],
                    "reasoning_effort":"none","reasoning_format":"hidden",
                    "temperature":0.15,"max_completion_tokens":2200}
                if schema is not None:
                    payload["response_format"] = {"type":"json_object"}
                r = await client.post(BASE + "/chat/completions",headers=auth,json=payload)
                check_response(r)
                choice = r.json()["choices"][0]
                if choice.get("finish_reason") != "stop":
                    raise HTTPException(502,{"code":"model_incomplete","message":"The AI returned an incomplete response. Try a shorter request."})
                result = choice["message"]["content"]
        if not isinstance(result,str) or not result.strip():
            raise ValueError("Empty AI result")
        return result.strip()
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
        raise HTTPException(503,"AI service unavailable") from None
