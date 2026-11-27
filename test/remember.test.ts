// The write path against the reference: 43 calls, every message the reply can say (§6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { Memory } from "../src/core/memory.ts";
import type { Row } from "../src/core/ledger.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const g = JSON.parse(gunzipSync(readFileSync(join(here, "remember-golden.json.gz"))).toString());

type Call = {
  project: string; session: string; day: number; frames: string[]; retire: string[]; scope: string | string[];
  direct: boolean; tainted: boolean; user: string; shown: string[]; commands: string[]; saved: number | null;
};

const rows = (l: Ledger, sql: string): unknown[][] => (l.db.prepare(sql).all() as Row[]).map((r) => Object.values(r));

test("the same 43 calls say the same thing, in the same order", () => {
  const l = new Ledger(":memory:");
  l.setContext("p:test", "teste", ["g"], ["p:test"]);
  l.setContext("p:other", "outro", ["g"], ["p:other"]);
  l.setContext("g", "", ["g"], ["g", "p:test"]);
  l.setContext("p:viewer", "maria", ["g", "p:test"], ["p:viewer"]);
  const gate = new Gate(l);
  const mem = new Memory(l, gate, new Index(l));
  const seen: string[] = [];
  (g.script as Call[]).forEach((c, k) => {
    l.project = c.project;
    l.session = c.session;
    l.now = c.day * DAY;
    l.saved = c.saved ?? 0;
    l.healed = new Set();
    l.learned = false;
    l.shown = [...c.shown];
    l.commands = [...c.commands];
    gate.direct = c.direct;
    gate.tainted = c.tainted;
    gate.user = c.user;
    const want = (g.calls as { text: string; printed: number[]; wrote: string[]; saved: number }[])[k] as { text: string; printed: number[]; wrote: string[]; saved: number };
    const text = mem.remember(c.frames, c.retire, c.scope);
    assert.equal(text, want.text, `call ${k}: frames=${JSON.stringify(c.frames)} retire=${JSON.stringify(c.retire)} scope=${JSON.stringify(c.scope)}`);
    assert.deepEqual(l.printed, want.printed, `call ${k}: printed`);
    assert.deepEqual(mem.wrote, want.wrote, `call ${k}: wrote`);
    assert.equal(l.saved, want.saved, `call ${k}: saved this run`);
    seen.push(...want.text.split("\n"));
  });
  // the reply teaches: these are the lines that change what the model does next
  for (const kind of ["hint: similar", "pattern:", "review:", "has a trigger and did not come back", "now known to", "scores #", "does not score", "write the command as it ran", "went with it", "edit refused", "already existed", "not saved", "risk pattern", "keeps a sentence", "fewer than 2 words", "back"]) {
    assert.ok(seen.some((l2) => l2.startsWith(kind) || l2.includes(kind)), `the sweep says "${kind}" at least once`);
  }
});

test("the log, the tables and check() end up the same", () => {
  const l = new Ledger(":memory:");
  l.setContext("p:test", "teste", ["g"], ["p:test"]);
  l.setContext("p:other", "outro", ["g"], ["p:other"]);
  l.setContext("g", "", ["g"], ["g", "p:test"]);
  l.setContext("p:viewer", "maria", ["g", "p:test"], ["p:viewer"]);
  const gate = new Gate(l);
  const mem = new Memory(l, gate, new Index(l));
  for (const c of g.script as Call[]) {
    l.project = c.project; l.session = c.session; l.now = c.day * DAY; l.saved = c.saved ?? 0;
    l.healed = new Set(); l.learned = false; l.shown = [...c.shown]; l.commands = [...c.commands];
    gate.direct = c.direct; gate.tainted = c.tainted; gate.user = c.user;
    mem.remember(c.frames, c.retire, c.scope);
  }
  assert.deepEqual(rows(l, "SELECT pos, op, id, text, scope, external, session FROM log ORDER BY pos"), g.log, "every row of the log, in order");
  assert.deepEqual(rows(l, "SELECT * FROM current ORDER BY id"), g.current, "what holds now");
  assert.deepEqual(rows(l, "SELECT src, dst FROM cites ORDER BY src, dst"), g.cites, "who cites whom");
  assert.deepEqual(l.check(), g.check, "and the derived tables are the log's own");
  const n = new Map((g.n as Record<string, number>).entries ? Object.entries(g.n as Record<string, number>) : []);
  for (const [id, want] of n) assert.equal(l.n(Number(id)), want, `N(#${id})`);
  const tr = Object.entries(g.trusted as Record<string, boolean>);
  for (const [id, want] of tr) assert.equal(l.trusted(Number(id)), want, `trusted #${id}`);
  assert.equal(tr.length > 10, true, "the sweep built a memory worth checking");
});
