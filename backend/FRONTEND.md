# Integration contract for the frontend teammate

Base URL: http://localhost:8000; Swagger: /docs; JSON schema: /openapi.json.
Keep frontend work in its own branch. No paid APIs are necessary.

## Core workflow

POST /api/v1/briefs/analyze with:
```json
{
  "request": "Build a modern mobile-friendly website ASAP",
  "attachment_context": "",
  "preferences": {
    "context": "web development",
    "tone": "professional",
    "word_limit": 250,
    "friendly": false
  }
}
```
Response fields:
- original_request: exact initial text
- brief: editable plain text; confirmed items followed by To be confirmed section
- requirements: array of description/status/source/quote/question/priority/kind
- checklist: confirmed deliverables only
- questions: ordered clarification questions (question/priority/field_type/choices)
- word_count, exceeds_word_limit: soft target; do not hide unresolved requirements
- mascot_message: null in professional mode, fixed message otherwise

Keep original request visible. Show confirmed/unclear/missing with text labels
and source quotation. Render questions below the brief with editable fields.
Copy brief or questions using the Clipboard API. Manual edits stay in the UI
and may be saved to history. Do not execute HTML from the AI response.

POST /api/v1/briefs/refine: same body plus answers array of
{"question":"When is it due?","answer":"January 10"} and consent_to_update:true.
Only send nonblank answers; retain prior approved answers in the current session.
Call only after the user clicks Update Brief. Unanswered decisions remain open.
POST /api/v1/rewrite: {"text":"...","action":"grammar","word_limit":250}
or action humanize. Preview output before replacing any text.
POST /api/v1/attachments/extract: multipart form field file. Return context,
truncated, requires_confirmation. Display extracted context for user review;
send as attachment_context on analyze. TXT/PDF/DOCX/PNG/JPG/WEBP, max 3 MB.
Vision returns 503 until the vision model is configured.
GET /health: app health (not an inference health check).
Handle 400/413/415/422/502/503 with a neutral readable error; no mascot teasing on errors.
Voice transcription endpoint is implemented; requires hosted AI configuration.

## Auth and history

Use Supabase JS in the frontend with a project URL and publishable key only.
Never use a service-role key in the browser. Create a dedicated BriefReady
Supabase project, run backend/supabase/schema.sql in its SQL editor, configure
the allowed auth redirect URLs and email delivery, and test with two separate
users before enabling history.

- Email sign-in: Supabase auth.signInWithOtp({email, options:{emailRedirectTo:
  window.location.origin}}) using a magic link, or configure an email OTP
  template and verifyOtp. Register the exact redirect URL in Supabase.
- Continue as guest: no Supabase user/session or database write needed.
  Anyone can use the stateless analysis endpoints; history requires email login.
- Sign in is optional and only unlocks saved briefs. Do not automatically upload
  guest content when someone logs in.
- Save to history: signed-in user explicitly clicks Save or opts in to saving
  history. Use supabase.from('briefs').insert({original_request, brief, review})
  (user_id defaults to auth.uid()). Do not save attachment bytes.
- List: supabase.from('briefs').select('*').order('created_at',{ascending:false})
  with pagination. Delete: .delete().eq('id', id). RLS limits all actions to owner.
- Remember my decisions: interpreted as optional persistence of UI settings
  (mode, tone, word limit, context, guest preference), not reuse of old project
  requirements. Store those non-sensitive settings in localStorage only after
  explicit opt-in; clearing the toggle clears that storage. Keep prompts/answers
  out of localStorage. Clarifications only apply to the active brief.
  Do not override login/session security with this preference.
- Sign-out clears user-specific in-memory history and current session content.
  Guests can still copy results. No cross-user history.

## UI direction

Professional default: neutral background, blue accent, restrained borders,
clear typography, desktop dual pane with stacked mobile layout; familiar
Windows/Google productivity patterns without copying brand assets. Small
Friendly mode toggle in the toolbar. Mascot is the supplied hand-drawn pencil
with coffee and paper; teammate should place the original image in frontend
assets (not yet committed here). Show an unobtrusive speech bubble only when
friendly mode is enabled. Do not change brief content when changing mode.

Mascot messages must be authored, never model-generated from the user's input.
Safe examples: "A few loose ends. My pencil is ready!", "That's looking
brief-ready. Coffee break?", "A fresh coat of clarity. Lovely!".
No remarks about intelligence, grammar skill, identity, sensitive topics or
personal failures; no guilt, streak pressure or interruption. Keep it dismissible.

## Speech, export, undo and adaptive fields

Use POST /api/v1/speech/transcribe with multipart file (audio/webm, ogg, wav,
mp3, mp4 or flac; 3 MB maximum) and consent=true. Record only after explicit
microphone permission, stop after 60 seconds, then show the transcript for edit
before putting it into the original request. No automatic submission. If the
endpoint is unavailable, offer typing instead. Disclose cloud processing.

Read aloud: use the device's browser speechSynthesis API if supported, with a
Play and Stop control, preferring localService voices. No paid API or model
download. Availability and voice licences depend on browser/OS; do not claim
that browser voices are all open source. If unavailable, leave accessible text.

Use a native date/number control or text field as indicated by field_type.
For choice, display choices plus an editable Other option and Not sure/Skip.
Treat skipped questions as unresolved, not confirmed. Keep the original visible.
When regeneration would alter or omit previously confirmed requirements,
show the earlier and proposed text for review before replacing the brief.
This is ordinary user approval, not the removed separate Intent Lock feature.

Copy/export: download a UTF-8 text or Markdown Blob from the editable output.
Undo: keep a short in-memory edit stack, not persistent user data. Light/dark
theme: follow OS preference initially, allow manual override. Friendly toggle
must not change generation output or tone by itself.

For Vercel preview, files and audio are limited to 3 MiB so multipart requests
stay below platform payload limits. The frontend should check size before upload.
No production CORS wildcard. Set FRONTEND_ORIGINS to the actual frontend URL.

## Live Supabase project
Project URL: https://uzyagtiblwigcgkjcsdp.supabase.co
The private briefs table has been provisioned and RLS policies verified in the
live Mumbai project. Supabase security advisor returned no lints. Use the modern
publishable key from the project's Connect / API Keys dashboard, not a secret or
service-role key. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the
frontend deployment environment. Add the exact deployed frontend URL to the
Supabase Auth URL Configuration after the teammate publishes the frontend.
Email delivery and two-user end-to-end RLS tests remain pending. Default SMTP
is restricted to authorized addresses; do not claim public login is tested.
Guest mode stays available without any authentication.
