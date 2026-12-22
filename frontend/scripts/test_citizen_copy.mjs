// Wording shown to readers: case outcomes, headings and law names, on real agenda titles.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";
const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
function load(path) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInThisContext(`(function(exports,require){${code}\n})`)(exports, name => name.startsWith("@/") ? load(root + name.slice(2) + ".ts") : name.startsWith(".") ? load(resolve(dirname(path), name) + ".ts") : require(name));
  return exports;
}
const { caseOutcome, readableTitle, voteMeaning } = load(root + "lib/weekly-stories.ts");
const { voteDatePl } = load(root + "lib/format/dates-pl.ts");
const { nextStep } = load(root + "lib/process-status.ts");
const { actName } = load(root + "lib/law-types.ts");
const vote = (o = {}) => ({ id: 1, voting_number: 1, title: "Pkt. 1 projekt ustawy", topic: "całość projektu", description: null, short_title: null, date: "2026-12-18", yes: 250, no: 190, abstain: 0, majority_votes: 221, motion_polarity: "pass", ...o });

test("a personnel vote names the person who reached the required majority", () => {
  const options = [{ name: "Gierada Artur", votes: 213 }, { name: "Kopoczek Remigiusz", votes: 108 }];
  const ballot = vote({ kind: "ON_LIST", yes: 0, no: 0, majority_votes: 183, options });
  assert.equal(voteMeaning(ballot).label, "Wybrano: Gierada Artur");
  assert.match(voteMeaning({ ...ballot, majority_votes: 230 }).label, /^Żadna kandydatura/);
  assert.equal(voteMeaning({ ...ballot, options: null }).label, "Głosowanie nad kandydaturami");
});
test("Senate amendments are summed up; rejecting motions that fail keep the amendment", () => {
  const title = "Pkt. 33 Sprawozdanie Komisji o uchwale Senatu w sprawie ustawy o zmianie ustawy - Kodeks wyborczy";
  const amendment = (n, yes) => vote({ id: n, voting_number: n, title, topic: `poprawka ${n}`, motion_polarity: "amendment", yes, majority_votes: 208 });
  assert.equal(caseOutcome([amendment(1, 124), amendment(2, 300)]).label, "Sejm przyjął część poprawek Senatu");
  assert.equal(caseOutcome([amendment(1, 124), amendment(2, 100)]).label, "Sejm przyjął wszystkie głosowane poprawki Senatu");
});
test("agenda titles become readable headings", () => {
  assert.equal(readableTitle("Pkt. 28 Sprawozdanie Komisji o uchwale Senatu w sprawie ustawy o zmianie ustawy o Polskiej Akademii Nauk (druki nr 3511 i 3514)"),
    "Poprawki Senatu do ustawy o zmianie ustawy o Polskiej Akademii Nauk");
  assert.equal(readableTitle("Pkt. 30 Pierwsze czytanie rządowego projektu ustawy o zmianie ustawy - Kodeks postępowania w sprawach o wykroczenia (druk nr 3334) - kontynuacja"),
    "Rządowy projekt ustawy o zmianie ustawy - Kodeks postępowania w sprawach o wykroczenia");
});
test("a vote held late in the evening keeps its date", () => {
  assert.equal(voteDatePl("2023-12-12T23:41:00+00:00"), "12 grudnia 2023");
});
test("next step is explained for bills only", () => {
  assert.match(nextStep({ kind: "bill", status_label: "Przekazana prezydentowi" }), /21 dni/);
  assert.equal(nextStep({ kind: "resolution", status_label: "Przekazana prezydentowi" }), null);
});
test("act names drop the date but keep the subject", () => {
  assert.equal(actName("Ustawa z dnia 26 czerwca 1974 r. Kodeks pracy."), "Kodeks pracy");
  assert.equal(actName("Ustawa z dnia 23 maja 1991 r. o związkach zawodowych."), "Ustawa o związkach zawodowych");
});
