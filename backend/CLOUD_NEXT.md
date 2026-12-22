# Hosting and authentication next steps
The hosted API smoke test on main passed; authenticated inference not tested.
The new briefready-api Vercel project is not visible to the connected app;
grant access to that specific project without changing the frontend project.
Set the server environment variables from .env.example privately.
Enable Supabase email/password signup and confirmation; configure exact
frontend redirects and a custom SMTP sender. Default SMTP is limited to
project-team addresses; public registrations need custom SMTP. Brevo is a
candidate, subject to its free-tier and sender verification requirements.
Do not disable email verification or purchase a domain without approval.
https://supabase.com/docs/guides/auth/auth-smtp
https://developers.brevo.com/docs/supabase-smtp-integration

Cloudflare account catalog search on 2026-12-22 returned Qwen3.8 27B and
Qwen2.5 Coder 32B, not Qwen3.5 2B, Qwen2.5 1.5B, SmolLM2 or SmolVLM.
Do not silently substitute them. OCI Always Free A1 (2 OCPU, 12 GB total)
is a candidate for quantized CPU inference; capacity and speed are unverified.
https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
No OCI tenancy or VM was provisioned. Do not enable paid plans or rely on
trial credits. Keep llama.cpp services private or behind authenticated HTTPS.
Benchmark one model at a time before attempting concurrent serving.
No user API keys or local model downloads. The hosted API remains fail-closed
until admin credentials and inference are configured.

Production configuration: Supabase URL, publishable key and sensitive server secret were added and redeployed. Health returned 200; live authenticated RPC access remains unverified. GET /api/v1/session is the non-consuming integration check after a verified email login. It calls the service-only quota RPC with a null user, which returns false before updating counters. No token or secret is returned. Model hosting and SMTP still require operator setup.

Oracle excluded due to payment verification. Groq Free chosen for hosted demo; set AI_PROVIDER=groq and GROQ_FREE_PLAN_CONFIRMED=true only after checking actual organization is Free with no paid plan. Existing sensitive production variable BriefReady is supported directly (GROQ_API_KEY is conventional alias). Never read or commit its value. Public limits list 100 requests/day per chosen model, 10/minute, plus token/audio quotas. App caps do not increase provider limits. No fallback. SmolLM2 and smaller Qwen remain optional adapters, not deployed. Live inference pending.
