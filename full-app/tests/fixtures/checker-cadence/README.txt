Proof checker-cadence (option C) test package, 30 Nov 2026. PREVIEW only. Base ace5af1.
Install layout (relative to a full-app/ dir):
  tests/test-checker-cadence.js
  tests/fixtures/checker-cadence/{cadence-cases.json, quiet-cases.json, MANIFEST.json}
The test reads fixtures from <dir of test file>/fixtures/checker-cadence, so deliver/ also runs as-is:
  node tests/test-checker-cadence.js                         (from full-app/, target = that full-app)
  CADENCE_APP_DIR=<full-app dir> node deliver/test-checker-cadence.js
No flag. Fails closed: a missing scripts/checker-cadence.js, a missing export (LAUNCH_WINDOW, cadenceMinutes, shouldRunTick,
MINOR_QUIET_MS, decide) or a throw is a counted ❌ and exit 1. Last line: "✅ CHECKER_CADENCE: all N passed" or
"❌ CHECKER_CADENCE: X of N failed". Exact window edges print "⚠️ RULING NEEDED" lines (not counted) until Scripto rules.
Offline: no network, no Firebase, no child processes, no file writes. SHA256SUMS lists every file.
