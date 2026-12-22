"""Optional administrator-hosted open-source inference; never a paid fallback."""
import os
import json
import httpx
from fastapi import HTTPException

async def llama_complete(system: str, user: str, *, schema=None, vision_image=None):
    vision = vision_image is not None
    url = os.getenv("SMOLVLM_URL" if vision else "OLMO_URL", "").rstrip("/")
    name = os.getenv("SMOLVLM_MODEL" if vision else "OLMO_MODEL",
                     "smolvlm" if vision else "olmo2")
    if not url:
        raise HTTPException(503, "Open-source inference server is not configured")
    content = user if not vision else [
        {"type":"text","text":user},
        {"type":"image_url","image_url":{"url":vision_image}}]
    payload = {"model":name,"messages":[{"role":"system","content":system},
               {"role":"user","content":content}],"temperature":0.15,"max_tokens":2200}
    if schema:
        payload["messages"][0]["content"] += "\nReturn JSON matching: " + json.dumps(schema)
        payload["response_format"] = {"type":"json_object","schema":schema}
    # URLs come exclusively from trusted server environment, not user inputs.
    try:
        async with httpx.AsyncClient(timeout=float(os.getenv("MODEL_TIMEOUT","90")),
                                     follow_redirects=False) as client:
            r = await client.post(url+"/chat/completions",json=payload)
        if r.status_code == 429:
            raise HTTPException(429, "Open-source inference is busy")
        r.raise_for_status()
        choice = r.json()["choices"][0]
        if choice.get("finish_reason") not in (None,"stop"):
            raise HTTPException(502,"Open-source model did not finish the response")
        result = choice["message"]["content"]
        if not isinstance(result,str) or not result.strip():
            raise ValueError("Empty inference")
        return result.strip()
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
        raise HTTPException(503,"Open-source inference unavailable") from None
