#!/usr/bin/env node
/**
 * R1 (fase R): as transcrições-ouro. Roda sessões gravadas pelo código do framepi **sem modelo** e
 * escreve, por ordem, tudo o que o framepi disse.
 *
 *     node --experimental-strip-types tools/golden.ts --out golden/ [--rounds <dir,dir,…>] [--limit N]
 *
 * Para que serve: a fase L mexe em muito código e o bench é ruidoso, caro e precisa de GPU. O que
 * prova que uma etapa de estrutura não mudou comportamento é passar **as mesmas entradas reais**
 * pelo código de antes e de depois e comparar as saídas byte a byte.
 *
 * Como:
 *  - cada mundo abre uma memória vazia (uma `FRAMEPI_AGENT_DIR` de trabalho deita-se fora);
 *  - as sessões percorrem-se por ordem cronológica (o prefixo ISO do nome do ficheiro), misturando
 *    as sessões do dia (`sessions/`) com as das perguntas (`qsessions/`);
 *  - por entrada: mensagem do usuário → `before_agent_start` (o bloco); `toolCall` do framepi → a
 *    ferramenta com os argumentos gravados; resultado de outra ferramenta → `tool_result` (alimenta
 *    a trilha); fim da sessão → `agent_settled` e `session_shutdown`;
 *  - o relógio é o timestamp gravado (`Date` e `Date.now` apontam para ele), porque o bloco fala de
 *    hoje e o `since` devesse a `l.now`;
 *  - o modelo não roda: as chamadas dele repetem-se como foram gravadas, mesmo que a saída de agora
 *    seja outra. O que tem de ser igual é o que **o código** diz com as mesmas entradas.
 *
 * O que fica gravado, por mundo: o bloco de cada pedido e a secção que a extensão escreve, a
 * resposta de cada ferramenta com `details`, e o texto do `/framepi` no fim. Os caminhos temporários
 * são raspados (a pasta de trabalho muda a cada execução), e nada de aleatório entra: o `sessionId`
 * é o nome do ficheiro gravado, o `project` vem do `meta.json` da ronda, e o uso do contexto é um
 * número fixo.
 */

import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import framepi from "../src/pi/extension.ts";

type Entry = Record<string, any>;

// ---------------------------------------------------------------- o relógio
const RealDate = Date;
let clock = RealDate.parse("2026-01-01T00:00:00.000Z");
// um `new Date()` sem argumentos lê o relógio gravado; um `new Date(x)` comporta-se como sempre
const Clock: any = function (this: any, ...args: any[]) {
  const made = args.length === 0
    ? new RealDate(clock)
    : new RealDate(...(args as ConstructorParameters<typeof RealDate>));
  return typeof this === "object" ? made : made.toString();
};
Clock.prototype = RealDate.prototype;
Clock.now = () => clock;
Clock.parse = RealDate.parse;
Clock.UTC = RealDate.UTC;
globalThis.Date = Clock as unknown as DateConstructor;

// ---------------------------------------------------------------- linha de comandos
const argv = process.argv.slice(2);
const opt = (name: string, dflt: string): string => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : dflt;
};
const LIMIT = Number(opt("--limit", "0"));
// a raiz do repo: quando este ficheiro é corrido a partir de uma compilação (`tsc` para outro
// directório, para a cobertura), `import.meta.dirname` já não é o repo — diz-se por flag.
const ROOT = resolve(opt("--root", join(import.meta.dirname, "..")));

// um --out relativo é relativo ao repo; um absoluto é levado como vem — é o que
// permite correr uma compilação (`tsc`) a partir de outro directório.
const OUT_ARG = opt("--out", "golden");
const OUT = isAbsolute(OUT_ARG) ? OUT_ARG : join(ROOT, OUT_ARG);

