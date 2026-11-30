/* PREVIEW (full-app) test, D3 (Bernardo's pick, 30 Nov): the compact past FAA line on PAST flight cards (Flight Log and
   past-flight Road cards) shows the exact issue date of that entry: "Launch licence issued 5 Apr" (day + short month from the
   entry's own date, no year, no leading zero), not "Launch licence / Issued in April". No date known → "Launch licence issued"
   (never invented). A manual override still wins word for word. The upcoming Road card never calls the past helpers.
   Every flight; offline, nothing fetched, sent or written.
   node scripts/test-past-faa-date.js   (ROOT_DIR=<full-app dir> runs it against another tree's app.js) */
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT_DIR ? path.resolve(process.env.ROOT_DIR) : path.join(__dirname, "..");
const H = require(path.join(ROOT, "scripts", "handover.js")), FL = require("./flightlog.js");
const APP = path.join(ROOT, "app.js");
let pass = 0, fail = 0; const check = (ok, name) => { if (ok) { pass++; console.log(`✅ ${name}`); } else { fail++; console.log(`❌ ${name}`); } };
function app(wantList) {
  const src = fs.readFileSync(APP, "utf8").replace(/^const nowMs = .*$/m, "const nowMs = () => globalThis.__SIM_NOW;");
  const lines = src.split("\n"), starts = [];
  lines.forEach((l, i) => { const m = l.match(/^(?:async\s+)?(?:const|let|function)\s+([A-Za-z_$][\w$]*)/); if (m) starts.push({ name: m[1], i }); });
  const decl = (name) => { const k = starts.findIndex((s) => s.name === name); if (k < 0) return null;
    let end = lines.length; for (let j = starts[k].i + 1; j < lines.length; j++) if (/^(?:\S)/.test(lines[j]) && !/^[}\])]/.test(lines[j])) { end = j; break; }
    return lines.slice(starts[k].i, end).join("\n"); };
  const names = new Set(starts.map((x) => x.name));
  const want = wantList.filter((n) => names.has(n));
  const have = new Set(), parts = [];
  const add = (n) => { if (have.has(n)) return true; const d = decl(n); if (!d) return false; have.add(n); parts.unshift(d); return true; };
  want.forEach(add);
  for (let k = 0; k < parts.length; k++) for (const w of new Set(parts[k].match(/[A-Za-z_$][\w$]*/g) || [])) { if (!names.has(w) || have.has(w)) continue; const d = decl(w); if (!d || /className=|<\/[a-z]|^\s*<[A-Za-z]/m.test(d)) continue; have.add(w); parts.unshift(d); k = -1; break; }
  const window = { RoadPick: require("./road-pick.js"), RoadFlightLog: FL, RoadHandover: H, RoadCleanup: require("./cleanup.js"), addEventListener() {}, dispatchEvent() {}, location: { search: "" } };
  const React = { createElement() { return null; } }, document = {}, localStorage = { getItem() { return null; }, setItem() {} };
  const ret = `return { ${want.join(", ")}, lastLogged: () => LAST_LOGGED_N };`;
  for (let tries = 0; tries < 400; tries++) {
    try { return new Function("window", "React", "document", "localStorage", `${parts.join("\n")}\n${ret}`)(window, React, document, localStorage); }
    catch (e) { const m = String(e.message).match(/^(\w+) is not defined/) || String(e.message).match(/Cannot access '(\w+)' before initialization/);
      if (!m) throw e;
      if (/before initialization/.test(e.message)) { const i = parts.findIndex((p) => new RegExp(`^(?:const|let|function)\\s+${m[1]}\\b`).test(p)); const [p] = parts.splice(i, 1); parts.unshift(p); continue; }
      if (!add(m[1])) throw new Error(`no top-level ${m[1]} in app.js`); }
  }
  throw new Error("could not load app.js functions");
}

const A = app(["pastSummary", "pastCompactTiers"]);
const base = JSON.parse(fs.readFileSync(path.join(ROOT, "road.json"), "utf8"));
const FMT = /^Launch licence issued ([1-9]|[12]\d|3[01]) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/;
// the compact helper on its own: the entry's own date, exact
for (const [text, want] of [["Launch licence issued 5 Apr", "Launch licence issued 5 Apr"], ["Launch licence issued 05 Apr", "Launch licence issued 5 Apr"],
  ["Launch licence issued 13 Nov", "Launch licence issued 13 Nov"], ["Launch licence issued 26 Sep 2026", "Launch licence issued 26 Sep"]]) {
  const t = A.pastCompactTiers(base, 99, { box: "faa", vehicle: "Licence", text });
  check(!!t && t[0] === want && FMT.test(t[0]) && t.every((x) => !/\n|Issued in|\b20\d\d\b/.test(x)), `[faa] ${JSON.stringify(text)} → ${JSON.stringify(t && t[0])} (want ${JSON.stringify(want)}; tiers ${JSON.stringify(t)})`);
}
check(A.pastCompactTiers(base, 99, { box: "faa", vehicle: "Licence", text: "Launch licence issued" }) === null, `[faa] no date known → not compacted, stays "Launch licence issued" (no invented date)`);
// as the past cards get it (Flight Log + past Road cards both read pastSummary)
for (const n of [15, 14]) {
  const f = A.pastSummary(base, n).find((e) => e.box === "faa");
  check(!!f && FMT.test(f.text) && !/Issued in/.test(f.tiers.join(" ")), `[F${n}] past FAA line: ${JSON.stringify(f && f.text)} (tiers ${JSON.stringify(f && f.tiers)})`);
  const r = JSON.parse(JSON.stringify(base)); r.box_overrides = { [n]: { faa: { latest: "Licence modified 2 Mar" } } };
  const o = A.pastSummary(r, n).find((e) => e.box === "faa");
  check(!!o && o.text === "Licence modified 2 Mar", `[F${n}] manual override still wins word for word: ${JSON.stringify(o && o.text)}`);
}
// upcoming Road card is untouched: the past helpers are only called from pastSummary
const src = fs.readFileSync(APP, "utf8"), calls = (src.match(/pastCompactTiers\(/g) || []).length;
check(calls === 2, `pastCompactTiers is defined once and called only from pastSummary (${calls} occurrences)`);
console.log(`\n${fail ? "❌" : "✅"} ${pass} passed, ${fail} failed (offline — nothing fetched, sent or written)`);
process.exit(fail ? 1 : 0);
