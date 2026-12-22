"""Explicit opt-in benchmark against a deployed API, using synthetic cases only.
Run from backend/: python -m evaluation.run
Never put tokens into source, command arguments, or output files.
"""
import json
import os
import time
from pathlib import Path
from urllib.parse import urlsplit
import httpx
from .score import score

def main():
    if os.getenv("RUN_LIVE_EVALUATION") != "yes":
        raise SystemExit("Live evaluation is opt-in. Set RUN_LIVE_EVALUATION=yes.")
    base = os.environ["BRIEFREADY_API_BASE"].rstrip("/")
    if urlsplit(base).scheme != "https" and urlsplit(base).hostname not in ("localhost", "127.0.0.1"):
        raise SystemExit("Remote evaluation requires HTTPS")
    token = os.environ["BRIEFREADY_EVAL_ACCESS_TOKEN"]
    cases = json.loads(Path(__file__).with_name("cases.json").read_text())
    count = int(os.getenv("EVAL_CASE_LIMIT", "2"))
    if not 1 <= count <= len(cases):
        raise SystemExit("Invalid case limit")
    results = []
    with httpx.Client(timeout=120, follow_redirects=False) as client:
        health = client.get(base + "/health")
        health.raise_for_status()
        configuration = health.json()
        for case in cases[:count]:
            start = time.monotonic()
            r = client.post(base + "/api/v1/briefs/analyze",
                headers={"Authorization":"Bearer "+token},
                json={"request":case["request"],"preferences":{"word_limit":250}})
            row = {"case":case["id"],"status":r.status_code,
                   "seconds":round(time.monotonic()-start,2)}
            if r.status_code == 200:
                row.update(score(case,r.json()))
                row["human_semantic_review"] = "pending"
            results.append(row)
            print(json.dumps(row,ensure_ascii=False))
            if r.status_code in (401,403,429,503):
                break
            # Respect the configured global minute reservation window.
            if len(results)<count:
                time.sleep(61)
    print(json.dumps({"provider":configuration.get("provider"),
                      "model":configuration.get("model"),
                      "cases_attempted":len(results)},ensure_ascii=False))

if __name__ == "__main__":
    main()
