# Head-to-head benchmark: BriefReady vs https://brief-ready.ai.studio/

Protocol fixed before viewing either system's outputs. Eight synthetic cases in head_to_head_cases.json; no customer data. The other site was not accessible to the assistant's web retrieval, so no competitor outputs or scores have been observed. Do not claim superiority yet.

## Procedure
1. Open both apps in separate tabs; use professional tone, standard 250 words (or nearest comparable setting), no attachments, new brief for every case. Record differences in settings and model if disclosed; don't assume the competitor model.
2. Paste the request verbatim. Record wall-clock seconds from pressing Generate to usable brief, including failures and quota errors; use the same network/device and alternate which app runs first.
3. Save complete brief, requirement statuses, quotes, questions and checklist. Record unavailable features as unavailable, not fabricated results. For revision, provide the identical follow-up answer with explicit approval, then capture the updated result.
4. Review outputs with app labels hidden where practical, ideally two independent reviewers. Score each dimension on 0–4: 0 absent/incorrect, 1 major issues, 2 mixed, 3 minor issues, 4 fully meets case expectations. Weighted score = rating/4 × weight. Report per-case results and average; separate semantic judgments from exact quote checks. No inference about model quality from build tests.
5. Core quality weights: factual preservation 20, no invented scope 20, gap detection 15, traceability 10, questions 10. Normalize these 75 points to 100 across all eight cases. Revision accuracy 10 points separately on revision case only. UX 5, multimodal 5 and speed 5 are separate product-level checks; do not penalize unrelated cases for missing revision or multimodal data.
6. For traceability, check verbatim quote AND whether it actually supports the status/claim. For gaps, use listed expected items as anchors, allow additional relevant questions. Conditional requirements must remain conditional. Record unsupported assumptions separately. Never reward wordiness.
7. Speed: report median and range of successful attempts, failure count, and actual timings; do not invent threshold-based scores. UX: task completion, clarity of status/evidence, ability to review and edit. Multimodal: same synthetic image, TXT/PDF and audio if both apps support them; separately record absent features. 
8. Engineering evidence: authentication, isolation, actual mail delivery, deployed endpoint tests, provider and quota disclosure. Mark unknown competitor capabilities unknown. No unsupported privacy or cost claims.

## Score sheet
For each case record app A/B, timestamp, input ID, settings, seconds, success/error, full output, factual score (0–4), no-invention score (0–4), gaps score (0–4), evidence score (0–4), questions score (0–4), reviewer notes and revision score if applicable. Keep raw outputs and reviewer agreement/disagreement. Eight cases are an exploratory comparison, not statistical proof.
