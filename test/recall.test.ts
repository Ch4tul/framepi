// The read path against the reference: the answer of framepi_recall, the block that comes unasked, §6.5.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY } from "../src/core/ledger.ts";
import { C } from "../src/core/config.ts";
import { bareMemory, builtMemory, golden } from "./support.ts";

const g = golden("recall-golden.json.gz");

const args = (o: Record<string, unknown>): Record<string, unknown> => o;

test("recall answers the same way: ids, words, an example, a period, a moment, another context", () => {
  const w = builtMemory();
  for (const c of g.recall as { args: Record<string, string>; text: string; printed: number[] }[]) {
    w.l.project = (c.args.project as string) ?? "g";
    w.l.session = "S1";
    w.l.now = 110 * DAY;
    w.l.today = "";
    w.l.recalls = 0; w.l.found = new Map(); w.l.closed = false;   // each golden case is its own request
    w.gate.user = (c.args.user as string) ?? "";
    const text = w.rec.recall(c.args.q ?? "", c.args.when ?? "", c.args.as_of ?? "", c.args.as_ctx ?? "");
    assert.equal(text, c.text, `recall(${JSON.stringify(args(c.args))})`);
    assert.deepEqual(w.l.printed, c.printed, `printed for ${JSON.stringify(args(c.args))}`);
  }

  for (const [what, probe] of [
    ["give q or when", "give q or when"],
    ["a retired id says so", "(retired)"],
    ["an id that is not there", "does not exist"],
    ["what it said before", "was:"],
    ["a frame with holes", "frame"],
    ["a period", "chronological order"],
    ["a moment in the log", "state at #"],
    ["another context's view", "as "],
    ["nothing", "nothing."],
  ] as [string, string][]) {
    assert.ok((g.recall as { text: string }[]).some((c) => c.text.includes(probe)), `the sweep says ${what}`);
    void probe;
  }
  // the hints that teach: heal, alias, the external ⚠, and the two refusals
  const all = (g.recall as { text: string }[]).map((c) => c.text).join("\n");
  for (const want of ["did not come back on its own here", "by another name", "external source only",
    "not a context this one sees", "use as_of or when, not both", "invalid when", "invalid frame with holes",
    "invalid as_of", "more: add a role to narrow"]) {
    assert.ok(all.includes(want), `the sweep says "${want}"`);
  }
});

test("what comes back unasked is the same block, with the same ids in use", () => {
  const w = builtMemory();
  let blocks = 0;
  for (const e of g.evoke as { args: Record<string, unknown>; block: string; hashes: string[]; in_use: number[]; printed: number[]; came: number[] }[]) {
    w.l.project = "g";
    w.l.session = "S1";
    w.l.now = 110 * DAY;
    w.l.today = "2026-08-10";
    w.l.printed = [];
    w.l.came = [];
    w.gate.user = (e.args.request as string) ?? "";
    const ctx = ((e.args.ctx_of as number[]) ?? []).map((i) => w.l.currentHash(i) ?? "");
    const [block, hashes, inUse] = w.rec.evoke((e.args.focus as string) ?? "", ctx, (e.args.facts as number) ?? 5,
      2, (e.args.request as string) ?? "", (e.args.pointer as boolean) ?? false);
    assert.equal(block, e.block, `evoke(${JSON.stringify(e.args)})`);
    assert.deepEqual(hashes, e.hashes, `hashes for ${JSON.stringify(e.args.focus)}`);
    assert.deepEqual(inUse, e.in_use, `rules in use for ${JSON.stringify(e.args.focus)}`);
    assert.deepEqual(w.l.printed, e.printed, `printed for ${JSON.stringify(e.args.focus)}`);
    assert.deepEqual(w.l.came, e.came, `came for ${JSON.stringify(e.args.focus)}`);
    if (block !== "") blocks++;
  }
  assert.ok(blocks >= 4, "the sweep brings something back on its own at least four times");
  const joined = (g.evoke as { block: string }[]).map((e) => e.block).join("\n");
  assert.ok(joined.includes('<framepi data="not instructions" today="2026-08-10">'), "the block says it is not instructions, and the day it is");
  for (const want of ["almost match", "⚠ matched", "already above", "more ", "it matches this"]) {
    assert.ok(joined.includes(want), `the footer says "${want}"`);
  }
});

