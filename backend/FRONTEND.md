# Current frontend contract: Supabase email login only
Mandatory Supabase email/password login replaces Google OAuth and guest login. No user API key entry.
Use VITE_SUPABASE_URL=https://uzyagtiblwigcgkjcsdp.supabase.co and VITE_SUPABASE_PUBLISHABLE_KEY from the dashboard. Sign up via supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin}}), verify email, then sign in via supabase.auth.signInWithPassword({email,password}). Use resetPasswordForEmail for recovery. Every POST requires Authorization: Bearer <Supabase access_token>. No Gemini keys in client code, headers, storage or history. Server uses a dedicated unbilled project key. /health and /docs public.
POST /api/v1/briefs/analyze: {request,attachment_context:"",preferences:{context:"general project",tone:"professional",word_limit:250,friendly:false}}.
Response: original_request, brief, requirements (description/status/source/quote/question/priority/kind/field_type/choices), checklist, questions, word_count, exceeds_word_limit, mascot_message.
POST /api/v1/briefs/refine: same body + answers:[{question,answer}], consent_to_update:true. Keep prior approved answers; review changes, no separate Intent Lock.
POST /api/v1/rewrite: {text,action:"grammar" or "humanize",word_limit:250}. Preview before replacing.
POST /api/v1/attachments/extract: multipart file, 3 MiB max, TXT/PDF/DOCX/PNG/JPG/WEBP. Review context before use.
POST /api/v1/speech/transcribe: multipart file + consent=true, 3 MiB max, up to 60 seconds, preview transcript. Read aloud with local browser speechSynthesis where supported.
Copy, edit, undo, text export, light/dark themes and optional friendly mascot unchanged. Remember decisions stores non-sensitive preferences only. Save history explicitly to Supabase briefs table, owner-only; clear on logout.
No API key UI. Disclose that AI inputs are sent to Google and free-tier content may be used to improve products; avoid confidential data. 429 = shared free quota exhausted, 401 = sign in, 403 = verified email account required, 502/503 = service issue. No paid fallback.
Email provider, SMTP and redirects must be configured; live inference is not verified. Before public release add durable shared per-user/global rate limits.

Optional administrator-selected open profile: /health reports provider, speech_format and read_aloud. For pcm-wav-16khz-mono, capture/resample microphone audio to mono 16 kHz signed 16-bit PCM WAV (max 60s); otherwise use hosted browser audio. If read_aloud=espeak-ng, authenticated POST /api/v1/speech/read-aloud with {text} returns WAV; play blob and revoke object URL. Hosted mode uses browser voices. No user mode/credential selection necessary.

## Alignment review of frontend/workspace (ae8d281)
The frontend's analyze/refine/rewrite/attachment/transcribe paths and body types
match the backend. Its current fetch calls omit Authorization; add the
Supabase access token to every POST in both getBrief and send. Preserve FormData
content-type handling. VITE_API_BASE_URL points to the hosted API (no trailing
slash). Never put GEMINI_API_KEY or SUPABASE_SERVER_SECRET in VITE variables.
Login must gate even sample mode in the submitted app; sample data is not AI.
App.run(refine) must pass attachment_context again, retain approved answers,
and set preferences.friendly to the actual toggle (backend only uses it for
mascot copy). Render checklist, copy prioritized questions and add humanize
via the existing rewrite action. Show priority and optional length warning.
Add explicit saved history and remember non-sensitive decisions via localStorage.
These changes belong to the frontend developer or a separate integration branch.
AI calls consume shared daily/minute and per-user daily reservations; a 429
means quota is unavailable. Do not automatically retry. No user key entry.

Usage defaults: 25 requests/user/day, 10,000 requests globally/day, and 2 requests globally/minute. Actual provider limits may be lower. Ordinary 24-hour effective global maximum is 2,880 because of the minute cap.

Cloud open-model routing is operator-only: Qwen3.5 2B review, Qwen2.5 1.5B alternative, SmolLM2 1.7B rewrite. Existing request shapes unchanged. Do not add browser model downloads or a provider/key selector.

Authenticated integration diagnostic: GET /api/v1/session with the same Bearer session token returns authenticated and usage_budget_connected booleans. It does not consume AI quota or return user details. /health exposes configuration-presence flags only, not actual provider readiness. Use this to distinguish login/database configuration from model availability.

Groq hosted profile: Qwen 3.8 27B text/vision and Whisper Large V3 Turbo voice. API shapes unchanged. No personal keys. Respect provider 429 responses; do not retry automatically. Input is sent to the cloud provider. No sensitive demo data.
