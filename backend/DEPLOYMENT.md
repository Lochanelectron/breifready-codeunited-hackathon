# Current free-only deployment
Google OAuth + server-owned Gemini key. No Cloudflare token or user key entry.
1. Create Google Auth Platform Web OAuth client with exact frontend origin and redirect https://uzyagtiblwigcgkjcsdp.supabase.co/auth/v1/callback. Enable Google in Supabase, disable email/anonymous sign-in, configure exact site/redirect URLs. Testing-mode OAuth requires eligible test users.
2. Operator creates ONE dedicated unbilled Gemini project/key in AI Studio, verifies free-tier model availability, stores key privately in backend host. Do not enable billing. Quota shared by all users. Gemini proprietary; app source can be open-source.
3. Vercel Hobby backend project root backend, branch backend/briefready-mvp, or other verified free host. Previous connector permission and Railway quota blockers remain.
4. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, GEMINI_API_KEY (secret), GEMINI_FREE_PLAN_CONFIRMED=true only if verified billing disabled, FRONTEND_ORIGINS, MODEL_TIMEOUT. Flag is operator acknowledgment, not billing verification.
5. Before exposing AI endpoints publicly, implement durable per-user/global throttling and verify actual free quota. Test auth, inference, vision, speech, history isolation. No paid fallback.

Do not enable AI_PROVIDER=open on Vercel unless separately hosted model services are already available; the full optional runtime is intended for a Podman-capable host. See OPEN_STACK.md.
