// A12 — a referência Python está congelada. Quando um comportamento muda DE PROPÓSITO (o A13:
// a linha de cobertura, o [noted …], as dicas que saem da resposta do recall), a fixture é
// regenerada pelo TS e a diferença é revista por quem a mudou. Isto não é um oráculo novo: é o
// registador da diferença, e só toca nos campos que a mudança de comportamento pode tocar —
// as respostas de leitura. O guião, as escritas, o log, o `current`, os `cites`, o `check()`,
// os hashes, o N e o trusted são os mesmos: a escrita não mudou.
//
//   node tools/regen111.ts --diff     mostra o resumo das diferenças (não escreve)
//   node tools/regen111.ts            escreve as fixtures novas
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { DAY, Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";
import { C } from "../src/core/config.ts";
import { requestFocus, type TrailEntry } from "../src/core/trail.ts";
import { CONTEXTS, builtMemory, runCall, type Call } from "../test/support.ts";
import { checkText } from "../src/core/trail.ts";
import { join } from "node:path";

const HERE = new URL(".", import.meta.url).pathname;
const FIX = join(HERE, "..", "test", "fixtures");
const SEEDS = [7, 104, 1001, 20260, 31337, 424242, 555, 60606];
const WRITE = process.argv.includes("--write") || !process.argv.includes("--diff");

const load = (name: string): any => JSON.parse(gunzipSync(readFileSync(join(FIX, name))).toString());
const save = (name: string, data: unknown): void => {
  writeFileSync(join(FIX, name), gzipSync(JSON.stringify(data, null, 1) + "\n"));
};

let changed = 0;
function record(what: string, before: unknown, after: unknown): boolean {
  const a = JSON.stringify(before), b = JSON.stringify(after);
  if (a === b) return false;
  changed++;
  if (process.argv.includes("--diff")) {
    console.log(`\n── ${what}`);
    console.log(`  antes: ${String(a).slice(0, 260)}`);
    console.log(`  depois: ${String(b).slice(0, 260)}`);
  }
  return true;
}

const world = (): [Ledger, Index, Gate, View, Memory, Recall] => {
  const l = new Ledger(":memory:");
  for (const [name, label, sees, writes] of CONTEXTS) l.setContext(name, label, sees, writes);
  l.setContext("p:sealed", "selado", [], ["p:sealed"]);
  const index = new Index(l), view = new View(l, index), gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
  return [l, index, gate, view, mem, rec];
};

// ── recall-golden: a memória escrita pelo guião de remember-golden, e as perguntas do §5.8
function regenRecall(): void {
  const g = load("recall-golden.json.gz");
  const script = load("remember-golden.json.gz").script as Call[];
  const rerun = () => {
    const [l, , gate, , mem, rec] = world();
    for (const c of script) runCall({ l, gate, index: null as never, view: null as never, mem, rec, script }, c);
    l.project = "g"; l.session = "S1"; l.now = 110 * DAY; l.today = "";
    return { l, gate, rec };
  };

  for (const c of g.recall as { args: Record<string, string>; text: string; printed: number[] }[]) {
    const { l, gate, rec } = rerun();
    l.project = (c.args.project as string) ?? "g";
    l.session = "S1"; l.now = 110 * DAY; l.today = "";
    gate.user = (c.args.user as string) ?? "";
    const text = rec.recall(c.args.q ?? "", c.args.when ?? "", c.args.as_of ?? "", c.args.as_ctx ?? "");
    if (record(`recall ${JSON.stringify(c.args)}`, c.text, text)) c.text = text;
    c.printed = [...l.printed];
  }
  for (const e of g.evoke as { args: Record<string, unknown>; block: string; hashes: string[]; in_use: number[]; printed: number[]; came: number[] }[]) {
    const { l, gate, rec } = rerun();
    l.project = "g"; l.session = "S1"; l.now = 110 * DAY; l.today = "2026-08-10";
    l.printed = []; l.came = [];
    gate.user = (e.args.request as string) ?? "";
    const ctx = ((e.args.ctx_of as number[]) ?? []).map((i) => l.currentHash(i) ?? "");
    const [block, hashes, inUse] = rec.evoke((e.args.focus as string) ?? "", ctx, (e.args.facts as number) ?? 5,
      2, (e.args.request as string) ?? "", (e.args.pointer as boolean) ?? false);
    if (record(`evoke ${JSON.stringify(e.args.focus)}`, e.block, block)) e.block = block;
    e.hashes = hashes; e.in_use = inUse; e.printed = [...l.printed]; e.came = [...l.came];
  }
  for (const m of g.moment as { text: string; block: string; printed: number[]; came: number[] }[]) {
    const { l, gate, rec } = rerun();
    l.project = "g"; l.session = "S1"; l.now = 110 * DAY; l.today = "";
    l.printed = []; l.came = []; gate.user = "";
    const block = rec.moment(m.text, []);
    if (record(`moment ${m.text.slice(0, 30)}`, m.block, block)) m.block = block;
    m.printed = [...l.printed]; m.came = [...l.came];
  }
  if (WRITE) save("recall-golden.json.gz", g);
}

// ── difffuzz-<seed>: o guião aleatório, com o histórico que a referência tinha
function regenSeed(seed: number): void {
  const f = load(`difffuzz-${seed}.json.gz`);
  const [l, , gate, , mem, rec] = world();
  f.script.forEach((c: Call) => {
    l.project = c.project; l.session = c.session; l.now = c.day * DAY; l.saved = c.saved ?? 0;
    l.shown = [...c.shown]; l.commands = [...c.commands];
    l.startRequest(); l.learned = false;
    gate.direct = c.direct; gate.tainted = c.tainted; gate.user = c.user;
    mem.remember(c.frames, c.retire, c.scope);
  });
  const last = f.script[f.script.length - 1];
  if (last) {
    l.project = last.project; l.session = last.session; l.now = last.day * DAY;
    l.shown = [...last.shown]; l.commands = [...last.commands];
    l.startRequest(); l.learned = false; l.today = "";
    gate.direct = last.direct; gate.tainted = last.tainted; gate.user = last.user;
  }
  for (const mo of f.move as { id: number; scope: string; copy: string | null; copy_of: string | null }[]) {
    if (mo.copy !== null && mo.copy_of !== null) { l.shown = []; mem.remember([mo.copy_of], [], mo.scope); }
    l.move(mo.id, mo.scope);
  }
  const freshRun = (user: string, today: string): void => {
    l.printed = []; l.came = []; l.session = "S1"; l.now = 112 * DAY; l.saved = 0; l.shown = []; l.commands = [];
    l.startRequest(); l.learned = false;
    l.today = today; gate.direct = true; gate.tainted = false; gate.user = user;
  };
  for (const r of f.recall as { q: string; project: string; as_of: string; text: string }[]) {
    l.project = r.project; freshRun(r.q, "");
    const text = rec.recall(r.q, "", r.as_of, "");
    if (record(`seed ${seed} recall ${JSON.stringify(r.q)}`, r.text, text)) r.text = text;
  }
  for (const r of f.byctx as { q: string; as_ctx: string; text: string; printed: number[] }[]) {
    l.project = "g"; freshRun(r.q, "");
    const text = rec.recall(r.q, "", "", r.as_ctx);
    if (record(`seed ${seed} recall as ${JSON.stringify(r.q)}`, r.text, text)) r.text = text;
    r.printed = [...l.printed];
  }
  for (const r of f.bywhen as { when: string; text: string }[]) {
    l.project = "g"; freshRun("", "");
    const text = rec.recall("", r.when, "", "");
    if (record(`seed ${seed} when ${r.when}`, r.text, text)) r.text = text;
  }
  for (const mo of f.moment as { text: string; written: string[]; block: string; came: number[] }[]) {
    l.project = "g"; freshRun("", "2026-08-10");
    const block = rec.moment(mo.text, mo.written);
    if (record(`seed ${seed} moment ${mo.text.slice(0, 24)}`, mo.block, block)) mo.block = block;
    mo.came = [...l.came];
  }
  const hist: TrailEntry[] = (f.history as string[]).map((t: string, i: number) => ({ id: `h${i}`, type: "user", text: t }));
  for (const e of f.evoke as { request: string; block: string; hashes: string[]; in_use: number[] }[]) {
    freshRun(e.request, "2026-08-10");
    const [block, hashes, inUse] = rec.evoke(requestFocus(e.request, hist, null), [], C.facts, C.rules, e.request, false);
    if (record(`seed ${seed} evoke ${JSON.stringify(e.request).slice(0, 40)}`, e.block, block)) e.block = block;
    e.hashes = hashes; e.in_use = inUse;
  }
  for (const p of f.pointer as { request: string; in_context: string[]; block: string; hashes: string[]; in_use: number[] }[]) {
    freshRun(p.request, "2026-08-10");
    l.shown = [...p.in_context];
    const [block, hashes, inUse] = rec.evoke(requestFocus(p.request, hist, null), p.in_context, C.facts, C.rules, p.request, true);
    if (record(`seed ${seed} pointer ${JSON.stringify(p.request).slice(0, 40)}`, p.block, block)) p.block = block;
    p.hashes = hashes; p.in_use = inUse;
  }
  if (WRITE) save(`difffuzz-${seed}.json.gz`, f);
}

// ── trail-golden: o bloco que vem dentro dum check (§6.5) é o mesmo bloco, com a linha nova
function regenTrail(): void {
  const g = load("trail-golden.json.gz");
  const w = builtMemory();
  w.l.project = "g"; w.l.session = "S1"; w.l.now = 112 * DAY; w.gate.user = "";
  w.l.setContext("p:reader", "leitor", [], ["p:reader"], ["p:test"]);
  w.l.setContext("p:many", "muitos", ["g", "p:test", "p:viewer"], ["p:many"]);
  const [ruleText, ruleHashes] = checkText(w.mem, ["check: #34 came up in this work. Followed it?", "the containers are up: compose up again"]);
  if (record("trail checkTextRule", g.checkTextRule, [ruleText, ruleHashes])) g.checkTextRule = [ruleText, ruleHashes];
  if (WRITE) save("trail-golden.json.gz", g);
}

regenRecall();
regenTrail();
for (const s of SEEDS) regenSeed(s);
console.log(`${WRITE ? "regeneradas" : "diferenças"}: ${changed} respostas mudadas — ${process.argv.includes("--diff") ? "(só mostra, não escreveu)" : "escritas em test/fixtures"}`);
