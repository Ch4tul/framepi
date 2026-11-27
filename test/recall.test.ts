// The read path against the reference: the answer of framepi_recall, the block that comes unasked, §6.5.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY } from "../src/core/ledger.ts";
import { builtMemory, golden } from "./support.ts";

const g = golden("recall-golden.json.gz");

const args = (o: Record<string, unknown>): Record<string, unknown> => o;

test("recall answers the same way: ids, words, an example, a period, a moment, another context", () => {
  const w = builtMemory();
  for (const c of g.recall as { args: Record<string, string>; text: string; printed: number[] }[]) {
    w.l.project = (c.args.project as string) ?? "g";
    w.l.session = "S1";
    w.l.now = 110 * DAY;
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
