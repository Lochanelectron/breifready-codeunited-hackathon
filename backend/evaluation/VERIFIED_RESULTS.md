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

## Additional completed live suites

| Suite | Evidence | Result |
|---|---|---|
| Clarification | https://github.com/Lochanelectron/breifready-codeunited-hackathon/actions/runs/51050012160 | HTTP 400 without consent; HTTP 200 approved refinement, source evidence and mascot checks passed |
| Humanization | https://github.com/Lochanelectron/breifready-codeunited-hackathon/actions/runs/51050249818 | HTTP 200 and quantity retention check passed |
| Voice | https://github.com/Lochanelectron/breifready-codeunited-hackathon/actions/runs/51050375349 | HTTP 400 without consent; HTTP 200 transcription of synthetic eSpeak NG audio; expected keywords present |
| Documents | https://github.com/Lochanelectron/breifready-codeunited-hackathon/actions/runs/51050086942 | TXT/PDF/DOCX HTTP 200; known fixture contents extracted |
| Backend regression tests | https://github.com/Lochanelectron/breifready-codeunited-hackathon/actions/runs/51049883791 | Passed |

Two queued runs (51050038502 and 51050067152) were cancelled; later runs covered all suites successfully.
Live database RLS transaction tested owner insert/read/update/delete and blocked cross-user read/update/delete/insert using simulated authenticated claims. Transaction rolled back. This is not yet a two-real-account browser test.
Remaining: human semantic review, real microphone/read-aloud testing, public signup/recovery SMTP, frontend integration and browser E2E. All six live API suites passed their stated checks; no accuracy percentage or user-study claim.
