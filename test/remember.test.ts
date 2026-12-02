// The write path against the reference: 43 calls, every message the reply can say (§6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";
import type { Row } from "../src/core/ledger.ts";
import { CONTEXTS, golden, runCall, type Call, type World } from "./support.ts";

const g = golden("remember-golden.json.gz");
type Want = { text: string; printed: number[]; wrote: string[]; saved: number };

/** a clean ledger: these tests replay the script themselves, they do not start from the built one */
function fresh(): World {
  const l = new Ledger(":memory:");
  for (const [name, label, sees, writes] of CONTEXTS) l.setContext(name, label, sees, writes);
  const index = new Index(l);
  const view = new View(l, index);
  const gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
  return { l, gate, index, view, mem, rec, script: [] };
}

test("the same 43 calls say the same thing, in the same order", () => {
  const w = fresh();
  const seen: string[] = [];
  (g.script as Call[]).forEach((c, k) => {
    const want = (g.calls as Want[])[k] as Want;
    const text = runCall(w, c);
    assert.equal(text, want.text, `call ${k}: frames=${JSON.stringify(c.frames)} retire=${JSON.stringify(c.retire)} scope=${JSON.stringify(c.scope)}`);
    assert.deepEqual(w.l.printed, want.printed, `call ${k}: printed`);
    assert.deepEqual(w.mem.wrote, want.wrote, `call ${k}: wrote`);
    assert.equal(w.l.saved, want.saved, `call ${k}: saved this run`);
    seen.push(...want.text.split("\n"));
  });
  // the reply teaches: these are the lines that change what the model does next
  for (const kind of ["hint: similar", "pattern:", "review:", "has a trigger and did not come back", "now known to",
    "does not score", "write the command as it ran", "edit refused", "already existed", "not saved", "risk pattern",
    "keeps a sentence", "fewer than 2 words", "back", "context this one does not write"]) {
    assert.ok(seen.some((x) => x.startsWith(kind) || x.includes(kind)), `the sweep says "${kind}" at least once`);
  }
});

test("the log, the tables and check() end up the same", () => {
  const w = fresh();
  for (const c of g.script as Call[]) runCall(w, c);
  const rows = (sql: string): unknown[][] => (w.l.db.prepare(sql).all() as Row[]).map((r) => Object.values(r));
  assert.deepEqual(rows("SELECT pos, op, id, text, scope, external, session FROM log ORDER BY pos"), g.log, "every row of the log, in order");
  assert.deepEqual(rows("SELECT * FROM current ORDER BY id"), g.current, "what holds now");
  assert.deepEqual(rows("SELECT src, dst FROM cites ORDER BY src, dst"), g.cites, "who cites whom");
  assert.deepEqual(w.l.check(), g.check, "and the derived tables are the log's own");
  for (const [id, want] of Object.entries(g.n as Record<string, number>)) assert.equal(w.l.n(Number(id)), want, `N(#${id})`);
  const tr = Object.entries(g.trusted as Record<string, boolean>);
  for (const [id, want] of tr) assert.equal(w.l.trusted(Number(id)), want, `trusted #${id}`);
  assert.ok(tr.length > 10 && Object.keys(g.n as object).length > 10, "the sweep built a memory worth checking");
});
