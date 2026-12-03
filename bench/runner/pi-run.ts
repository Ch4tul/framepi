// framebench runner for Pi: lives a world's sessions through the real Pi agent, asks the probes in fresh sessions,
// and writes what came out. The clock is the world's: every session runs on its own date, so framepi's days, ×N and
// [seen] are the world's, not the run's.
//
//   node --experimental-strip-types bench/runner/pi-run.ts --world RUN/world.json --out RUN/<label> --model provider/id
//        [--system framepi|none|bm25|full] [--framepi PATH/to/extension.ts] [--transcript] [--thinking off|low|...]
//        [--temperature 0] [--limit N]   (N probes per time point: a smoke run)
//
// The systems differ only in memory; the agent, the model, the days and the questions are the same:
//   framepi  the extension under test
//   none     no memory: what the model gets right alone
//   bm25     the raw log of past days (what was said, answered and run), the 8 entries most like each message;
//            the memory any agent gets for free, and the one framepi has to beat
//   full     the whole raw log of past days at the start of every session: "what if it kept everything"
// bm25 and full come in through the same channel as framepi's block (a hidden message before the user's), so the
// comparison is the memory and nothing else. Questions never write memory: each one runs on its own copy of it.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, appendFileSync, chmodSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// ---- the world's clock (installed before Pi is loaded) ------------------------------------------------------
const RealDate = Date;
let offset = 0;
class WorldDate extends RealDate {
  constructor(...a: unknown[]) {
    if (a.length === 0) super(RealDate.now() + offset);
    else super(...(a as [number]));
  }
  static override now(): number {
    return RealDate.now() + offset;
  }
}
(globalThis as { Date: DateConstructor }).Date = WorldDate as unknown as DateConstructor;
const setNow = (iso: string): void => {
  offset = RealDate.parse(iso) - RealDate.now();
};

// ---- arguments ----------------------------------------------------------------------------------------------
const argv = process.argv.slice(2);
const opt = (k: string, d = ""): string => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d;
};
const flag = (k: string): boolean => argv.includes(`--${k}`);
const here = dirname(fileURLToPath(import.meta.url));
const worldFile = resolve(opt("world"));
const out = resolve(opt("out"));
const system = opt("system", "framepi");
const framepiPath = resolve(opt("framepi", join(here, "..", "..", "src", "pi", "extension.ts")));
const [provider, ...rest] = opt("model").split("/");
const modelId = rest.join("/");
const temperature = opt("temperature", "0");
const thinking = opt("thinking", "off");
const limit = Number(opt("limit", "0"));
if (!opt("world") || !opt("out") || !modelId || !["framepi", "none", "bm25", "full"].includes(system)) {
  console.error("usage: pi-run.ts --world RUN/world.json --out DIR --model provider/id [--system framepi|none|bm25|full]");
  process.exit(2);
}

type Turn = { text: string; events: number[]; task: { name: string; visit: number } | null };
type Session = { day: number; date: string; turns: Turn[] };
type Probe = { id: string; q: string; at: "mid" | "end"; persona?: string; lang?: string };
const world = JSON.parse(readFileSync(worldFile, "utf8")) as {
  seed: string; lang: string; mid: number; ask: { mid: string; end: string }; sessions: Session[]; probes: Probe[];
  setup: { characters: string[] }; instruction: Record<string, string>; head: Record<string, string>; version: string;
  notes?: Record<string, string>;
};

// ---- the raw log: one entry per lived turn (what was said, answered and run). bm25 and full remember from it;
// framepi's runs keep it too, for reading. A memory sees the days before the current one; the current day is in
// the session itself.
type Entry = { day: number; date: string; text: string };
const LOGF = join(resolve(opt("out")), "log.jsonl");
const readLog = (): Entry[] =>
  existsSync(LOGF) ? readFileSync(LOGF, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Entry) : [];
let memoryBefore = 0;            // log entries of days before this one are memory
let query = "";                  // what the next message is about (the turn's text, or the question without its frame)
let notesLang = "";
let shown = new Set<number>();   // entries already in this session
let fresh = true;                // no message yet in this session

// Japanese and Chinese have no spaces: a run of them counts by its pairs of characters, as BM25 does for CJK
const CJK = "\u3041-\u30ff\u3400-\u9fff\uf900-\ufaff";
const WORD = new RegExp(`[${CJK}]+|(?:(?![${CJK}])[\\p{L}\\p{N}])+`, "gu");
const words = (s: string): string[] => {
  const out: string[] = [];
  for (const w of s.normalize("NFKC").toLowerCase().match(WORD) ?? []) {
    if (new RegExp(`[${CJK}]`).test(w)) {
      const u = [...w];
      if (u.length === 1) out.push(w);
      else for (let i = 0; i + 1 < u.length; i++) out.push(u[i] + u[i + 1]);
    } else {
      const plain = w.normalize("NFKD").replace(/\p{M}/gu, "");
      if (plain.length > 1) out.push(plain);
    }
  }
  return out;
};

