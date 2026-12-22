# Round 1 feature checklist (implementation, not results)

Reference: submitted 11-page BriefReady plan, pp. 3–6, 8–9. Later scope decision:
no separate Intent Lock or extra branded modules; preserve source facts and
review revised drafts. Keep future-scope items on p. 10 as future work.

| Requirement | Backend status | UI / remaining verification |
|---|---|---|
| Natural request / source evidence | implemented | original text and labels |
| Confirmed / unclear / missing | implemented | show source and open questions |
| Priority and dynamic questions | implemented | render typed fields |
| Consent-based refinement | implemented | approve before replacing draft |
| Editable brief, checklist, copy | API output | UI edit/copy/export |
| Grammar/humanize, tone, length | implemented soft limit | preview changes |
| Documents, images | parsers/vision adapter | live vision test |
| Voice typing | Whisper endpoint | mic + consent + live speech test |
| Read aloud | browser integration specified | local voice support / fallback |
| Undo, light/dark, text export | integration specified | UI implementation |
| Professional / friendly | optional fixed mascot response | toggle and mascot asset |
| Email / guest / saved briefs | stateless API, SQL schema | live Supabase schema deployed; auth + end-to-end RLS tests pending |
| Remember decisions | local prefs contract | opt-in UI, clear preferences |
| Hosting | Vercel config + Docker | verify live preview; final UI deployment |
| Evaluation | automated unit tests | ~40 annotated cases, 5–10 users; no invented results |

The proposed 90% precision, zero unsupported facts and 30% preparation-time
improvement are targets. Test on real consented or synthetic inputs.
Model output, cloud limits and user testing are not verified by unit tests.
Do not publish participant contact details in the public repository.

## Latest architecture decision
Google-only login replaces guests. Shared server-side Gemini key replaces Cloudflare and BYOK. No user key UI. Supabase history remains. OAuth configuration, model access, shared durable throttling, deployment and real integration testing pending.

Original-stack compatibility: OPEN_STACK.md tracks actual vs proposed tools; the optional OLMo/SmolVLM llama.cpp adapter and Vosk/eSpeak runtime have been written, not deployed. Podman build recipe added; Playwright and model benchmarks remain outstanding.

## Frontend alignment and quota
Reviewed frontend/workspace at ae8d281; existing API shapes match, auth header
and UI feature gaps documented in FRONTEND.md. Durable usage reservation code
and SQL added; verify migration/permissions and configure server-only secrets
and caps before deployment. No modifications to frontend/workspace.

Qwen3.5 2B, Qwen2.5 1.5B and SmolLM2 1.7B are cloud open-profile candidates with adapter routing and mock tests. No real model hosting or performance claim yet.

Latest decision supersedes Google-only auth: mandatory Supabase verified email/password login; no Google OAuth credentials or user AI keys. Email delivery, signup and frontend integration remain pending.

Groq Free Qwen 3.8 27B text/vision and Whisper Large V3 Turbo speech adapter implemented for hosted demo. Original open-model adapters retained. Live inference pending free-plan confirmation and authenticated tests.
