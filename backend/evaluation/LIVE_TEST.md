# Browser-only live verification

Use the GitHub Actions workflow "Live authenticated AI test" on main.
It never runs automatically or accepts arbitrary endpoints; it sends only
synthetic requests to the known production API and Supabase project. One
text run reserves two AI requests; vision reserves one. It does not print
passwords, session tokens, model prompts/outputs, or provider credentials.

1. In the dedicated BriefReady Supabase dashboard, Authentication > Users,
   create a disposable test user using an email address you control and a
   unique password. Only auto-confirm this operator-controlled test address;
   keep public email confirmation enabled.
2. On the repository Settings > Environments page, create an environment
   named briefready-live-test, restrict deployments to main, and add two
   environment secrets: BRIEFREADY_TEST_EMAIL and BRIEFREADY_TEST_PASSWORD.
   Do not use an existing personal account password or any privileged API key.
   Protect main/review workflow changes before using secrets. If environment
   approval is available, require it. Remove the test secrets/user after QA.
3. Actions > Live authenticated AI test > Run workflow > main. Choose text
   (email login, session and quota RPC, brief generation and grammar) or
   vision (email login, session and quota RPC, generated two-color PNG).
4. Check the job result. HTTP 429 is a real quota/capacity limit; do not retry
   automatically. Results are structural/evidence checks, not human quality
   ratings. Run voice and actual signup/email recovery via UI after SMTP
   and frontend setup. No direct auth.users inserts or disabled verification.

## Additional suites
Choose clarification (consent rejection + approved deadline and mascot),
humanize (rewrite and quantity retention), voice (synthetic eSpeak NG WAV;
consent rejection and transcript keywords), or documents (synthetic TXT/PDF/DOCX).
Each of the first three consumes one inference reservation; documents consumes
none. Synthetic audio is not evidence of real microphone or accent performance.
The eSpeak test generator runs in GitHub Actions, not on the visitor's device.
The live workflow uses checkout/setup-python v6 to address Node 20 warnings.