const CALIB = ["A-en", "B-pt", "C-ar", "D-ja"];
const FB2 = ["A-en", "B-pt", "C-ar", "D-ja", "E-en", "F-pt", "G-ar", "H-ja", "I-en", "J-pt"];
const REPLAY = ["C-ar", "D-ja"].flatMap((w) => ["framepi-r111a", "framepi-r111a2", "framepi-r111b", "framepi-r111b2"].map((r) => `runs/${w}/${r}`));
const DEFAULT_ROUNDS = [
  ...CALIB.map((w) => `runs/${w}/framepi`),
  ...FB2.map((w) => `runs/fb2/${w}/framepi-110`),
  ...REPLAY,
];
const ROUNDS = (opt("--rounds", "") ? opt("--rounds", "").split(",") : DEFAULT_ROUNDS).filter(Boolean);

// ---------------------------------------------------------------- o host falso do Pi
type Reg = { tools: Map<string, any>; commands: Map<string, any>; handlers: Map<string, ((e: any, c: any) => any)[]> };
const fakePi = (): { api: any; reg: Reg } => {
  const reg: Reg = { tools: new Map(), commands: new Map(), handlers: new Map() };
  const api = {
    registerTool: (t: any) => reg.tools.set(t.name, t),
    registerCommand: (name: string, h: any) => reg.commands.set(name, h),
    on: (event: string, handler: any) => {
      if (!reg.handlers.has(event)) reg.handlers.set(event, []);
      reg.handlers.get(event)!.push(handler);
    },
  };
  return { api, reg };
};

const fire = async (reg: Reg, event: string, e: any, c: any): Promise<any> => {
  let out: any;
  for (const h of reg.handlers.get(event) ?? []) out = await h(e, c) ?? out;
  return out;
};

const ctxFor = (dir: string, branch: Entry[], sessionId: string) => ({
  cwd: dir,
  model: { id: "golden", contextWindow: 128000 },
  messages: [],
  hasUI: false,
  ui: { notify: () => { /* sem ecrã */ } },
  // um número fixo: o que a extensão deriva disto tem de ser o mesmo em duas execuções
  getContextUsage: () => ({ tokens: 39000, percent: 30 }),
  sessionManager: { getBranch: () => branch, getSessionId: () => sessionId },
});

const textOf = (c: any): string =>
  typeof c === "string" ? c : Array.isArray(c) ? c.map((b: any) => (typeof b === "string" ? b : b?.text ?? "")).join("\n") : "";

/** o que a extensão devolveu numa mensagem (bloco, checks) — texto e `details`, separados */
const parts = (out: any): { text: string; details: string } => {
  const m = out?.message ?? out;
  const content = m?.content;
  return {
    text: typeof content === "string" ? content : Array.isArray(content) ? content.map((b: any) => (typeof b === "string" ? b : b?.text ?? "")).join("\n") : "",
    details: JSON.stringify(m?.details ?? null),
  };
};

/** raspado: as pastas de trabalho mudam a cada execução e não fazem parte do comportamento */
const scrub = (s: string, dirs: string[]): string => {
  let out = s;
  for (const d of dirs) out = out.split(d).join("<dir>");
  return out.replace(/\/tmp\/fp[a-z-]*-[A-Za-z0-9]+/g, "<tmp>").replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "<uuid>");
};

// ---------------------------------------------------------------- as sessões gravadas
const sessionsOf = (dir: string): string[] => {
  const out: string[] = [];
  for (const sub of ["sessions", "qsessions"]) {
    const p = join(dir, sub);
    try {
      for (const f of readdirSync(p)) if (f.endsWith(".jsonl") && statSync(join(p, f)).isFile()) out.push(join(p, f));
    } catch { /* uma ronda sem um dos dois é normal (as do replay só têm qsessions) */ }
  }
  return out.sort((a, b) => {
    const ta = a.match(/(\d{4}-\d{2}-\d{2}T[\d-]+Z)/)?.[1] ?? "";
    const tb = b.match(/(\d{4}-\d{2}-\d{2}T[\d-]+Z)/)?.[1] ?? "";
    return ta === tb ? a.localeCompare(b) : ta.localeCompare(tb);
  });
};

const readEntries = (file: string): Entry[] => {
  const out: Entry[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const t = line.trim();
    if (t === "") continue;
    try {
      const e = JSON.parse(t);
      if (e.type === "message" || e.type === "custom_message") out.push(e);
    } catch { /* uma linha partida no fim do ficheiro não deita a ronda fora */ }
  }
  return out;
};

