# Round 3 release verification

The first two changes passed the original 69 backend checks. The persistent history implementation at f288da4 passed the frontend build, mocked browser regression, restore/reload and CORS tests (Actions run 52135010635). These are not a live database or semantic benchmark.

## Release checks
- Run backend and frontend CI on the final branch. Inspect results before merging.
- Preview URLs use separate Vercel deployments; verify the frontend's API origin is the intended Round 3 backend. Do not mistake a green preview build for an end-to-end test.
- On the protected main branch after the corresponding backend has deployed, manually dispatch Live authenticated AI test with round3_integrity (two calls) and round3_context (one call). Existing test-account secrets and quotas apply. Do not change the protected environment's branch restriction.
- Inspect the logged synthetic responses for exact evidence, preservation of exclusions, realistic clarification, and no invented commitments. Structural assertions alone do not prove semantics. Record pass/fail and actual observations.
- With a dedicated account, generate a brief, edit and save, reload, compare and restore. Confirm the pre-restore version remains available; repeat in guest mode. Confirm cross-account isolation using synthetic records only.
- Version history retains 20 previous saved states in existing review JSON, not an unlimited audit log. Simultaneous edits from multiple tabs/devices are not reconciled; use one editing session per brief. Guest data is limited by browser storage and can be cleared by the browser.
- No new model calls per normal generation, no schema migration and no new paid service are required.