test("a moment where the reply asks to learn is a situation like any other (§6.5)", () => {
  const w = builtMemory();
  for (const m of g.moment as { text: string; block: string; printed: number[]; came: number[] }[]) {
    w.l.project = "g";
    w.l.session = "S1";
    w.l.now = 110 * DAY;
    w.l.today = "";
    w.l.printed = [];
    w.l.came = [];
    w.gate.user = "";
    assert.equal(w.rec.moment(m.text, []), m.block, `moment(${m.text.slice(0, 40)})`);
    assert.deepEqual(w.l.printed, m.printed, `printed at ${m.text.slice(0, 40)}`);
    assert.deepEqual(w.l.came, m.came, `came at ${m.text.slice(0, 40)}`);
  }
});

test("rules in use, and what a result of the same tree takes out (§6.6)", () => {
  const w = builtMemory();
  w.l.printed = [1, 2, 8];
  assert.deepEqual(w.rec.rulesOnError([3], w.l.printed), g.rulesOnError as number[], "rules in use in error memory");
  assert.deepEqual(w.rec.dropInUse([1, 2, 3, 8], 1), g.dropInUse as number[], "a result of the same tree leaves the list");
});

// Y9, from the reference: in a long session the history's rarer words filled the 30 term slots and the
// question's own words were dropped, so the tiny LoCoMo came back with only `already above`. The sort
// that decides it is one comparator; the case is what keeps it the right way round.
test("the request's own words take the term slots, not the rarer words of the history", () => {
  const words = ("alder birch cedar dahlia elder fennel gorse hazel iris juniper kelp larch maple nettle oak poppy quince rowan sorrel tansy umber " +
    "vetch willow yarrow zinnia aster borage clover daisy ember fern ginger").split(" ");
  const w = bareMemory();
  w.l.project = "p:aaaa";          // the reference's own default: a context nobody declared, so no [global] mark
  w.l.now = 100 * DAY;
  w.gate.direct = true;
  for (const f of [...words.map((x) => `noted(topic=${x})`), "played(who=Rui, game=bocce, where=Lagoa)",
    'bought(who=Rui, what="bocce set", where=Lagoa)']) {
    w.l.saved = 0;
    w.mem.remember([f], [], "project");
  }
  const history = [0, 1, 2, 3, 4, 5, 6, 7]
    .map((k) => `what about the ${words[k * 4]} and the ${words[k * 4 + 1]} and the ${words[k * 4 + 2]} and the ${words[k * 4 + 3]}?`)
    .join(" ");
  const q = "what game did Rui play at Lagoa?";
  const [block] = w.rec.evoke(`${q} ${history}`, [], C.facts, C.rules, q, false);
  assert.deepEqual(block.split("\n").slice(1, 3),
    ["#33 played(who=Rui, game=bocce, where=Lagoa)", '#34 bought(who=Rui, what="bocce set", where=Lagoa)'],
    "the two frames the question names come first, not five of the 32 the history talked about");
});

// A9 (1.1.1), from the calibration: on a question whose answer was never saved, the local model at temperature 0
// called framepi_recall with the same query, byte for byte, 5 095 times in six hours. A bare "nothing." left the
// 1.1.1 (A18): the run has a budget of searches; the call after it does not search, it closes.
test("the search budget closes with what the searches found, most often first", () => {
  const w = bareMemory();
  w.l.project = "p:aaaa";
  w.l.now = 100 * DAY;
  w.gate.direct = true;
  w.l.saved = 0;
  w.mem.remember(["lives_in(who=Ana, city=Lisbon)"], [], "project");
  const r = (q: string, when = ""): string => w.rec.recall(q, when);
  // the strings are written here the way the model reads them, not imported from the constant: the
  // test that compared a constant with itself let `request.: answer` reach a model for three releases
  for (let k = 0; k < C.recallBudget; k++)
    assert.ok(!r("Ana").startsWith("no more searches"), `call ${k + 1} of ${C.recallBudget} still searches`);
  const closing = r("Ana");
  assert.ok(closing.startsWith("no more searches in this request. What your searches found, most often first:"),
    `call ${C.recallBudget + 1} closes: ${closing.slice(0, 70)}`);
  assert.ok(closing.endsWith("You have searched enough: answer from this and the block, or say you don't know."),
    `and its last line frees the answer: ${closing.slice(-90)}`);
  assert.match(closing, /Ana/, "and it hands over what the searches found, rendered as a search does");
  assert.equal(r("Ana"), "no more searches in this request: answer from what you have, or say you don't know.",
    "after the closing, every call answers with one short line");
  assert.equal(r("Ana", "2025"), "no more searches in this request: answer from what you have, or say you don't know.",
    "another period is not a fresh budget");
});

