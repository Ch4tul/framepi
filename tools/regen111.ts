#!/usr/bin/env node --experimental-strip-types
/**
 * A12 — regenerar pelo TS as fixtures cujo texto mudou **de propósito**.
 *
 *     node --experimental-strip-types tools/regen111.ts --show      # mostra o que muda, não escreve
 *     node --experimental-strip-types tools/regen111.ts             # escreve
 *     node --experimental-strip-types tools/regen111.ts test/fixtures/difffuzz-7.json.gz
 *
 * A regra do A12: a referência Python está congelada e continua a gerar as fixtures do que já
 * existe; quando um comportamento do TS muda de propósito, a fixture é regenerada **pelo TS** e a
 * diferença é revista — ninguém edita um `.gz` à mão.
 *
 * Este ficheiro reproduz apenas o que o `Memory.remember` responde, que é o campo que os testes
 * comparam com a referência e que a mudança do A7 tocou (`ignored (at most N per call)`,
 * `limit per run (N), not saved: …`). O resto de cada fixture — as tabelas do log, os hashes do
 * evoke, as respostas de busca, os `move` — fica byte a byte como está: reproduzir o que não mudou
 * seria esconder a diferença em vez de a mostrar.
 *
 * O `.gz` muda de bytes por causa do gzip; o que se revê é a lista que o `--show` imprime.
 */
import { gunzipSync, gzipSync } from "node:zlib";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, join } from "node:path";
import { Ledger } from "../src/core/ledger.ts";
import { Index } from "../src/core/index.ts";
import { Gate } from "../src/core/gate.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";
import { View } from "../src/core/view.ts";
import { CONTEXTS, runCall, type Call, type World } from "../test/support.ts";

const DAY = 86_400_000;
const DIR = join(import.meta.dirname, "..", "test", "fixtures");
const SEEDS = [7, 104, 1001, 20260, 31337, 424242, 555, 60606];
const args = process.argv.slice(2);
const show = args.includes("--show");
const only = args.filter((a) => a.endsWith(".json.gz"));

function read(p: string): any {
  return JSON.parse(gunzipSync(readFileSync(p)).toString("utf8"));
}
function write(p: string, obj: any): void {
  writeFileSync(p, gzipSync(JSON.stringify(obj, null, 1), { level: 9 }));
}

/** o mesmo mundo do difffuzz: cinco contextos escritos à mão, um Ledger em memória */
function difffuzzWorld(): [Ledger, Memory, Gate] {
  const l = new Ledger(":memory:");
  l.setContext("p:test", "teste", ["g"], ["p:test"]);
  l.setContext("p:other", "outro", ["g"], ["p:other"]);
  l.setContext("g", "", ["g"], ["g", "p:test"]);
  l.setContext("p:viewer", "maria", ["g", "p:test"], ["p:viewer"]);
  l.setContext("p:sealed", "selado", [], ["p:sealed"]);
  const index = new Index(l), view = new View(l, index), gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
  return [l, mem, gate];
}

/** o mesmo mundo do remember-golden: os contextos do suporte, o `runCall` do suporte */
function rememberWorld(): World {
  const l = new Ledger(":memory:");
  for (const [name, label, sees, writes] of CONTEXTS) l.setContext(name, label, sees, writes);
  const index = new Index(l), view = new View(l, index), gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
  return { l, gate, index, view, mem, rec, script: [] };
}

/**
 * A rede de segurança: uma regeneração só aceita uma linha que mude por causa do limite por chamada
 * ou do limite por corrida. Tudo o resto que apareça diferente não é esta mudança — é o meu replay a
 * divergir da referência, ou uma diferença que ninguém pediu — e fica na fixture, com uma linha a
 * dizê-lo. Assim o `git diff` mostra só o que foi decidido mudar.
 */
const LIMIT = /^(limit per run \(\d+\)|ignored \(at most \d+ per call\))/;
function onlyLimits(was: string, now: string): boolean {
  const a = was.split("\n"), b = now.split("\n");
  if (a.length !== b.length) return false;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k] && !(LIMIT.test(a[k]) && LIMIT.test(b[k]))) return false;
  return true;
}

const skipped: string[] = [];
const changes: string[] = [];
function note(file: string, where: string, was: string, now: string): void {
  changes.push(`${file} · ${where}\n    antes: ${was}\n    agora: ${now}`);
}

