// The other half of fuzz: not "did a guarantee break" but "did the port answer the same".
//
// fuzz.test.ts throws random calls at the port and checks the hard invariants after each
// one (TP29). Invariants can hold while the product is wrong: a reply, a hint, an ordering
// or a row can drift and nothing there notices. These fixtures run a random script through
// the reference and replay it here, comparing every reply, every recall block and every
// row. The seeds are fixed, so the script the reference ran is fixed too; it lives with the
// Python in the `reference-1.04` tag.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY, Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";
import { C } from "../src/core/config.ts";
import { requestFocus, type TrailEntry } from "../src/core/trail.ts";
import { golden } from "./support.ts";

const SEEDS = [7, 104, 1001, 20260, 31337, 424242, 555, 60606];

type Call = {
  project: string; session: string; day: number; frames: string[]; retire: string[];
  scope: string | string[]; direct: boolean; tainted: boolean; user: string;
  shown: string[]; commands: string[]; saved: number | null; reply: string;
};

type Fixture = {
  seed: number; script: Call[];
  history: string[];   // §7.2: the trail the recorded focus was built from — the replay reads it, it does not invent one
  recall: { q: string; project: string; as_of: string; text: string; printed: number[] }[];
  evoke: { request: string; block: string; hashes: string[]; in_use: number[]; came: number[] }[];
  move: { id: number; scope: string; copy: string | null; copy_of: string | null; text: string;
          before: number[]; after: number[]; scopes: Record<string, string | null> }[];
  byctx: { q: string; as_ctx: string; text: string; printed: number[] }[];
  bywhen: { when: string; text: string }[];
  moment: { text: string; written: string[]; block: string; came: number[] }[];
  pointer: { request: string; in_context: string[]; block: string; hashes: string[]; in_use: number[] }[];
  log: (string | number | null)[][]; current: (string | number | null)[][]; cites: number[][];
  check: string[]; hashes: Record<string, string>; n: Record<string, number>; trusted: Record<string, boolean>;
};

const CURRENT = "SELECT id, since, hash, rel, scope, parent, kind, outcome, starts, ends, trigger FROM current ORDER BY id";

function world(f: Fixture): Ledger {
  const l = new Ledger(":memory:");
  l.setContext("p:test", "teste", ["g"], ["p:test"]);
  l.setContext("p:other", "outro", ["g"], ["p:other"]);
  l.setContext("g", "", ["g"], ["g", "p:test"]);
  l.setContext("p:viewer", "maria", ["g", "p:test"], ["p:viewer"]);
  l.setContext("p:sealed", "selado", [], ["p:sealed"]);
  return l;
}