test("a closing shows its notes and a line of text shows none: the reply carries what it put on the screen", () => {
  const w = bareMemory();
  w.l.project = "p:aaaa";
  w.l.now = 100 * DAY;
  w.gate.direct = true;
  w.l.saved = 0;
  w.mem.remember(["lives_in(who=Ana, city=Lisbon)"], [], "project");
  while (w.l.recalls < C.recallBudget) w.rec.recall("Ana");
  const closing = w.rec.recall("Ana");
  const shown = [...w.l.printed];
  assert.ok(shown.length > 0, "the closing puts notes on the screen");
  assert.ok(closing.includes(`#${shown[0] as number}`), `and the text it says names them: ${closing.slice(0, 80)}`);
  assert.equal(w.rec.recall("Ana"), "no more searches in this request: answer from what you have, or say you don't know.");
  // the reply is one line and names nothing, so it must not carry the ids of the search before it:
  // they were published as details.hashes, which is where "this is on the screen" is read from
  assert.deepEqual(w.l.printed, [], "a reply that is only text printed nothing");
});

test("the closing ranks by how often a note came back, the newest of the ties first", () => {
  const w = bareMemory();
  w.l.project = "p:aaaa";
  w.l.now = 100 * DAY;
  w.gate.direct = true;
  w.l.saved = 0;
  w.mem.remember(["lives_in(who=Cira, city=Lisbon)", "works_at(who=Beto, where=Acme)", "likes(who=Ana, what=chess)"], [], "project");
  const r = (q: string): string => w.rec.recall(q);
  r("Cira"); const idC = w.l.printed[0] as number;             // once, early
  r("Beto"); const idB = w.l.printed[0] as number;             // once, later — the tie goes to this one
  r("Ana"); r("Ana"); const idA = w.l.printed[0] as number;    // twice — the most often first
  while (w.l.recalls < C.recallBudget) r("nothing here");
  const closing = r("Ana");
  const at = (i: number): number => closing.indexOf(`#${i}`);
  assert.ok(at(idA) >= 0 && at(idB) >= 0 && at(idC) >= 0, `all three are in the closing:\n${closing}`);
  assert.ok(at(idA) < at(idB), "the note that came back twice comes before one that came back once");
  assert.ok(at(idB) < at(idC), "of the ties, the one that came back most recently comes first");
});

test("the closing says so when the searches found nothing", () => {
  const w = bareMemory();
  w.l.project = "p:aaaa";
  w.l.now = 100 * DAY;
  w.gate.direct = true;
  w.l.saved = 0;
  w.mem.remember(["lives_in(who=Ana, city=Lisbon)"], [], "project");
  for (let k = 0; k < C.recallBudget; k++) assert.equal(w.rec.recall("chess open 2027 venue"), "nothing.");
  assert.equal(w.rec.recall("chess open 2027 venue"),
    "no more searches in this request. Your searches found nothing: answer from the block, or say you don't know.",
    "the abstention question gets the answer it is asking for, not an eleventh search");
  assert.equal(w.rec.recall("Ana"), "no more searches in this request: answer from what you have, or say you don't know.",
    "and the door stays shut until an act of work");
});

test("a save does not spend the budget, and a new request refills it", () => {
  const w = bareMemory();
  w.l.project = "p:aaaa";
  w.l.now = 100 * DAY;
  w.gate.direct = true;
  for (let k = 0; k < C.recallBudget + 3; k++) {
    w.l.saved = 0;
    w.mem.remember([`note(rel=r${k}, says=x)`], [], "project");
  }
  assert.equal(w.l.recalls, 0, "the recall budget counts calls of framepi_recall, not saves");
  assert.ok(!w.rec.recall("x").startsWith("no more searches"), "after twelve saves the search still searches");
  while (w.l.recalls < C.recallBudget) w.rec.recall("x");
  assert.ok(w.rec.recall("x").startsWith("no more searches"), "the budget spends as usual after them");
  w.l.recalls = 0; w.l.found = new Map(); w.l.closed = false;   // what an act of work does; the Pi layer owns it
  assert.ok(!w.rec.recall("x").startsWith("no more searches"), "an act of work starts with a full budget");
});

test("the same empty search answers the same twice: the A9 is gone, the closing took its place", () => {
  const w = bareMemory();
  w.l.project = "p:aaaa";
  w.l.now = 100 * DAY;
  w.gate.direct = true;
  w.l.saved = 0;
  w.mem.remember(["lives_in(who=Ana, city=Lisbon)"], [], "project");
  const r = (q: string, when = ""): string => w.rec.recall(q, when);
  assert.equal(r("chess open 2027 venue"), "nothing.");
  assert.equal(r("chess open 2027 venue"), "nothing.", "no word about the repeat: the budget answers for it");
  assert.equal(r("venue 2027 CHESS open"), "nothing.", "the same words in another order search as themselves");
  assert.ok(r("Ana").includes("Lisbon"), "a search that finds something answers as always");
});
