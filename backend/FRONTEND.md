# Current frontend contract: Google login only
Mandatory Supabase Google OAuth replaces guest and email-only login. No user API key entry.
Use VITE_SUPABASE_URL=https://uzyagtiblwigcgkjcsdp.supabase.co and VITE_SUPABASE_PUBLISHABLE_KEY from the dashboard. Sign in via supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin}}). Only basic identity scopes. Every POST requires Authorization: Bearer <Supabase access_token>. No Gemini keys in client code, headers, storage or history. Server uses a dedicated unbilled project key. /health and /docs public.
POST /api/v1/briefs/analyze: {request,attachment_context:"",preferences:{context:"general project",tone:"professional",word_limit:250,friendly:false}}.
Response: original_request, brief, requirements (description/status/source/quote/question/priority/kind/field_type/choices), checklist, questions, word_count, exceeds_word_limit, mascot_message.
POST /api/v1/briefs/refine: same body + answers:[{question,answer}], consent_to_update:true. Keep prior approved answers; review changes, no separate Intent Lock.
POST /api/v1/rewrite: {text,action:"grammar" or "humanize",word_limit:250}. Preview before replacing.
POST /api/v1/attachments/extract: multipart file, 3 MiB max, TXT/PDF/DOCX/PNG/JPG/WEBP. Review context before use.
POST /api/v1/speech/transcribe: multipart file + consent=true, 3 MiB max, up to 60 seconds, preview transcript. Read aloud with local browser speechSynthesis where supported.
Copy, edit, undo, text export, light/dark themes and optional friendly mascot unchanged. Remember decisions stores non-sensitive preferences only. Save history explicitly to Supabase briefs table, owner-only; clear on logout.
No API key UI. Disclose that AI inputs are sent to Google and free-tier content may be used to improve products; avoid confidential data. 429 = shared free quota exhausted, 401 = sign in, 403 = Google account required, 502/503 = service issue. No paid fallback.
Google OAuth provider and redirects must be configured; live inference is not verified. Before public release add durable shared per-user/global rate limits.

Optional administrator-selected open profile: /health reports provider, speech_format and read_aloud. For pcm-wav-16khz-mono, capture/resample microphone audio to mono 16 kHz signed 16-bit PCM WAV (max 60s); otherwise use hosted browser audio. If read_aloud=espeak-ng, authenticated POST /api/v1/speech/read-aloud with {text} returns WAV; play blob and revoke object URL. Hosted mode uses browser voices. No user mode/credential selection necessary.