function regenRemember(file: string, path: string): boolean {
  const g = read(path);
  if (!Array.isArray(g.script) || !Array.isArray(g.calls)) return false;
  const w = rememberWorld();
  let n = 0;
  g.script.forEach((c: Call, k: number) => {
    const text = runCall(w, c);
    const want = g.calls[k];
    if (want && text !== want.text) {
      if (onlyLimits(want.text, text)) {
        note(file, `call ${k} (${JSON.stringify(c.frames).slice(0, 70)} · scope ${JSON.stringify(c.scope)})`, want.text, text);
        want.text = text;
        n++;
      } else skipped.push(`${file} call ${k}: uma diferença que não é do limite — deixo a fixture como está`);
    }
  });
  if (n > 0 && !show) write(path, g);
  return true;
}

function regenDifffuzz(file: string, path: string): boolean {
  const f = read(path);
  if (!Array.isArray(f.script)) return false;
  const [l, mem, gate] = difffuzzWorld();
  let n = 0;
  f.script.forEach((c: any, k: number) => {
    l.project = c.project;
    l.session = c.session;
    l.now = c.day * DAY;
    l.saved = c.saved ?? 0;
    l.shown = [...c.shown];
    l.commands = [...c.commands];
    l.healed = new Set(); l.recalls = 0; l.found = new Map(); l.closed = false;
    l.learned = false;
    gate.direct = c.direct; gate.tainted = c.tainted; gate.user = c.user;
    const reply = mem.remember(c.frames, c.retire, c.scope);
    if (reply !== c.reply) {
      if (onlyLimits(c.reply, reply)) {
        note(file, `call ${k} (${c.project} in ${JSON.stringify(c.scope)}): ${JSON.stringify(c.frames).slice(0, 70)}`, c.reply, reply);
        c.reply = reply;
        n++;
      } else skipped.push(`${file} call ${k}: uma diferença que não é do limite — deixo a fixture como está`);
    }
  });
  // the move cases copy a frame before moving it: that copy is a `remember` too, and the per-call
  // and per-run limits can fall on it. The `move` answers themselves are not a remember and stay.
  for (const mo of f.move ?? []) {
    if (mo.copy === null || mo.copy_of === null) continue;
    const last = f.script.at(-1);
    if (last) {
      l.project = last.project; l.session = last.session; l.now = last.day * DAY;
      l.shown = [...last.shown]; l.commands = [...last.commands];
      l.healed = new Set(); l.recalls = 0; l.found = new Map(); l.closed = false; l.learned = false; l.today = "";
      gate.direct = last.direct; gate.tainted = last.tainted; gate.user = last.user;
    }
    l.shown = [];
    const reply = mem.remember([mo.copy_of], [], mo.scope);
    if (reply !== mo.copy) {
      if (onlyLimits(mo.copy, reply)) {
        note(file, `copy #${mo.id} -> ${mo.scope}`, mo.copy, reply);
        mo.copy = reply;
        n++;
      } else skipped.push(`${file} copy #${mo.id}: uma diferença que não é do limite — deixo a fixture como está`);
    }
    l.move(mo.id, mo.scope);   // the move belongs to the run the copy left behind: the next copy is
  }                            // asked where this one put its frame
  if (n > 0 && !show) write(path, f);
  return true;
}

const files = only.length > 0
  ? only.map((a) => ({ name: basename(a), path: a.startsWith("test/") ? join(import.meta.dirname, "..", a) : join(DIR, a) }))
  : ["remember-golden.json.gz", ...SEEDS.map((s) => `difffuzz-${s}.json.gz`)].map((n) => ({ name: n, path: join(DIR, n) }));

for (const f of files) {
  if (!existsSync(f.path)) { console.log(`sem ${f.path}`); continue; }
  const ok = f.name.startsWith("remember") ? regenRemember(f.name, f.path) : regenDifffuzz(f.name, f.path);
  if (!ok) console.log(`${f.name}: não tem script — nada a regenerar`);
}
if (skipped.length > 0) console.log(["", ...new Set(skipped)].join("\n"));
console.log(changes.join("\n"));
console.log(`${show ? "por regenerar" : "regeneradas"}: ${changes.length} respostas em ${files.length} fixtures`
  + (show ? "  (correr sem --show para escrever)" : ""));
