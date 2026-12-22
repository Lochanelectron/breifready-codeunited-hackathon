# Live integration evidence — 22 December 2026

Production: https://briefready-api-eta.vercel.app
Provider: Groq; Qwen 3.8 27B and Whisper Large V3 Turbo configuration.
Tested via an operator-created confirmed Supabase email account.
No test credentials or user data in this report.

| Run | Result | Observed evidence |
|---|---|---|
| [Text, attempt 1](https://github.com/Lochanelectron/breifready-codeunited-hackathon/actions/runs/51046369862/attempts/1) | Failed | HTTP 400 invalid_credentials; no inference reached |
| [Text, attempt 2](https://github.com/Lochanelectron/breifready-codeunited-hackathon/actions/runs/51046369862/attempts/2) | Passed | Health/login/session/quota/analyze/rewrite HTTP 200; quote and structure checks passed |
| [Vision](https://github.com/Lochanelectron/breifready-codeunited-hackathon/actions/runs/51049026006) | Passed | Login/session/quota and image extraction HTTP 200; response and confirmation flag present |

These are real API integration checks, not a semantic accuracy benchmark.
Text/vision output quality, humanization, refinement, voice, documents,
public signup/password recovery, two-user isolation and frontend E2E remain
to be evaluated. No claimed precision or time-saving statistics.
The proposed OLMo, SmolLM2, SmolVLM, Vosk and llama.cpp paths are optional
adapters, not the live hosted inference stack. Hosted provider is Groq.