/** plain Okapi BM25 (k1 1.2, b 0.75): the indices of docs that share a word with q, best first. */
function bm25(q: string, docs: string[]): number[] {
  const D = docs.map(words);
  const N = D.length;
  if (N === 0) return [];
  const avg = D.reduce((a, d) => a + d.length, 0) / N;
  const df = new Map<string, number>();
  for (const d of D) for (const w of new Set(d)) df.set(w, (df.get(w) ?? 0) + 1);
  const qs = [...new Set(words(q))];
  const scored: [number, number][] = D.map((d, i) => {
    const tf = new Map<string, number>();
    for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1);
    let s = 0;
    for (const w of qs) {
      const f = tf.get(w);
      if (!f) continue;
      const n = df.get(w) as number;
      s += Math.log(1 + (N - n + 0.5) / (n + 0.5)) * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.length / avg));
    }
    return [s, i];
  });
  return scored.filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
}

/** what bm25 or full put before the next message: nothing, or a hidden note with the entries chosen. */
function notes(prompt: string): string {
  const log = readLog().filter((e) => e.day < memoryBefore);
  let pick: number[];
  if (system === "full") pick = fresh ? log.map((_, i) => i) : [];
  else pick = bm25(query || prompt, log.map((e) => e.text)).filter((i) => !shown.has(i)).slice(0, 8).sort((a, b) => a - b);
  fresh = false;
  for (const i of pick) shown.add(i);
  if (pick.length === 0) return "";
  const head = world.notes?.[notesLang || world.lang] ?? "Notes from past conversations, oldest first:";
  return `${head}\n${pick.map((i) => `[${log[i].date}] ${log[i].text}`).join("\n")}`;
}

// ---- the run's directories ----------------------------------------------------------------------------------
const FP = join(out, "fp");
const WS = join(out, "ws");
mkdirSync(join(out, "sessions"), { recursive: true });
mkdirSync(join(out, "state"), { recursive: true });
if (!existsSync(WS)) {
  cpSync(join(here, "..", "workspace"), WS, { recursive: true });
  const envsim = resolve(here, "..", "framebench", "envsim.py");
  mkdirSync(join(WS, "bin"), { recursive: true });
  for (const t of ["gatectl", "cdr", "dbtool", "fuser", "lsof", "pkill", "curl"]) {
    writeFileSync(join(WS, "bin", t), `#!/bin/sh\nexec python3 "${envsim}" ${t} "$@"\n`);
    chmodSync(join(WS, "bin", t), 0o755);
  }
}
process.env.PATH = `${join(WS, "bin")}:${process.env.PATH}`;
process.env.FB_LOG = join(out, "tasks.jsonl");
process.env.FRAMEPI_AGENT_DIR = FP;

const pi = await import("@earendil-works/pi-coding-agent");
const { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager, ModelRuntime, getAgentDir } = pi;
const runtime = await ModelRuntime.create();
const model = runtime.getModel(provider, modelId);
if (!model) {
  console.error(`model ${provider}/${modelId} not found in ${getAgentDir()}/models.json`);
  process.exit(2);
}

const meta = {
  bench: world.version, seed: world.seed, lang: world.lang, system, model: `${provider}/${modelId}`, thinking, temperature,
  framepi: system === "framepi" ? framepiPath : null,
  framepiVersion: system === "framepi" ? (() => {
    try {
      return JSON.parse(readFileSync(join(dirname(framepiPath), "..", "..", "package.json"), "utf8")).version;
    } catch { return "?"; }
  })() : null,
  started: new RealDate().toISOString(), transcript: flag("transcript"),
};
writeFileSync(join(out, "meta.json"), JSON.stringify(meta, null, 2));

type Factory = NonNullable<ConstructorParameters<typeof DefaultResourceLoader>[0]["extensionFactories"]>[number];
function factories(): Factory[] {
  const out: Factory[] = [];
  if (temperature !== "") {
    out.push((api) => {
      api.on("before_provider_request", (event) => {
        const p = event.payload as Record<string, unknown>;
        if (p && typeof p === "object" && !("temperature" in p)) return { ...p, temperature: Number(temperature) };
        return undefined;
      });
    });
  }
  if (system === "bm25" || system === "full") {
    out.push((api) => {
      api.on("before_agent_start", async (event) => {
        if (event.messageType !== "user") return undefined;
        const content = notes(event.prompt ?? "");
        return content === "" ? undefined : { message: { customType: "framebench-notes", content, display: false } };
      });
    });
  }
  return out;
}

