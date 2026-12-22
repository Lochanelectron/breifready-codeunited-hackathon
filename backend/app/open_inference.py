"""Optional administrator-hosted open-source inference; never a paid fallback."""
import os
import json
import httpx
from fastapi import HTTPException

REVIEW_MODELS = {
    "olmo2": ("OLMO", "olmo2"),
    "qwen35": ("QWEN35", "Qwen/Qwen3.5-2B"),
    "qwen25": ("QWEN25", "Qwen/Qwen2.5-1.5B-Instruct"),
    "smollm2": ("SMOLLM2", "HuggingFaceTB/SmolLM2-1.7B-Instruct"),
}
REWRITE_MODELS = {**REVIEW_MODELS, "qwen35_small": ("QWEN35_SMALL", "Qwen/Qwen3.5-0.8B")}

def select_model(purpose="review", vision=False):
    if vision:
        return "SMOLVLM", "smolvlm"
    if purpose == "rewrite":
        selected = os.getenv("OPEN_REWRITE_MODEL", os.getenv("OPEN_REVIEW_MODEL", "olmo2"))
        choices = REWRITE_MODELS
    else:
        selected = os.getenv("OPEN_REVIEW_MODEL", "olmo2")
        choices = REVIEW_MODELS
    if selected not in choices:
        raise HTTPException(503, "Open model selection is invalid")
    return choices[selected]

async def llama_complete(system: str, user: str, *, schema=None, vision_image=None, purpose="review"):
    vision = vision_image is not None
    prefix, default_name = select_model(purpose, vision)
    url = os.getenv(prefix + "_URL", "").rstrip("/")
    name = os.getenv(prefix + "_MODEL", default_name)
    token = os.getenv(prefix + "_TOKEN", "")
    headers = {"Authorization": "Bearer " + token} if token else {}
    if token and not url.startswith("https://"):
        raise HTTPException(503, "Remote model credentials require HTTPS")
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
            r = await client.post(url+"/chat/completions",json=payload,headers=headers)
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
