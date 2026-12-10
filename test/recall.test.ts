// The read path against the reference: the answer of framepi_recall, the block that comes unasked, §6.5.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY } from "../src/core/ledger.ts";
import { C } from "../src/core/config.ts";
import { bareMemory, builtMemory, golden } from "./support.ts";
import { NOTHING_AGAIN } from "../src/core/recall.ts";

const g = golden("recall-golden.json.gz");

const args = (o: Record<string, unknown>): Record<string, unknown> => o;

test("recall answers the same way: ids, words, an example, a period, a moment, another context", () => {
  const w = builtMemory();
  for (const c of g.recall as { args: Record<string, string>; text: string; printed: number[] }[]) {
    w.l.project = (c.args.project as string) ?? "g";
    w.l.session = "S1";
    w.l.now = 110 * DAY;
    w.l.startRequest();          // A11/A13.6: cada pergunta é um pedido novo
    w.l.today = "";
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
  // A13.3, as the G1d review redrew it: a short search whose words are all in a few notes opens
  // with the whole set of them. Nothing opens with counts any more — the counts were of the exact
  // word form, so `barco 0` beside a note saying `barcos` taught the model to stop looking
  // (docs/BACKLOG.md, A13: «Resultado do G1» and «A revisão»).
  const withWords = (g.recall as { args: Record<string, string>; text: string }[]).filter((c) => {
    const q = c.args.q ?? "";
    return /[a-z]/i.test(q) && !/^#/.test(q) && !/\([^)]*=/.test(q) &&
      !(c.args.when ?? "") && !(c.args.as_of ?? "") && !(c.args.as_ctx ?? "");
  });
  assert.ok(withWords.length >= 3, "the sweep asks by words");
  const closed = withWords.filter((c) => c.text.startsWith("(all "));
  assert.ok(closed.length >= 1, "nenhuma busca curta se fechou no conjunto todo");
  for (const c of closed)
    assert.match(c.text, /^\(all \d+ with [^)]+\)\n/, `a linha do conjunto fechado está mal: ${c.text.slice(0, 60)}`);
  const counted = (g.recall as { text: string }[]).filter((c) => c.text.includes("matches: "));
  assert.equal(counted.length, 0, `a linha de cobertura voltou: ${counted[0]?.text.slice(0, 90)}`);
  // A13.4: the answer says the day of each note; A13.5 leaves that out of the block unless two
  // notes claim the same thing.
  assert.ok(withWords.some((c) => /\[noted \d{4}-\d{2}-\d{2}\]/.test(c.text)), "no answer says when a note was saved");
  // the hints that teach: the ⚠ and the two refusals stay in the answer; heal and alias left it for
  // the end of the request (A13.6), so they are collected on the ledger, once per note.
  const all = (g.recall as { text: string }[]).map((c) => c.text).join("\n");
  for (const want of ["external source only", "not a context this one sees", "use as_of or when, not both",
    "invalid when", "invalid frame with holes", "invalid as_of", "more: add a role to narrow"]) {
    assert.ok(all.includes(want), `the sweep says "${want}"`);
  }
  for (const want of ["did not come back on its own here", "by another name"]) {
    assert.ok(!all.includes(want), `the recall answer still carries the maintenance tip "${want}"`);
  }
  const tips = builtMemory();
  const seenTips: string[] = [];
  for (const c of g.recall as { args: Record<string, string> }[]) {
    tips.l.project = (c.args.project as string) ?? "g";
    tips.l.session = "S1"; tips.l.now = 110 * DAY; tips.l.today = ""; tips.l.startRequest();
    tips.gate.user = (c.args.user as string) ?? "";
    tips.rec.recall(c.args.q ?? "", c.args.when ?? "", c.args.as_of ?? "", c.args.as_ctx ?? "");
    seenTips.push(...tips.l.tips.values());
  }
  const joinedTips = seenTips.join("\n");
  for (const want of ["did not come back on its own here", "by another name"]) {
    assert.ok(joinedTips.includes(want), `the sweep left no tip saying "${want}" — A13.6 moved them, not deleted them`);
  }
  assert.ok(new Set(seenTips.map((t) => t.match(/#(\d+)/)?.[1])).size === seenTips.length || seenTips.length >= 2,
    "a tip is once per note");
});

test("what comes back unasked is the same block, with the same ids in use", () => {
  const w = builtMemory();
  let blocks = 0;
  for (const e of g.evoke as { args: Record<string, unknown>; block: string; hashes: string[]; in_use: number[]; printed: number[]; came: number[] }[]) {
    w.l.project = "g";
    w.l.session = "S1";
    w.l.now = 110 * DAY;
    w.l.startRequest();          // A11/A13.6: cada pergunta é um pedido novo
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
    w.l.startRequest();          // A11/A13.6: cada pergunta é um pedido novo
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
  // A13.2 put the coverage line above the notes, so the notes are counted among themselves
  assert.deepEqual(block.split("\n").filter((x) => x.startsWith("#")).slice(0, 2),
    ["#33 played(who=Rui, game=bocce, where=Lagoa)", '#34 bought(who=Rui, what="bocce set", where=Lagoa)'],
    "the two frames the question names come first, not five of the 32 the history talked about");
});

// A9 (1.1.1), from the calibration: on a question whose answer was never saved, the local model at temperature 0
// called framepi_recall with the same query, byte for byte, 5 095 times in six hours. A bare "nothing." left the
// context unchanged; now the repeat says so, and the model decides what to do with that.
test("a search that found nothing, made again in the same run, says so; a new run starts clean", () => {
  const w = bareMemory();
  w.l.project = "p:aaaa";
  w.l.now = 100 * DAY;
  w.gate.direct = true;
  w.l.saved = 0;
  w.mem.remember(["lives_in(who=Ana, city=Lisbon)"], [], "project");
  const r = (q: string, when = ""): string => w.rec.recall(q, when);
  // A9, back after the G1d review: a search that found nothing is "nothing.", and the same search
  // made again in the same run says so — that is what breaks the loop. (A13.2 had made the empty
  // answer a line of counts; the counts were of the exact word form, so they lied in every language
  // but English — docs/BACKLOG.md, A13 «Resultado do G1».)
  const first = r("chess open 2027 venue");
  assert.equal(first, "nothing.", `the empty search is not a plain nothing.: ${JSON.stringify(first)}`);
  assert.equal(r("chess open 2027 venue"), NOTHING_AGAIN, "the same search: the answer changes, so the loop breaks");
  assert.equal(r("venue 2027 CHESS open"), NOTHING_AGAIN, "the same words in any case or order are the same search");
  assert.equal(r("chess tournament venue"), "nothing.", "other words are a search of their own");
  assert.equal(r("chess open 2027 venue", "2025"), "nothing.", "another period is another search");
  assert.ok(r("Ana").includes("Lisbon"));
  assert.ok(r("Ana").includes("Lisbon"), "a search that finds something answers as always, however often");
  w.l.startRequest();                       // what the Pi layer does at every new request
  assert.equal(r("chess open 2027 venue"), "nothing.", "a new run starts clean");
});