// ---------------------------------------------------------------- uma ronda
/** what a block carries: fact lines, rule lines, result lines, and how many characters */
const kinds = (block: string): number[] => {
  let facts = 0, rules = 0, results = 0;
  for (const line of block.split("\n")) {
    if (/^#\d+ rule\b/.test(line)) rules++;
    else if (/^#\d+ result\b/.test(line)) results++;
    else if (/^#\d+ /.test(line)) facts++;
  }
  return [facts, rules, results];
};

const replay = async (round: string, lines: string[], blocks: string[], dirs: string[]): Promise<Record<string, number>> => {
  const dir = join(ROOT, round);
  const agentDir = mkdtempSync(join(tmpdir(), "fpgolden-"));
  const cwdDir = mkdtempSync(join(tmpdir(), "fpcwd-"));
  dirs.push(agentDir, cwdDir);
  process.env.FRAMEPI_AGENT_DIR = agentDir;

  // o project é o que a ronda abriu de facto; sem meta.json, deriva-se do nome da ronda
  let project = "";
  try {
    project = String(JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")).project ?? "");
  } catch { /* sem meta */ }
  if (project === "") project = "p:" + createHash("sha256").update(round).digest("hex").slice(0, 16);
  process.env.FRAMEPI_CONTEXT = project;
  // FB_PROJECT goes in too: the R5 comparison runs the same inputs through the 1.1.0 tree, which
  // only knows the older name. On 1.1.1 FRAMEPI_CONTEXT wins, so this changes nothing here.
  process.env.FB_PROJECT = project;

  const { api, reg } = fakePi();
  framepi(api);

  const tally: Record<string, number> = { sessions: 0, requests: 0, blocks: 0, recalls: 0, remembers: 0, closing: 0, after: 0, refused: 0, toolResults: 0 };
  for (const file of sessionsOf(dir)) {
    const entries = readEntries(file);
    const sessionId = file.split("/").pop()!.replace(/\.jsonl$/, "");
    const label = scrub(sessionId, dirs);
    lines.push(`### ${round} · sessão ${label}`);
    tally.sessions++;
    await fire(reg, "session_start", {}, ctxFor(cwdDir, [], sessionId));
    const inputs = new Map<string, any>();
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const stamp = RealDate.parse(String(e.timestamp ?? ""));
      if (!Number.isNaN(stamp)) clock = stamp;
      const branch = entries.slice(0, i);
      const m = e.message;
      if (e.type === "custom_message") continue;            // o que a própria extensão injetou: é saída, não entrada
      if (!m) continue;
      if (m.role === "user") {
        const ev: any = { messageType: "user", prompt: textOf(m.content), systemPromptOptions: { sections: {} } };
        const out = await fire(reg, "before_agent_start", ev, ctxFor(cwdDir, branch, sessionId));
        const p = parts(out);
        tally.requests++;
        if (p.text !== "") {
          tally.blocks++;
          blocks.push([round, sessionId, tally.requests, p.text.length, ...kinds(p.text)].join("\t"));
        }
        lines.push(`> pedido ${clock}: ${scrub(ev.prompt, dirs)}`);
        lines.push(`  secção: ${scrub(String(ev.systemPromptOptions.sections.framepi ?? ""), dirs)}`);
        lines.push(`  bloco: ${scrub(p.text, dirs)}`);
        lines.push(`  details: ${scrub(p.details, dirs)}`);
      } else if (m.role === "assistant") {
        for (const b of Array.isArray(m.content) ? m.content : []) {
          if (b?.type !== "toolCall") continue;
          inputs.set(String(b.id), b.arguments ?? {});
          const name = String(b.name ?? "");
          if (name !== "framepi_recall" && name !== "framepi_remember") continue;
          const out = await reg.tools.get(name).execute(String(b.id), b.arguments ?? {}, undefined, undefined, ctxFor(cwdDir, branch, sessionId));
          const p = parts(out);
          tally[name === "framepi_recall" ? "recalls" : "remembers"]++;
          // the closing is the one call that stops searching and hands the notes over; every call
          // after it answers with the one line. Counting them together hides the loop.
          if (p.text.startsWith("no more searches")) tally[p.text.includes(": answer from what you have") ? "after" : "closing"]++;
          if (name === "framepi_remember" && /refus|cannot|two readings|not saved/i.test(p.text)) tally.refused++;
          lines.push(`+ ${name} ${scrub(JSON.stringify(b.arguments ?? {}), dirs)}`);
          lines.push(`  → ${scrub(p.text, dirs)}`);
          lines.push(`  details: ${scrub(p.details, dirs)}`);
        }
      } else if (m.role === "toolResult") {
        const out = await fire(reg, "tool_result", {
          toolName: String(m.toolName ?? ""),
          input: inputs.get(String(m.toolCallId ?? "")) ?? {},
          content: m.content,
          isError: m.isError === true,
          details: m.details ?? {},
        }, ctxFor(cwdDir, branch, sessionId));
        tally.toolResults++;
        const p = parts(out);
        if (p.text !== "") lines.push(`~ tool_result ${scrub(String(m.toolName ?? ""), dirs)} → ${scrub(p.text, dirs)}`);
      }
    }
    await fire(reg, "agent_settled", {}, ctxFor(cwdDir, entries, sessionId));
    await fire(reg, "session_shutdown", {}, ctxFor(cwdDir, entries, sessionId));
  }

  // o ecrã do mundo: `/framepi` sem argumentos, no estado em que a memória ficou
  const written: string[] = [];
  const realWrite = process.stdout.write.bind(process.stdout);
  (process.stdout as any).write = (s: string) => { written.push(String(s)); return true; };
  try {
    await reg.commands.get("framepi").handler("", ctxFor(cwdDir, [], "GOLDEN"));
  } finally {
    (process.stdout as any).write = realWrite;
  }
  lines.push(`### ${round} · /framepi`);
  lines.push(scrub(written.join(""), dirs));
  return tally;
};

// ---------------------------------------------------------------- main
const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const rounds = LIMIT > 0 ? ROUNDS.slice(0, LIMIT) : ROUNDS;
  const summary: string[] = ["world\tsessions\trequests\tblocks\trecalls\tremembers\tclosing\tafter\trefused\ttool_results\tbytes"];
  const blockLines: string[] = ["world\tsession\trequest\tchars\tfacts\trules\tresults"];
  for (const round of rounds) {
    const name = round.replace(/[^A-Za-z0-9]+/g, "_");
    const lines: string[] = [];
    const blocks: string[] = [];
    const dirs: string[] = [];
    const t0 = new RealDate();
    let tally: Record<string, number> = {};
    try {
      tally = await replay(round, lines, blocks, dirs);
    } catch (e) {
      lines.push(`### ${round} · FALHOU: ${(e as Error).message}`);
      tally = { error: 1 };
    }
    const text = lines.join("\n") + "\n";
    writeFileSync(join(OUT, `${name}.txt`), text);
    blockLines.push(...blocks);
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    summary.push([name, tally.sessions ?? 0, tally.requests ?? 0, tally.blocks ?? 0, tally.recalls ?? 0,
      tally.remembers ?? 0, tally.closing ?? 0, tally.after ?? 0, tally.refused ?? 0, tally.toolResults ?? 0, text.length].join("\t"));
    process.stderr.write(`${name}: ${tally.sessions ?? 0} sessões · ${tally.recalls ?? 0} buscas · ${tally.remembers ?? 0} saves · ${tally.closing ?? 0} fechamentos · ${(tally.after ?? 0) + (tally.closing ?? 0)} chamadas com o pedido fechado · ${(new RealDate().getTime() - t0.getTime()) / 1000}s\n`);
  }
  writeFileSync(join(OUT, "index.tsv"), summary.join("\n") + "\n");
  writeFileSync(join(OUT, "blocks.tsv"), blockLines.join("\n") + "\n");
};

await main();
