/* PREVIEW (full-app) checker cadence, option C (Bernardo via Cypher, 30 Nov 17:58 UK): every 5 min near a launch or while a
   hold is active, every 15 min otherwise. Pure functions, no I/O. check-flights.js run() asks shouldRunTick() first and exits
   before any Launch Library / xAI call when it says run:false. A scrub or new time just moves t0. */
const MIN = 60000;
const LAUNCH_WINDOW = Object.freeze({ beforeMs: 24 * 3600e3, afterMs: 2 * 3600e3 }); // the one constant: T-0 − 24 h … (liftoff || T-0) + 2 h
const JITTER_GRACE_MS = 13 * MIN; // 15-min cadence: a tick at ≥ 13 min since the last real run still runs (cron / dispatch jitter)
const ms = (v) => (v == null || v === "" ? NaN : typeof v === "number" ? v : v instanceof Date ? v.getTime() : Date.parse(v));
function cadenceMinutes({ now, t0, holdActive, liftoffAt } = {}) {
  if (holdActive) return 5;
  const n = ms(now), t = ms(t0), l = ms(liftoffAt);
  if (!Number.isFinite(n) || !Number.isFinite(t)) return 15;
  const end = (Number.isFinite(l) ? l : t) + LAUNCH_WINDOW.afterMs;
  return t - LAUNCH_WINDOW.beforeMs <= n && n <= end ? 5 : 15;
}
function shouldRunTick({ now, t0, holdActive, liftoffAt, lastRunAt } = {}) {
  const cadence = cadenceMinutes({ now, t0, holdActive, liftoffAt });
  if (cadence === 5) return { run: true, cadence, reason: holdActive ? "hold active → every 5 min" : "launch window (T-0 − 24 h … liftoff / T-0 + 2 h) → every 5 min" };
  const n = ms(now), last = ms(lastRunAt);
  if (!Number.isFinite(last)) return { run: true, cadence, reason: "15-min cadence, no previous run recorded → run" };
  const since = n - last;
  if (since >= JITTER_GRACE_MS) return { run: true, cadence, reason: `15-min cadence, ${Math.round(since / MIN)} min since the last run → run` };
  return { run: false, cadence, reason: `15-min cadence, only ${Math.round(since / MIN)} min since the last run (< 13) → skip` };
}
module.exports = { LAUNCH_WINDOW, JITTER_GRACE_MS, cadenceMinutes, shouldRunTick };
