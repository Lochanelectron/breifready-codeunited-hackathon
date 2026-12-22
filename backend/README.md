# BriefReady backend
FastAPI + Supabase Google OAuth + server-owned Gemini free-tier key.
Users sign in only; never enter credentials other than normal Google OAuth.
Use Python 3.12 and requirements.txt. See DEPLOYMENT.md and FRONTEND.md.
No local models, no shared key in GitHub, no paid fallback. Shared quota is limited.
Gemini is proprietary; project source may be open-source. Free-tier inputs may be
used by Google to improve products. Do not use confidential content.
Automated mock tests do not establish live provider availability.
AI-assisted implementation; disclose for hackathon. Frontend branch untouched.

Optional open-source profile: see OPEN_STACK.md. Requires separate private model servers, Vosk model, and eSpeak NG. It is not enabled or live-tested on the hosted deployment.
