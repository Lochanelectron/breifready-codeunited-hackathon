# Original proposal and current implementation

The Round 1 proposal listed React/TypeScript/Tailwind, Python/FastAPI/Pydantic,
OLMo 2 Instruct/llama.cpp, SmolVLM/pypdf/python-docx, Vosk/eSpeak NG, and
Git/Podman/pytest/Playwright. Preserve functionality and disclose deviations.
The public hosted profile is Gemini + Supabase email auth, not a claim of open-source
inference. The alternate open profile is actual adapter code, but its models
have not been downloaded, run, or benchmarked and no free GPU host is secured.
Verified email sign-in stays mandatory in both profiles. Never ask visitors for keys.
Only a deployment administrator selects the profile; no automatic fallback.

| Proposed component | Hosted profile | Open profile |
|---|---|---|
| React/TS/Tailwind | teammate's frontend | same |
| Python/FastAPI/Pydantic | actual backend | same |
| OLMo 2 + llama.cpp | Gemini replacement | llama.cpp text adapter |
| SmolVLM | Gemini replacement | llama.cpp multimodal adapter |
| pypdf/python-docx | actual parsers | same |
| Vosk | Gemini transcription | Vosk PCM WAV implementation |
| eSpeak NG | browser speech synthesis | eSpeak NG WAV endpoint |
| Git/pytest | active GitHub CI | mock tests |
| Podman | compatible container build, unverified | Containerfile.open |
| Playwright | frontend E2E pending | frontend E2E pending |

## Optional administrator self-hosting (not required for the hackathon users)
Use a separately available machine, not the user's laptop or a paid GPU.
Run llama.cpp with a compatible OLMo 2 Instruct GGUF and a separate SmolVLM
Instruct GGUF plus matching mmproj. Follow the upstream llama.cpp server docs
for the chosen release, set the alias to olmo2 / smolvlm, bind privately, and
set OLMO_URL / SMOLVLM_URL to their OpenAI-compatible /v1 endpoints.
Model cards: https://huggingface.co/allenai/OLMo-2-1124-7B-Instruct
and https://huggingface.co/HuggingFaceTB/SmolVLM-500M-Instruct.
Check GGUF provenance and license; do not commit weights.
Get a licensed small Vosk English model from https://alphacephei.com/vosk/models,
mount it read-only and set VOSK_MODEL_PATH. Use only a reviewed model license.
Build with Podman from backend/: podman build -f Containerfile.open -t briefready-open .
Run in a trusted private network with model servers and set AI_PROVIDER=open,
the Supabase public client configuration, and frontend CORS origin.
No model downloads occur automatically in Vercel or CI.
Vosk input is mono 16 kHz 16-bit PCM WAV; eSpeak output is WAV.
Test real models before advertising support. The open profile is not a running
deployment, and the public demo uses Gemini if its free project is configured.

## Cloud-only model selection (December 22, 2026)
The user requests cloud processing, not browser model downloads. For an operator-
managed llama.cpp cloud server, use AI_PROVIDER=open, OPEN_REVIEW_MODEL=qwen35,
OPEN_REWRITE_MODEL=smollm2. Set QWEN35_URL and SMOLLM2_URL to actual /v1 endpoints,
with corresponding model aliases and server-only HTTPS bearer tokens as needed.
Set OPEN_REVIEW_MODEL=qwen25 to compare the alternative on identical test cases;
no automatic fallback. OLMo 2 remains a supported original-proposal candidate.
Qwen 3.5 0.8B is an optional rewrite candidate, not required alongside SmolLM2.
See https://huggingface.co/Qwen/Qwen3.5-2B,
https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct and
https://huggingface.co/HuggingFaceTB/SmolLM2-1.7B-Instruct (Apache-2.0).
All three lack ready-made Hugging Face Inference Providers deployments in their
model cards at review time. Free CPU Docker Spaces now require a subscription;
ZeroGPU is quota-limited. OCI Always Free A1 offers 2 OCPUs and 12 GB RAM subject
to capacity/reclamation. No cloud model instance has been provisioned. Vercel
Hobby is not a suitable host for the model weights. Benchmark CPU latency and
memory with quantized models before switching; configure Qwen non-thinking
mode on the tested llama.cpp release for JSON extraction. Do not load all
models concurrently without memory and throughput measurement. SmolVLM,
Vosk/eSpeak remain the optional open profile. All users sign in with verified email.
Existing Gemini configuration remains unchanged until a viable cloud host is
available; do not buy compute or silently change provider.
