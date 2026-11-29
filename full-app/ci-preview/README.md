# PREVIEW ONLY — rehearsal fixes (full-app), not production

Inert copies for review. Nothing here runs: GitHub Actions only reads the repository-root `.github/workflows/`,
and this preview repo is not the production repo (8costinha8/starship-tracker was not changed).

1. Livestream stale-key (`scripts/push-policy.js`, classify): the T-60 "📡 Livestream ready" body names no vehicle or flight,
   so every flight shared the key `starship|livestream|<day>` and push-gate `staleCheck` silenced Flight 16's alert as
   "already pushed 13 Nov" (Flight 15's sent row). It is now keyed on the flight (`F16|livestream|<day>`) when the caller
   passes the flight (push-sync passes `road.flight`). A same-flight same-day repeat is still a duplicate.
   Test: `scripts/test-livestream-flight-key.js` (offline, 9/9).
2. Yearless crons (`mission-alert.yml`): the Flight 15 Ship 42 deorbit-watcher crons `35 19 14 11 *` and `50 19 14 11 *`
   (no year field → would fire every 14 November with flight 15 / deorbit_soon) are removed, with the schedule-only input
   fallbacks. The workflow is workflow_dispatch only. `validate.mjs --offline` no longer reports K6-annual-cron.

`rehearsal-fixes.diff` is the exact change. No notifications were sent; test-push.js / send-oneoff.js were not run.
