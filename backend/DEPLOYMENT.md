# Current free-only deployment
Google OAuth + server-owned Gemini key. No Cloudflare token or user key entry.
1. Create Google Auth Platform Web OAuth client with exact frontend origin and redirect https://uzyagtiblwigcgkjcsdp.supabase.co/auth/v1/callback. Enable Google in Supabase, disable email/anonymous sign-in, configure exact site/redirect URLs. Testing-mode OAuth requires eligible test users.
2. Operator creates ONE dedicated unbilled Gemini project/key in AI Studio, verifies free-tier model availability, stores key privately in backend host. Do not enable billing. Quota shared by all users. Gemini proprietary; app source can be open-source.
3. Vercel Hobby backend project root backend, branch backend/briefready-mvp, or other verified free host. Previous connector permission and Railway quota blockers remain.
4. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, GEMINI_API_KEY (secret), GEMINI_FREE_PLAN_CONFIRMED=true only if verified billing disabled, FRONTEND_ORIGINS, MODEL_TIMEOUT. Flag is operator acknowledgment, not billing verification.
5. Before exposing AI endpoints publicly, implement durable per-user/global throttling and verify actual free quota. Test auth, inference, vision, speech, history isolation. No paid fallback.

Do not enable AI_PROVIDER=open on Vercel unless separately hosted model services are already available; the full optional runtime is intended for a Podman-capable host. See OPEN_STACK.md.

## Durable shared usage protection
Apply backend/supabase/usage_budget.sql to the dedicated project. Server only:
SUPABASE_SERVER_SECRET (modern secret key preferred, legacy service_role JWT
supported), AI_DAILY_LIMIT, AI_PER_USER_DAILY_LIMIT, AI_PER_MINUTE_LIMIT.
Requested defaults: 10,000 global/day, 25 per user/day, 2 global/minute.
These application caps are not provider quotas; lower them if needed to stay
within verified free-tier limits. At 2 global/minute, at most 2,880 requests
fit in an ordinary 24-hour day. The shared minute cap is not per-user. The RPC reserves
before each model call, including failed calls, and never refunds. Daily reset
uses Pacific time; minute windows are fixed. Token-based provider limits can
still cause 429. Counters contain user UUID and counts only, prune after 3 days
on the next reservation. No user can execute this RPC through the frontend.
If reservation fails, no inference proceeds. Never share the server secret.

Cloud model choices are configured in OPEN_STACK.md and .env.example. Keep Gemini as the provisional configured profile until a free model server is secured and tested; no user browser inference or personal API keys.
