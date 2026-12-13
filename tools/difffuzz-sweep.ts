// Sweep the differential fuzz over more seeds than the suite commits:
//   python3 tools/oracle.py difffuzz 1 121 /tmp/df
//   node --experimental-strip-types tools/difffuzz-sweep.ts /tmp/df
// A divergence here becomes a committed seed in test/fixtures, not a test that goes quiet.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DAY, Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";
import { C } from "../src/core/config.ts";
import { requestFocus, type TrailEntry } from "../src/core/trail.ts";

const CURRENT = "SELECT id, since, hash, rel, scope, parent, kind, outcome, starts, ends, trigger FROM current ORDER BY id";
type Call = any;
const rowsOf = (l: Ledger, sql: string) => JSON.stringify((l.db.prepare(sql).all() as any[]).map((r) => Object.values(r)));

function replay(f: any): string[] {
  const bad: string[] = [];
  const l = new Ledger(":memory:");
  for (const [n, lab, sees, w] of [["p:test","teste",["g"],["p:test"]],["p:other","outro",["g"],["p:other"]],["g","",["g"],["g","p:test"]],["p:viewer","maria",["g","p:test"],["p:viewer"]],["p:sealed","selado",[],["p:sealed"]]] as [string,string,string[],string[]][]) l.setContext(n, lab, sees, w);
  const index = new Index(l), view = new View(l, index), gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (a: string, b: string[]) => rec.moment(a, b);
  const fresh = (user: string, today: string) => {
    l.printed = []; l.came = []; l.session = "S1"; l.now = 112 * DAY; l.saved = 0; l.shown = [];
    l.commands = []; l.healed = new Set(); l.recalls = 0; l.found = new Map(); l.closed = false; l.learned = false; l.today = today;
    gate.direct = true; gate.tainted = false; gate.user = user;
  };
  f.script.forEach((c: Call, i: number) => {
    l.project = c.project; l.session = c.session; l.now = c.day * DAY; l.saved = c.saved ?? 0;
    l.shown = [...c.shown]; l.commands = [...c.commands]; l.healed = new Set(); l.recalls = 0; l.found = new Map(); l.closed = false; l.learned = false;
    gate.direct = c.direct; gate.tainted = c.tainted; gate.user = c.user;
    const got = mem.remember(c.frames, c.retire, c.scope);
    if (got !== c.reply) { bad.push(`call ${i} project=${c.project} scope=${JSON.stringify(c.scope)} frames=${JSON.stringify(c.frames)}\n    ref ${JSON.stringify(c.reply)}\n    got ${JSON.stringify(got)}`); return; }
  });
  const last = f.script[f.script.length - 1];
  if (last) { l.project = last.project; l.session = last.session; l.now = last.day * DAY;
    l.shown = [...last.shown]; l.commands = [...last.commands]; l.healed = new Set(); l.recalls = 0; l.found = new Map(); l.closed = false; l.learned = false; l.today = "";
    gate.direct = last.direct; gate.tainted = last.tainted; gate.user = last.user; }
  for (const mo of f.move) {
    if (mo.copy !== null && mo.copy_of !== null) {
      const c = mem.remember([mo.copy_of], [], mo.scope);
      if (c !== mo.copy) bad.push(`copy before move #${mo.id} -> ${mo.scope}\n    ref ${JSON.stringify(mo.copy)}\n    got ${JSON.stringify(c)}`);
    }
    const got = l.move(mo.id, mo.scope);
    if (got !== mo.text) bad.push(`move #${mo.id} -> ${mo.scope}\n    ref ${JSON.stringify(mo.text)}\n    got ${JSON.stringify(got)}`);
    if (JSON.stringify(l.subtree(mo.id)) !== JSON.stringify(mo.after)) bad.push(`branch after move #${mo.id}: ${JSON.stringify(l.subtree(mo.id))} vs ${JSON.stringify(mo.after)}`);
    for (const k of Object.keys(mo.scopes)) {
      const id = Number(k);
      const mine = l.currentScope(id);
      if (mine !== mo.scopes[k]) bad.push(`#${id} scope after move: ${mine} vs ${mo.scopes[k]}`);
    }
  }
  for (const r of f.recall) {
    l.project = r.project; fresh(r.q, "");
    const got = rec.recall(r.q, "", r.as_of, "");
    if (got !== r.text) bad.push(`recall ${JSON.stringify(r.q)} project=${r.project} as_of=${r.as_of}\n    ref ${JSON.stringify(r.text)}\n    got ${JSON.stringify(got)}`);
  }
  for (const r of f.byctx) {
    l.project = "g"; fresh(r.q, "");
    const got = rec.recall(r.q, "", "", r.as_ctx);
    if (got !== r.text) bad.push(`byctx ${JSON.stringify(r.q)} as=${r.as_ctx}\n    ref ${JSON.stringify(r.text)}\n    got ${JSON.stringify(got)}`);
    if (JSON.stringify(l.printed) !== JSON.stringify(r.printed)) bad.push(`byctx ${JSON.stringify(r.q)} as=${r.as_ctx} printed ${JSON.stringify(l.printed)} vs ${JSON.stringify(r.printed)}`);
  }
  for (const r of f.bywhen) {
    l.project = "g"; fresh("", "");
    const got = rec.recall("", r.when, "", "");
    if (got !== r.text) bad.push(`bywhen ${r.when}\n    ref ${JSON.stringify(r.text)}\n    got ${JSON.stringify(got)}`);
  }
  for (const mo of f.moment) {
    l.project = "g"; fresh("", "2026-08-10");
    const got = rec.moment(mo.text, mo.written);
    if (got !== mo.block) bad.push(`moment ${JSON.stringify(mo.text)}\n    ref ${JSON.stringify(mo.block)}\n    got ${JSON.stringify(got)}`);
    if (JSON.stringify(l.came) !== JSON.stringify(mo.came)) bad.push(`moment ${JSON.stringify(mo.text)} came ${JSON.stringify(l.came)} vs ${JSON.stringify(mo.came)}`);
  }
  l.project = "g";
  const hist: TrailEntry[] = (f.history as string[]).map((t: string, i: number) => ({ id: `h${i}`, type: "user", text: t }));
  for (const e of f.evoke) {
    fresh(e.request, "2026-08-10");
    const [block, hashes, inUse] = rec.evoke(requestFocus(e.request, hist, null), [], C.facts, C.rules, e.request, false);
    if (block !== e.block) bad.push(`evoke ${JSON.stringify(e.request)} block\n    ref ${JSON.stringify(e.block)}\n    got ${JSON.stringify(block)}`);
    if (JSON.stringify(hashes) !== JSON.stringify(e.hashes)) bad.push(`evoke ${JSON.stringify(e.request)} hashes\n    ref ${JSON.stringify(e.hashes)}\n    got ${JSON.stringify(hashes)}`);
    if (JSON.stringify(inUse) !== JSON.stringify(e.in_use)) bad.push(`evoke ${JSON.stringify(e.request)} in_use\n    ref ${JSON.stringify(e.in_use)}\n    got ${JSON.stringify(inUse)}`);
  }
  for (const p of f.pointer) {
    fresh(p.request, "2026-08-10"); l.shown = [...p.in_context];
    const [block, hashes, inUse] = rec.evoke(requestFocus(p.request, hist, null), p.in_context, C.facts, C.rules, p.request, true);
    if (block !== p.block) bad.push(`pointer ${JSON.stringify(p.request)} block\n    ref ${JSON.stringify(p.block)}\n    got ${JSON.stringify(block)}`);
    if (JSON.stringify(hashes) !== JSON.stringify(p.hashes)) bad.push(`pointer ${JSON.stringify(p.request)} hashes ${JSON.stringify(hashes)} vs ${JSON.stringify(p.hashes)}`);
    if (JSON.stringify(inUse) !== JSON.stringify(p.in_use)) bad.push(`pointer ${JSON.stringify(p.request)} in_use ${JSON.stringify(inUse)} vs ${JSON.stringify(p.in_use)}`);
  }
  const log = rowsOf(l, "SELECT pos, op, id, text, scope, external, session FROM log ORDER BY pos");
  if (log !== JSON.stringify(f.log)) bad.push("the log differs");
  if (rowsOf(l, CURRENT) !== JSON.stringify(f.current)) bad.push("current differs");
  if (rowsOf(l, "SELECT src, dst FROM cites ORDER BY src, dst") !== JSON.stringify(f.cites)) bad.push("cites differs");
  if (JSON.stringify(l.check()) !== JSON.stringify(f.check)) bad.push(`check differs: ${JSON.stringify(l.check())} vs ${JSON.stringify(f.check)}`);
  for (const k of Object.keys(f.hashes)) {
    const id = Number(k);
    if (l.currentHash(id) !== f.hashes[k]) bad.push(`#${id} hash ${l.currentHash(id)} vs ${f.hashes[k]}`);
    if (l.n(id) !== f.n[k]) bad.push(`#${id} N ${l.n(id)} vs ${f.n[k]}`);
    if (l.trusted(id) !== f.trusted[k]) bad.push(`#${id} trusted ${l.trusted(id)} vs ${f.trusted[k]}`);
  }
  return bad;
}

const DIR = process.argv[2] ?? "/tmp/df";
const files = readdirSync(DIR).filter((x) => x.endsWith(".json")).sort((a, b) => Number(a.split(".")[0]) - Number(b.split(".")[0]));
let bad = 0;
for (const fn of files) {
  const f = JSON.parse(readFileSync(join(DIR, fn), "utf8"));
  const out = replay(f);
  if (out.length) { bad++; console.log(`\n=== seed ${fn.split(".")[0]} (${out.length}) ===`); console.log(out.slice(0, 3).join("\n")); }
}
console.log(`\n${files.length} seeds swept, ${bad} with divergence`);
