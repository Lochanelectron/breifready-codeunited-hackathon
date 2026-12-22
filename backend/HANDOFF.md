# Frontend handoff

Candidate API base (provided by project owner): https://briefready-api-eta.vercel.app
Swagger: /docs. Machine-readable API: /openapi.json. Health: /health.
The public smoke workflow checks these API routes; do not mark live inference
ready until authenticated requests succeed with configured model credentials.

Frontend deployment variables:
- VITE_API_BASE_URL=https://briefready-api-eta.vercel.app
- VITE_SUPABASE_URL=https://uzyagtiblwigcgkjcsdp.supabase.co
- VITE_SUPABASE_PUBLISHABLE_KEY: modern publishable key from Supabase dashboard.

Authentication: mandatory verified email/password login, not Google OAuth.
Send Authorization: Bearer <session.access_token> on every protected POST.
For multipart requests, let the browser set Content-Type automatically.
Keep login and history using Supabase. Never place a Supabase server secret or
an AI provider token in any VITE variable. No user API keys or model downloads.
See FRONTEND.md for request and response shapes. CORS needs the exact deployed
frontend origin, which should be sent to the backend maintainer.
Public email signup/recovery requires SMTP configuration; model hosting and
live authenticated inference are still pending. Keep sample mode labeled.
