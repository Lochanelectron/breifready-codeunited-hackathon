import base64
import os
import httpx
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

router = APIRouter()
MAX_AUDIO_BYTES = 3 * 1024 * 1024

def cloud_config():
    account = os.getenv("CF_ACCOUNT_ID", "")
    token = os.getenv("CF_AI_TOKEN", "")
    if os.getenv("AI_PROVIDER") != "cloudflare" or not account or not token or os.getenv("CF_FREE_PLAN_CONFIRMED") != "true":
        raise HTTPException(503, "Free-tier speech inference is not configured")
    return account, token

@router.post("/api/v1/speech/transcribe")
async def transcribe(file: UploadFile = File(...), consent: bool = Form(False)):
    try:
        if not consent:
            raise HTTPException(400, "Approve sending the recording for transcription first")
        mime = (file.content_type or "").split(";")[0].lower()
        if mime not in {"audio/webm", "audio/ogg", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/flac"}:
            raise HTTPException(415, "Unsupported audio format")
        raw = await file.read(MAX_AUDIO_BYTES + 1)
        if not raw or len(raw) > MAX_AUDIO_BYTES:
            raise HTTPException(413, "Audio must be between 1 byte and 3 MB")
    finally:
        await file.close()
    account, token = cloud_config()
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/@cf/openai/whisper-large-v3-turbo"
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(url, headers={"Authorization": f"Bearer {token}"},
                json={"audio": base64.b64encode(raw).decode("ascii"), "task": "transcribe"})
            if response.status_code == 429:
                raise HTTPException(429, "Speech capacity or quota reached")
            response.raise_for_status()
            result = response.json()["result"]["text"]
            if not isinstance(result, str) or not result.strip():
                raise ValueError("Empty transcript")
            return {"text": result[:12000], "review_required": True, "truncated": len(result) > 12000}
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        raise HTTPException(503, "Speech transcription unavailable")