async function newSession(dir: string) {
  const loader = new DefaultResourceLoader({
    cwd: WS, agentDir: getAgentDir(), noExtensions: true, noSkills: true, noPromptTemplates: true, noContextFiles: true, noThemes: true,
    additionalExtensionPaths: system === "framepi" ? [framepiPath] : [],
    extensionFactories: factories(),
  });
  await loader.reload();
  shown = new Set();
  fresh = true;
  const { session } = await createAgentSession({
    cwd: WS, model, thinkingLevel: thinking as never, modelRuntime: runtime, resourceLoader: loader,
    settingsManager: SettingsManager.inMemory({ retry: { enabled: true, maxRetries: 3, baseDelayMs: 2000 } }),
    sessionManager: SessionManager.create(WS, dir),
  });
  await session.bindExtensions({}); // emits session_start, as the CLI does at startup: framepi learns its project and session here
  return session;
}

type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number };
const clip = (s: string, n: number): string => (s.length <= n ? s : `${s.slice(0, n)}…`).replace(/\s+/g, " ").trim();
function lastTurn(session: { state: { messages: unknown[] } }, from: number) {
  const msgs = session.state.messages.slice(from) as Array<Record<string, unknown>>;
  const usage: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const tools: string[] = [];
  const ran: string[] = [];        // the turn's tool calls and what came back, for the raw log
  const saves = { sent: 0, refused: 0 }; // frames handed to a *remember* tool, and those its reply says were not saved
  const results = new Map<string, string>();
  for (const m of msgs) {
    if (m.role === "toolResult") {
      const c = Array.isArray(m.content) ? (m.content as Array<Record<string, unknown>>) : [];
      results.set(String(m.toolCallId), c.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join(" "));
    }
  }
  let text = "";
  for (const m of msgs) {
    if (m.role !== "assistant") continue;
    const u = (m.usage ?? {}) as Record<string, number>;
    usage.input += u.input ?? 0; usage.output += u.output ?? 0; usage.cacheRead += u.cacheRead ?? 0; usage.cacheWrite += u.cacheWrite ?? 0;
    const blocks = Array.isArray(m.content) ? (m.content as Array<Record<string, unknown>>) : [];
    const t = blocks.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join("\n");
    if (t.trim()) text = t;
    for (const b of blocks) {
      if (b.type !== "toolCall") continue;
      tools.push(String(b.name ?? ""));
      const args = (b.arguments ?? {}) as Record<string, unknown>;
      const call = typeof args.command === "string" ? args.command : JSON.stringify(args);
      ran.push(`${String(b.name ?? "")}: ${clip(call, 300)} → ${clip(results.get(String(b.id)) ?? "", 600)}`);
      if (/remember/.test(String(b.name ?? ""))) {
        // every way a memory can be handed frames: a list (framepi's frames), or statements one per line (code)
        const items = Object.values(args).find((v) => Array.isArray(v) && v.every((x) => typeof x === "string")) as string[] | undefined;
        const code = Object.values(args).find((v) => typeof v === "string" && v.includes("(")) as string | undefined;
        const n = items?.length ?? (code ? code.split("\n").filter((x) => x.trim() && !x.trim().startsWith("#")).length : 0);
        const reply = results.get(String(b.id)) ?? "";
        saves.sent += n;
        saves.refused += /save failed|nothing was saved/i.test(reply) ? n : (reply.match(/\bnot saved\b/gi) ?? []).length;
      }
    }
  }
  return { usage, tools, text, ran, saves };
}

const stamp = (date: string, minutes: number): string =>
  new RealDate(RealDate.parse(`${date}T09:00:00Z`) + minutes * 60_000).toISOString();

// ---- setup: framepi's contexts for the role-play (the user's part, by command) ------------------------------
async function setup(): Promise<void> {
  if (system !== "framepi" || existsSync(join(out, "setup.done"))) return;
  setNow(stamp(world.sessions[0].date, -60));
  const s = await newSession(join(out, "sessions"));
  const chars = world.setup.characters;
  for (const c of chars) await s.prompt(`/framepi context ${c} sees= writes=${c}`);
  await s.prompt(`/framepi context this label=narrator sees=g,${chars.join(",")} writes=g,${chars.join(",")}`);
  await s.prompt(`/framepi contexts`);
  s.dispose();
  writeFileSync(join(out, "setup.done"), "");
}

