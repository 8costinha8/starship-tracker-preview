/* PREVIEW (full-app) p19 (Scripto 18:13 UK): ONE shared Launch Library cache + rate cap for check-flights, check-road and the
   mission-alert watcher. State = { calls: [ISO…], entries: { <url>: { at, json } }, backoffUntil, last429 }.
   - ≤ LL2_CAP_PER_HOUR (10) network calls per rolling hour across all three (call timestamps live in the shared state);
   - a cached response younger than maxAgeMs is reused (5-min mode: FRESH_5MIN_MS = 8 min);
   - cap reached → cached data; HTTP 429 → backoffUntil = now + Retry-After (default 15 min), last good data kept, never throws
     while any cached data exists. No cached data at all → throws (callers already treat that as "Launch Library unavailable").
   Store: where saved state already lives — Firestore app-state/ll2-cache in CI (firestoreStore); a JSON file for local / tests.
   Live data is never committed. */
const fs = require("fs"), path = require("path");
const LL2_CAP_PER_HOUR = 10, CAP_WINDOW_MS = 3600e3, FRESH_5MIN_MS = 8 * 60e3, DEFAULT_BACKOFF_MS = 15 * 60e3;
const blank = () => ({ calls: [], entries: {}, backoffUntil: null });
const tidy = (s, now) => { s = s && typeof s === "object" ? s : blank(); s.calls = (Array.isArray(s.calls) ? s.calls : []).filter((c) => { const t = Date.parse(c); return Number.isFinite(t) && now - t < CAP_WINDOW_MS; }); s.entries = s.entries && typeof s.entries === "object" ? s.entries : {}; return s; };
function memoryStore(init = null) { let v = init ? JSON.parse(JSON.stringify(init)) : null; return { load: async () => (v ? JSON.parse(JSON.stringify(v)) : null), save: async (s) => { v = JSON.parse(JSON.stringify(s)); }, peek: () => v }; }
function fileStore(p) { return { load: async () => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } }, save: async (s) => { try { fs.writeFileSync(p, JSON.stringify(s)); } catch {} } }; }
function firestoreStore(ref) { return { load: async () => { try { const d = await ref.get(); return d.exists && d.data().state ? JSON.parse(d.data().state) : null; } catch { return null; } }, save: async (s) => { try { await ref.set({ state: JSON.stringify(s) }); } catch {} } }; }
// CI: Firestore (same project / collection as the checkers' saved state). Otherwise LL2_CACHE_PATH or the runner temp dir.
function liveStore() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    try { const admin = require("firebase-admin"); if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
      return firestoreStore(admin.firestore().collection("app-state").doc("ll2-cache")); } catch {}
  }
  return fileStore(process.env.LL2_CACHE_PATH || path.join(process.env.RUNNER_TEMP || require("os").tmpdir(), "starship-ll2-cache.json"));
}
const retryMs = (err) => { const v = err && (err.retryAfter != null ? err.retryAfter : null); if (v == null || v === "") return DEFAULT_BACKOFF_MS; const n = Number(v); if (Number.isFinite(n)) return Math.max(0, n * 1000); const d = Date.parse(v); return Number.isFinite(d) ? Math.max(0, d - Date.now()) : DEFAULT_BACKOFF_MS; };
// → { data, source: "network"|"fresh-cache"|"cap-cache"|"backoff-cache"|"429-cache"|"error-cache", ageMs }
async function get(url, { store, fetchJson, now = Date.now, maxAgeMs = 0, log = () => {} } = {}) {
  if (!store || typeof fetchJson !== "function") throw new Error("ll2-cache: store and fetchJson are required");
  const t = now(); const s = tidy(await store.load(), t); const e = s.entries[url];
  const cached = (source) => { if (!e) { const err = new Error(`Launch Library ${source.replace("-cache", "")}: no cached data yet`); err.ll2Cache = source; throw err; } return { data: JSON.parse(e.json), source, ageMs: t - Date.parse(e.at) }; };
  if (e && maxAgeMs > 0 && t - Date.parse(e.at) < maxAgeMs) return cached("fresh-cache");
  if (s.backoffUntil && t < Date.parse(s.backoffUntil)) { log(`Launch Library: backing off until ${s.backoffUntil} (HTTP 429) — cached data`); return cached("backoff-cache"); }
  if (s.calls.length >= LL2_CAP_PER_HOUR) { log(`Launch Library: ${s.calls.length} calls in the last hour (cap ${LL2_CAP_PER_HOUR}) — cached data`); return cached("cap-cache"); }
  s.calls.push(new Date(t).toISOString()); await store.save(s); // the call counts even if it fails
  try {
    const data = await fetchJson(url);
    const s2 = tidy(await store.load(), now()); s2.entries[url] = { at: new Date(t).toISOString(), json: JSON.stringify(data) }; s2.backoffUntil = null; await store.save(s2);
    return { data, source: "network", ageMs: 0 };
  } catch (err) {
    if (err && err.status === 429) {
      const s2 = tidy(await store.load(), now()); s2.backoffUntil = new Date(t + retryMs(err)).toISOString(); s2.last429 = new Date(t).toISOString(); await store.save(s2);
      log(`::warning::Launch Library HTTP 429 — backing off until ${s2.backoffUntil}; keeping the last good data, no push from this`);
      return cached("429-cache");
    }
    if (e) { log(`Launch Library error (${err && err.message}) — last good data (${Math.round((t - Date.parse(e.at)) / 60000)} min old)`); return cached("error-cache"); }
    throw err;
  }
}
module.exports = { LL2_CAP_PER_HOUR, CAP_WINDOW_MS, FRESH_5MIN_MS, DEFAULT_BACKOFF_MS, get, memoryStore, fileStore, firestoreStore, liveStore };
