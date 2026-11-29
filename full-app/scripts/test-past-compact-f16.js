/* PREVIEW (full-app) test: compact "what / when" wording on past-flight (Flight Log) Road boxes, incl. F16-style sentences.
   Offline, pure: evaluates app.js's own past-compact helpers. Display-only; the upcoming Road card never calls them. */
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };
const code = [cut("const PAST_DAY = ", "// Dates and lines for the Full stack"), cut("function pastFlightSources(", "function pastDateInText("), cut("const PAST_MONTHS = ", "// --- past-road helpers")].join("\n");
const F = new Function(code + "\nreturn { pastCompactWhat, pastCompactTiers };")();
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(`${ok ? "✅" : "❌"} ${m}`); };
// F16 as it would look in the Flight Log (archive[16]): summary texts as today's live F16 card lines, dates from real F16 entries
const road = { archive: { 16: { entries: [
  { box: "cryo", text: "Ship 43 completed two cryo proof tests at Massey's.", date: "26 Oct", when: Date.parse("2026-10-26T12:00:00Z") },
  { box: "static", text: "Booster 23 completed a 33-engine static fire.", date: "2 Dec", when: Date.parse("2026-12-02T12:00:00Z") },
  { box: "static", text: "Ship 43 fired all six engines.", date: "4 Dec", when: Date.parse("2026-12-04T12:00:00Z") } ] } } };
const cases = [
  ["cryo", "Ship 43", "Ship 43 completed two cryo proof tests at Massey's.", "Two rounds of Cryo tests\nCompleted by October"],
  ["static", "Booster 23", "Booster 23 completed a 33-engine static fire.", "33-engine static fire\nCompleted by December"],
  ["static", "Ship 43", "Ship 43 fired all six engines.", "All six engines fired\nCompleted by December"],
];
const out = [];
for (const [box, vehicle, text, want] of cases) {
  const t = F.pastCompactTiers(road, 16, { box, vehicle, text });
  out.push({ text, tiers: t });
  check(t && t[0] === want, `${text} → ${JSON.stringify(t && t[0])}`);
  check(t && t.every((x) => x.split("\n").length <= 2), "two lines max at every tier");
}
// F14 / F15 lines already shipped stay the same
check(F.pastCompactWhat("cryo", "Ship 42 completed two back-to-back cryo proof tests, then its third.", "Ship 42")[0] === "Three rounds of Cryo tests", "F15 Ship 42 cryo unchanged");
check(F.pastCompactWhat("static", "Booster 22 completed a full-duration 33-engine static fire on Pad 2.", "Booster 22")[0] === "Full-duration 33-engine static fire", "F15 Booster 22 static unchanged");
check(F.pastCompactWhat("cryo", "Booster 22 completed its first full cryo test.", "Booster 22")[0] === "First full Cryo test", "F15 Booster 22 cryo unchanged");
// no date → keep the live wording (never invented)
check(F.pastCompactTiers({ archive: { 16: { entries: [] } } }, 16, { box: "static", vehicle: "Ship 43", text: "Ship 43 fired all six engines." }) === null, "no real date → no compact line (live wording kept)");
// in-progress / unknown wording → no compact line
check(F.pastCompactWhat("raptor", "Engine installation under way since 26 Oct.", "Ship 43") === null, "in-progress wording is never reworded as complete");
console.log(JSON.stringify(out, null, 1));
console.log(`${fail ? "❌" : "✅"} ${pass} passed, ${fail} failed (offline)`);
process.exit(fail ? 1 : 0);