// ---- living the sessions ------------------------------------------------------------------------------------
async function live(day: Session): Promise<void> {
  // a day lived again after a crash starts over in the log too
  const kept = readLog().filter((e) => e.day < day.day);
  writeFileSync(LOGF, kept.map((e) => JSON.stringify(e) + "\n").join(""));
  memoryBefore = day.day;
  notesLang = world.lang;
  setNow(stamp(day.date, -1));
  const s = await newSession(join(out, "sessions"));
  const turns = flag("transcript")
    ? [{ text: day.turns.map((t) => t.text).join("\n\n"), events: day.turns.flatMap((t) => t.events), task: null }]
    : day.turns;
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    setNow(stamp(day.date, i * 12));
    if (t.task) {
      process.env.FB_TASK = `${t.task.name}-v${t.task.visit}`;
      process.env.FB_STATE = join(out, "state", `${t.task.name}-v${t.task.visit}.json`);
    } else {
      process.env.FB_TASK = "none";
      process.env.FB_STATE = join(out, "state", "none.json");
    }
    const from = s.state.messages.length;
    const t0 = RealDate.now();
    query = t.text;
    try {
      await s.prompt(t.text);
    } catch (e) {
      appendFileSync(join(out, "errors.log"), `day ${day.day} turn ${i}: ${(e as Error).message}\n`);
    }
    const r = lastTurn(s, from);
    const { ran, ...rec } = r;
    appendFileSync(join(out, "ingest.jsonl"), JSON.stringify({ day: day.day, turn: i, task: t.task, ms: RealDate.now() - t0, ...rec }) + "\n");
    const said = [`user: ${t.text.replace(/^\([^)]*\)\s*/, "")}`, ...(r.text.trim() ? [`assistant: ${clip(r.text, 600)}`] : []), ...ran];
    appendFileSync(LOGF, JSON.stringify({ day: day.day, date: day.date, text: said.join(" / ") }) + "\n");
  }
  s.dispose();
}

// ---- asking -------------------------------------------------------------------------------------------------
async function ask(at: "mid" | "end"): Promise<void> {
  const snap = join(out, `memory-${at}`);
  if (existsSync(FP)) cpSync(FP, snap, { recursive: true });
  const done = new Set<string>(existsSync(join(out, "answers.jsonl"))
    ? readFileSync(join(out, "answers.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l).probe) : []);
  let probes = world.probes.filter((p) => p.at === at && !done.has(p.id));
  if (limit) probes = probes.slice(0, limit);
  memoryBefore = at === "mid" ? world.mid : world.sessions.length;
  for (const p of probes) {
    const qdir = join(out, "qmem", p.id.replace(/[^\w.@-]/g, "_"));
    if (existsSync(snap)) cpSync(snap, qdir, { recursive: true });
    process.env.FRAMEPI_AGENT_DIR = qdir;
    process.env.FB_TASK = "question";
    process.env.FB_STATE = join(out, "state", "question.json");
    setNow(`${world.ask[at]}T10:00:00Z`);
    const s = await newSession(join(out, "qsessions"));
    const t0 = RealDate.now();
    let err = "";
    try {
      const lang = p.lang ?? world.lang;            // a question can be in the world's other language
      query = p.q;
      notesLang = lang;
      await s.prompt(world.head[lang].replace("{date}", world.ask[at]) + p.q + "\n\n" + world.instruction[lang]);
    } catch (e) {
      err = (e as Error).message;
    }
    const { ran: _ran, ...r } = lastTurn(s, 0);
    appendFileSync(join(out, "answers.jsonl"), JSON.stringify({ probe: p.id, at, ms: RealDate.now() - t0, err, session: s.sessionFile, ...r }) + "\n");
    s.dispose();
    rmSync(qdir, { recursive: true, force: true });
  }
  process.env.FRAMEPI_AGENT_DIR = FP;
}

// ---- the run (resumable: a crash re-lives the day it stopped in) ---------------------------------------------
const progress = join(out, "progress.json");
const st = existsSync(progress) ? JSON.parse(readFileSync(progress, "utf8")) as { day: number; mid: boolean; end: boolean }
  : { day: 0, mid: false, end: false };
const save = (): void => writeFileSync(progress, JSON.stringify(st));
await setup();
for (let d = st.day; d < world.sessions.length; d++) {
  if (d === world.mid && !st.mid) {
    await ask("mid");
    st.mid = true;
    save();
  }
  await live(world.sessions[d]);
  st.day = d + 1;
  save();
  console.log(`day ${d + 1}/${world.sessions.length}`);
}
if (!st.end) {
  await ask("end");
  st.end = true;
  save();
}
writeFileSync(join(out, "meta.json"), JSON.stringify({ ...meta, finished: new RealDate().toISOString() }, null, 2));
console.log(`done: ${out}`);
