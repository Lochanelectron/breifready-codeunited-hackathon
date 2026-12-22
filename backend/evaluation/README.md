# Model evaluation
Twelve synthetic cases are starter tests, not a completed hackathon study.
Use the same cases, settings and prompts for Qwen 3.5 2B, Qwen 2.5 1.5B,
SmolLM2 1.7B and the original OLMo candidate. No user data.
Run actual model comparisons only after free hosting and auth are configured.
The runner defaults to two cases; each uses the application's real quota.
Do not run it in CI automatically. Set RUN_LIVE_EVALUATION=yes,
BRIEFREADY_API_BASE, BRIEFREADY_EVAL_ACCESS_TOKEN in a private environment;
optionally EVAL_CASE_LIMIT (1–12). Never commit or print the access token.
Reports include response status, latency, verbatim quote coverage and
question presence. These are proxies, NOT semantic precision or proof that
a quote entails the requirement. A human reviewer must assess confirmed
facts, missing/unclear classification, invented scope and question quality.
For rewrite tests manually compare preservation of numbers, negation and
meaning. Record errors, actual hosting configuration and model versions.
Expand to the proposed 40-case benchmark and user feedback before claiming
the proposal's impact targets. No measured model results yet.