for (const seed of SEEDS) {
  test(`seed ${seed}: the port answers the random script exactly as the reference did`, () => {
    const f = golden(`difffuzz-${seed}.json.gz`) as Fixture;
    const l = world(f);
    const index = new Index(l), view = new View(l, index), gate = new Gate(l);
    const mem = new Memory(l, gate, index);
    const rec = new Recall(l, index, gate, view);
    mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);

    f.script.forEach((c, i) => {
      l.project = c.project;
      l.session = c.session;
      l.now = c.day * DAY;
      l.saved = c.saved ?? 0;
      l.shown = [...c.shown];
      l.commands = [...c.commands];
      l.healed = new Set(); l.recalls = 0; l.found = new Map(); l.closed = false;
      l.learned = false;
      gate.direct = c.direct;
      gate.tainted = c.tainted;
      gate.user = c.user;
      const where = `seed ${seed} call ${i} (${c.project} in ${JSON.stringify(c.scope)}): ${JSON.stringify(c.frames)}`;
      assert.equal(mem.remember(c.frames, c.retire, c.scope), c.reply, `reply differs — ${where}`);
    });

    // Move is the harness's operation, not one of the AI's tools: a frame and its branch
    // change context together, a clash cancels the whole move, a retired frame is refused.
    // It runs HERE, right after the writes and before any search, because the reference does
    // it with the run the last write left behind: the move appends a log row at that run's
    // date, and an occasion is (session, day) — move a day later and the frame's ×N, and so
    // its trust, comes out different. `saved` is deliberately NOT reset to the call's input:
    // the reference's run carries the saves that call did, and the limit per run (24) is
    // read from that count — resetting it would answer "not saved: … is a context this one
    // does not write" where the reference answers "limit per run (24)".
    const last = f.script[f.script.length - 1];
    if (last) {
      l.project = last.project; l.session = last.session; l.now = last.day * DAY;
      l.shown = [...last.shown]; l.commands = [...last.commands]; l.healed = new Set(); l.recalls = 0; l.found = new Map(); l.closed = false; l.learned = false;
      l.today = ""; gate.direct = last.direct; gate.tainted = last.tainted; gate.user = last.user;
    }
    // move is the harness's operation, not one of the AI's tools: a frame and its branch
    // change context together, a clash cancels the whole move, a retired frame is refused.
    for (const mo of f.move) {
      if (mo.copy !== null && mo.copy_of !== null) {
        l.shown = [];
        assert.equal(mem.remember([mo.copy_of], [], mo.scope), mo.copy, `seed ${seed}: the copy that sets the clash (#${mo.id} -> ${mo.scope})`);
      }
      assert.equal(l.move(mo.id, mo.scope), mo.text, `seed ${seed}: move #${mo.id} -> ${mo.scope}`);
      // the branch travels with it: the same ids, in the same order, on the other side
      assert.deepEqual(l.subtree(mo.id), mo.after, `seed ${seed}: the branch after moving #${mo.id}`);
      if (mo.text.startsWith("#")) assert.ok(mo.after.length >= 1, `seed ${seed}: a moved frame has at least itself`);
      for (const k of Object.keys(mo.scopes)) {
        const id = Number(k);
        assert.equal(l.currentScope(id), mo.scopes[k], `seed ${seed}: where #${id} lives after move -> ${mo.scope}`);
      }
    }

    // A search starts a run of its own: the reference builds a fresh Run for each query,
    // which resets taint, direct, shown and saved. Leaving the last write's run in place
    // would ask the port to answer a search while the taint of a save still hangs over it.
    const freshRun = (user: string, today: string): void => {
      l.printed = [];   // the reference clears what the last call showed before each search:
      l.came = [];      // "already above" and the hashes returned are about THIS run, not the last one
      l.session = "S1";
      l.now = 112 * DAY;
      l.saved = 0;
      l.shown = [];
      l.commands = [];
      l.healed = new Set(); l.recalls = 0; l.found = new Map(); l.closed = false;
      l.learned = false;
      l.today = today;
      gate.direct = true;
      gate.tainted = false;
      gate.user = user;
    };

    for (const r of f.recall) {
      l.project = r.project;
      freshRun(r.q, "");
      assert.equal(rec.recall(r.q, "", r.as_of, ""), r.text, `seed ${seed}: recall(${JSON.stringify(r.q)}, ${r.project}, as_of=${r.as_of})`);
    }

    for (const r of f.byctx) {
      l.project = "g";
      freshRun(r.q, "");
      assert.equal(rec.recall(r.q, "", "", r.as_ctx), r.text, `seed ${seed}: recall(${JSON.stringify(r.q)}, as=${r.as_ctx})`);
      assert.deepEqual(l.printed, r.printed, `seed ${seed}: recall(${JSON.stringify(r.q)}, as=${r.as_ctx}) printed`);
    }

    for (const r of f.bywhen) {
      l.project = "g";
      freshRun("", "");
      assert.equal(rec.recall("", r.when, "", ""), r.text, `seed ${seed}: recall(when=${r.when})`);
    }

    for (const mo of f.moment) {
      l.project = "g";
      freshRun("", "2026-08-10");
      assert.equal(rec.moment(mo.text, mo.written), mo.block, `seed ${seed}: moment(${JSON.stringify(mo.text)})`);
      assert.deepEqual(l.came, mo.came, `seed ${seed}: moment(${JSON.stringify(mo.text)}) came`);
    }

    l.project = "g";
    l.now = 112 * DAY;
    // the history the reference had when it recorded the answer: §7.2's focus is the request plus
    // the last messages of the trail, and without them the 30 term slots never fill, so the order
    // that puts the request's words first would be replayed blind.
    const hist: TrailEntry[] = (f.history as string[]).map((t: string, i: number) => ({ id: `h${i}`, type: "user", text: t }));
    for (const e of f.evoke) {
      freshRun(e.request, "2026-08-10");
      const [block, hashes, inUse] = rec.evoke(requestFocus(e.request, hist, null), [], C.facts, C.rules, e.request, false);
      assert.equal(block, e.block, `seed ${seed}: evoke block for ${JSON.stringify(e.request)}`);
      assert.deepEqual(hashes, e.hashes, `seed ${seed}: evoke hashes`);
      assert.deepEqual(inUse, e.in_use, `seed ${seed}: rules in use`);
    }

    // error memory's form: pointer=true, with the hashes of what is already in front of
    // the model passed as in_context — the same call the tool_result handler makes.
    for (const p of f.pointer) {
      freshRun(p.request, "2026-08-10");
      l.shown = [...p.in_context];
      const [block, hashes, inUse] = rec.evoke(requestFocus(p.request, hist, null), p.in_context, C.facts, C.rules, p.request, true);
      assert.equal(block, p.block, `seed ${seed}: pointer block for ${JSON.stringify(p.request)}`);
      assert.deepEqual(hashes, p.hashes, `seed ${seed}: pointer hashes`);
      assert.deepEqual(inUse, p.in_use, `seed ${seed}: pointer rules in use`);
    }

    const rows = (sql: string): (string | number | null)[][] =>
      (l.db.prepare(sql).all() as Record<string, string | number | null>[]).map((r) => Object.values(r));
    const byPos = (x: (string | number | null)[][]) => JSON.stringify(x);
    assert.equal(byPos(rows("SELECT pos, op, id, text, scope, external, session FROM log ORDER BY pos")), byPos(f.log), `seed ${seed}: the log`);
    assert.equal(byPos(rows(CURRENT)), byPos(f.current), `seed ${seed}: current`);
    assert.equal(byPos(rows("SELECT src, dst FROM cites ORDER BY src, dst")), byPos(f.cites), `seed ${seed}: cites`);
    assert.deepEqual(l.check(), f.check, `seed ${seed}: check() — the derived tables are the log's own`);

    const ids = Object.keys(f.hashes).map(Number);
    for (const id of ids) {
      assert.equal(l.currentHash(id), f.hashes[String(id)], `seed ${seed}: hash of #${id}`);
      assert.equal(l.n(id), f.n[String(id)], `seed ${seed}: N of #${id}`);
      assert.equal(l.trusted(id), f.trusted[String(id)], `seed ${seed}: trusted of #${id}`);
    }
    // hashes/n/trusted come from the reference's `exists`, which is scope-filtered: a frame
    // in p:viewer is not "there" for a run in g. So this set is the visible one, not every
    // row — `current` above already pins the rows themselves.
    assert.ok(ids.every((id) => l.exists(id)), `seed ${seed}: the reference named a frame this run cannot see`);
  });
}
