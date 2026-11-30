/* PREVIEW (full-app) test, Tusk B1 (30 Nov): a manual override for a past Road box (road.box_overrides[n][box].latest, 15 Nov
   rule: a manual override wins) is shown word for word on the Flight Log card, never re-compacted; rows with no override keep
   the compact "what / when" wording. Every box type, the past Launch date box too (pastRoadGroup) (30 Nov scope: FAA, Pad, Cryo, Raptor, Static and any other), every
   flight; date wording of non-override rows is untouched. Offline, nothing fetched, sent or written.
   node scripts/test-past-override.js   (ROOT_DIR=<full-app dir> runs it against another tree's app.js, e.g. 569c32a) */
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

const A = app(["pastSummary", "pastOverride", "pastRoadGroup"]);
const base = JSON.parse(fs.readFileSync(path.join(ROOT, "road.json"), "utf8"));
const rows = (r, n) => A.pastSummary(r, n).map((e) => ({ box: e.box, vehicle: e.vehicle, text: e.text, tiers: e.tiers }));
const show = (e) => (e ? JSON.stringify(e.text) : "none");
for (const n of [15, 14]) {
  const plain = rows(base, n);
  const BOXES = [...new Set(plain.map((e) => e.box))];
  check(["cryo", "raptor", "static", "pad", "faa"].every((b) => BOXES.includes(b)), `[F${n}] past card has every box type (${BOXES.join(", ")})`);
  const LINES = { faa: "Licence modified 2 Mar", pad: "Stacked 10 Nov · Wet dress 12 Nov", cryo: "Cryo proof testing done 3 Oct (manual)", raptor: "All engines installed 20 Oct (manual)", static: "Static fire done 5 Nov (manual)" };
  for (const [box, line] of BOXES.map((b) => [b, LINES[b] || `Manual line for ${b} 1 Dec`])) {
    const r = JSON.parse(JSON.stringify(base)); r.box_overrides = { [n]: { [box]: { status: "done", statusText: "Complete", latest: line } } };
    const got = rows(r, n), mine = got.filter((e) => e.box === box), o = mine.find((e) => e.text !== line) || mine[0];
    check(mine.length > 0 && mine.every((e) => e.text === line && JSON.stringify(e.tiers) === JSON.stringify([line])), `[F${n} ${box}] override shown word for word on every ${box} row, no compaction: want ${JSON.stringify(line)}, got ${show(o)} (${mine.length} row(s); tiers ${o ? JSON.stringify(o.tiers) : "-"})`);
    const others = got.filter((e) => e.box !== box), plainOthers = plain.filter((e) => e.box !== box);
    check(JSON.stringify(others) === JSON.stringify(plainOthers), `[F${n} ${box}] rows with no override unchanged (${others.length} rows)`);
  }
  const cryo = plain.find((e) => e.box === "cryo");
  check(!!cryo && /\n/.test(cryo.text) && /^Completed (?:by|in|on) /m.test(cryo.text.split("\n")[1] || ""), `[F${n}] a row with no override still compacts ("what / when"): ${show(cryo)}`);
}
// the past Launch date box (built from the logged liftoff, not from the summary): its override wins too
for (const n of [15, 14]) {
  const FLx = [{ n, date: n === 15 ? "2026-11-13T22:47:36Z" : "2026-10-13T23:23:00Z", pad: "Pad 2" }];
  const g0 = A.pastRoadGroup(base, n, FLx, []), d0 = g0 && g0.cards.find((c) => c.box === "date");
  const r = JSON.parse(JSON.stringify(base)); r.box_overrides = { [n]: { date: { latest: "Launch date override 7 Mar" } } };
  const g = A.pastRoadGroup(r, n, FLx, []), d = g && g.cards.find((c) => c.box === "date");
  check(!!d0 && !!d && d.text === "Launch date override 7 Mar" && d.iso === d0.iso, `[F${n} date] override wins on the past Launch date box, as written (${d && JSON.stringify(d.text)}; was ${d0 && JSON.stringify(d0.text)})`);
  check(!!g && JSON.stringify(g.cards.filter((c) => c.box !== "date").map((c) => c.text)) === JSON.stringify(g0.cards.filter((c) => c.box !== "date").map((c) => c.text)), `[F${n} date] no other box changes`);
}
console.log(`\n${fail ? "❌" : "✅"} ${pass} passed, ${fail} failed (offline — nothing fetched, sent or written)`);
process.exit(fail ? 1 : 0);
