# Free-only deployment checklist

Current backend branch: backend/briefready-mvp. Do not overwrite frontend branches.
A separate Vercel backend project was blocked by connector permission (403).
Railway refused new project creation because its free resource provision limit
was reached. Do not buy a plan or delete/reuse unrelated projects.
The existing Vercel project is left untouched for the frontend developer.

## Dashboard setup (no terminal)
1. Confirm Cloudflare Workers is on Free, not Paid, before enabling inference.
   See https://developers.cloudflare.com/workers-ai/platform/pricing/
   Free allocation exhaustion should fail rather than trigger paid overage.
2. Create a restricted API token with Workers AI access to this account only,
   via the Cloudflare dashboard. Store the value only as a secret on the backend
   host, never in GitHub or chat.
3. Create a separate Vercel Hobby backend project if permitted, for this
   noncommercial hackathon. Import the repository and select backend as root,
   FastAPI as framework, and backend/briefready-mvp as the deployed branch.
   Alternatively, a free Railway slot may be used with the backend Dockerfile
   if the user frees a slot voluntarily and no upgrade is required.
4. Set server-only environment variables AI_PROVIDER=cloudflare,
   CF_ACCOUNT_ID, CF_AI_TOKEN, CF_FREE_PLAN_CONFIRMED=true,
   CF_AI_MODEL=@cf/qwen/qwen3.8-27b. Confirm model availability and free plan.
   Set FRONTEND_ORIGINS to the exact deployed frontend origin. Use a restricted
   preview for testing; before public activation, add abuse protection and
   a durable shared request budget (free tier limits are the final cost cap).
5. Verify /health and /docs, then test analyze, refine, rewrite, vision,
   transcription with synthetic data. Mock CI is not evidence of live inference.
6. Update the frontend's API base URL, then configure Supabase redirect URLs
   and verify account isolation and email delivery. Keep guest mode available.

The project must not upgrade or fall back to a paid service automatically.
