# BriefReady backend — first MVP increment

AI-assisted implementation, to be disclosed in the hackathon submission. All work is
isolated on backend/briefready-mvp. No frontend files are modified.

## Run locally

Python 3.11+ and a local llama.cpp server are required. From repository root:

    cd backend
    python -m venv .venv
    # Windows: .venv\Scripts\activate
    # Linux/macOS: source .venv/bin/activate
    pip install -r requirements.txt
    # Copy .env.example to .env (do not commit it)
    uvicorn app.main:app --reload --port 8000

Use an openly licensed compatible instruct GGUF model (OLMo 2 was proposed; test
hardware/quality before selecting the final checkpoint). Start llama.cpp using
its documented llama-server command, e.g.:

    llama-server -m /path/to/model.gguf --alias briefready --host 127.0.0.1 --port 8080 -c 8192

Set MODEL_URL and MODEL_NAME in .env to match your server. No paid inference API.
For vision, configure a separate local compatible multimodal llama.cpp server with
the correct projector if required, and set VISION_URL / VISION_MODEL. Check model
and projector licence/compatibility. The text pipeline works without vision.
The health route checks application startup, not model connectivity.

Open http://localhost:8000/docs for interactive Swagger docs.
Run tests with python -m pytest -q from backend/. Tests use synthetic data and
do not require model downloads. Live inference and Supabase RLS require further
integration testing. Dependencies are pinned initial candidates, not a lockfile.

## Frontend API contract (v1)

See FRONTEND.md. React teammate owns the visual UI; backend stays in backend/.
No cross-branch frontend changes. Default professional mode, optional mascot
mode. This is a first implementation, not the complete final product.

## Privacy

Guest analysis is stateless. Backend does not store prompts, files or model
results. No analytics. Avoid logging request bodies. Use a dedicated local
inference server; do not expose its port publicly. Public deployments need TLS,
request body limits, rate limiting and inference concurrency limits before launch.
File extraction is bounded but parsers still need sandboxing for public deployment.
No attachment is automatically treated as a confirmed requirement.

## Remaining work

Voice input (Vosk), read-aloud (eSpeak NG), live model accuracy/latency evaluation,
more exact word-limit control, live Supabase setup and two-user RLS testing,
frontend integration, production abuse protection, accessibility and deployment.
Grammar/humanize returns a draft for review, not guaranteed meaning preservation.
Exact source matching does not establish semantic correctness; users review all
generated requirements. The model is not yet benchmarked. No extra features
from the earlier optional recommendations (including Intent Lock).

## Cloud-first deployment
Use AI_PROVIDER=cloudflare with CF_ACCOUNT_ID and a restricted Workers AI token.
Set CF_FREE_PLAN_CONFIRMED=true only after verifying Workers Free in the dashboard.
No paid fallback or automatic upgrade. The confirmation flag is an operator
acknowledgment, not a billing API check. Free quota exhaustion must stop requests.
Qwen 3.8 27B is a candidate; live compatibility/quality remains to be tested.
Never commit tokens. Inform users their input is sent to hosted inference.
Cloudflare pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/

## Vercel preview
FastAPI entry point: app/main.py. Root directory: backend. Python 3.12.
The preview may be deployed without a model token for health/docs/validation
testing; inference endpoints fail closed. Upload limit is 3 MiB. Whisper-large-
v3-turbo voice endpoint uses the same guarded Workers AI account. Read-aloud
uses available local browser voices (see FRONTEND.md) rather than paid TTS.
Vercel Hobby is for non-commercial personal use; keep the hackathon demo
within this scope and its free limits. Do not enable billing upgrades.
