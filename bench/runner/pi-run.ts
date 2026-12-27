// framebench runner for Pi: lives a world's sessions through the real Pi agent, asks the probes in fresh sessions,
// and writes what came out. The clock is the world's: every session runs on its own date, so framepi's days, ×N and
// [seen] are the world's, not the run's.
//
//   node --experimental-strip-types bench/runner/pi-run.ts --world RUN/world.json --out RUN/<label> --model provider/id
//        [--system framepi|none|bm25|full] [--framepi PATH/to/extension.ts] [--transcript] [--thinking off|low|...]
//        [--temperature 0] [--limit N] [--only ids]   (N probes per time point; only the ids given)
//
// The systems differ only in memory; the agent, the model, the days and the questions are the same:
//   framepi  the extension under test
//   none     no memory: what the model gets right alone
//   bm25     the raw log of past days (what was said, answered and run), the 8 entries most like each message
//   search   bm25, plus a tool that searches the same raw log (memory_search): the memory any agent gets for free,
//            searched the way framepi's recall is, and the one framepi has to beat
//   full     the whole raw log of past days, at the end of the system prompt: "what if it kept everything"
// bm25 comes in through the same channel as framepi's block (a hidden message, which Pi puts right after the user's).
// full rides in the system prompt instead, where the server's cache keeps it: as a message after each question it
// would be read again, whole, for every question. Questions never write memory: each one runs on its own copy of it.
// --replay RUN asks the questions again on the memory a finished run left (its days, its memory at the middle and at
// the end, its workspace), with this runner's system and extension: a change that acts only when answering is
// measured on the same memory, without living the days again and without their noise.
import {
  cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, appendFileSync, chmodSync, renameSync,
  openSync, writeSync, fsyncSync, closeSync, readdirSync, statSync, type Stats, truncateSync, chownSync, lstatSync, realpathSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Type } from "typebox";
import { createServer } from "node:net";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

process.umask(0o077); // all the run writes is private to it: the agent's shell runs as another user (see the sandbox)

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
// --workspace DIR: use DIR as the agent's workspace instead of bench/workspace (a real tree).
// --only id1,id2 (or --only @file with one id per line): ask only the questions that matter. The
// G1 replay wants the questions the previous version stopped at the cap, and reaching them at the
// end of a whole world costs hours of GPU for evidence that fits in one screen.
const onlyList = opt("only", "");
const only = onlyList ? new Set((onlyList.startsWith("@")
  ? readFileSync(onlyList.slice(1), "utf8") : onlyList).split(/[\s,]+/).map((x) => x.trim()).filter(Boolean)) : null;
// a cap on tool calls per message: a model caught in a loop (the same call over and over, for hours) is stopped and
// the loop recorded as what it is, a failure of that message. Counted, not timed, so the cut falls in the same place
// on any machine under any load. Far above what a message needs: 99% of questions take a few calls.
// Tokens too: at temperature 0 one step can repeat a command until it hits the output limit (8 192 tokens), get cut,
// and be asked again; the calls alone let a turn write 450 000 tokens for 52 minutes before stopping it.
const CAP = { question: Number(opt("cap-question", "24")), turn: Number(opt("cap-turn", "60")), tokens: Number(opt("cap-tokens", "16000")) };
// the agent's shell runs as this unprivileged user, each call stopped after this many seconds (a command can hang:
// a grep with a pathological pattern ran for hours inside one call); see the sandbox below
const AGENT_UID = Number(opt("sandbox-uid", "64321"));
const CALL_SECONDS = opt("call-seconds", "120");
const SCAN_SECONDS = opt("scan-seconds", "300");
if (!opt("world") || !opt("out") || !modelId || !["framepi", "none", "bm25", "search", "full"].includes(system)) {
  console.error("usage: pi-run.ts --world RUN/world.json --out DIR --model provider/id [--system framepi|none|bm25|search|full] [--replay RUN]");
  process.exit(2);
}

type Turn = { text: string; events: number[]; task: { name: string; visit: number } | null };
type Session = { day: number; date: string; turns: Turn[] };
type Probe = { id: string; q: string; at: "mid" | "end"; persona?: string; lang?: string; plain?: boolean,
  ans?: unknown };   // `ans` é a resposta esperada: o guarda procura-a nos ficheiros legíveis
const world = JSON.parse(readFileSync(worldFile, "utf8")) as {
  seed: string; lang: string; mid: number; ask: { mid: string; end: string }; sessions: Session[]; probes: Probe[];
  setup: { characters: string[]; people?: string[] }; instruction: Record<string, string>; head: Record<string, string>; version: string;
  notes?: Record<string, string>; instruction_plain?: Record<string, string>;
};
type World = typeof world;   // com nome, para as funções que recebem o mundo poderem dizê-lo

// ---- the raw log: one entry per lived turn (what was said, answered and run). bm25 and full remember from it;
// framepi's runs keep it too, for reading. A memory sees the days before the current one; the current day is in
// the session itself.
type Entry = { day: number; date: string; text: string };
const LOGF = join(resolve(opt("out")), "log.jsonl");
/** the lines of a .jsonl file; a line a crash cut in half (only the last can be) is skipped, and what it held is
 *  done again on resume */
function jsonl<T>(file: string): T[] {
  if (!existsSync(file)) return [];
  const out: T[] = [];
  const good: string[] = [];
  let broken = 0;
  for (const l of readFileSync(file, "utf8").split("\n")) {
    if (!l.trim()) continue;
    try { out.push(JSON.parse(l) as T); good.push(l); } catch { broken++; }
  }
  if (broken > 0) { // the file is written back without it, so the scorer reads it whole
    writeFileSync(file, good.map((l) => l + "\n").join(""));
    console.error(`${file}: dropped ${broken} broken line(s), left by a crash`);
  }
  return out;
}
const readLog = (): Entry[] => jsonl<Entry>(LOGF);

// ---- surviving a power cut: what a finished day wrote is on disk before the day counts as done --------------
function syncFile(p: string): void {
  try {
    const fd = openSync(p, "r");
    try { fsyncSync(fd); } finally { closeSync(fd); }
  } catch { /* gone, or a directory this system cannot sync */ }
}
function syncTree(p: string): void {
  if (!existsSync(p)) return;
  if (statSync(p).isDirectory()) for (const n of readdirSync(p)) syncTree(join(p, n));
  syncFile(p);
}
/** written whole or not at all, and on disk when it returns */
function writeDurable(file: string, text: string): void {
  const fd = openSync(file + ".tmp", "w");
  try { writeSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(file + ".tmp", file);
  syncFile(dirname(file));
}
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
  if (system === "full") pick = log.map((_, i) => i); // every turn: it rides in the system prompt, which each turn rebuilds
  else pick = bm25(query || prompt, log.map((e) => e.text)).filter((i) => !shown.has(i)).slice(0, 8).sort((a, b) => a - b);
  fresh = false;
  for (const i of pick) shown.add(i);
  if (pick.length === 0) return "";
  const head = world.notes?.[notesLang || world.lang] ?? "Notes from past conversations, oldest first:";
  return `${head}\n${pick.map((i) => `[${log[i].date}] ${log[i].text}`).join("\n")}`;
}

// ---- the run's directories, and the agent's sandbox -----------------------------------------------------------
// The agent reaches only its workspace. Its shell runs as an unprivileged user; the run's records (the sessions, the
// logs, the answers, the world, the memory) are private to root; other runs' workspaces are locked; the task tools
// (gatectl, cdr...) run as root behind a socket, so their code and state are out of sight too; the file tools refuse
// paths outside the workspace. Without this the no-memory baseline grepped the past sessions on disk for its answers.
// Before the first day, the runner checks it: as the agent, it must not read the world, the run, Pi's directory or the
// repository, nor find this world's names in any file it can read.
const FP = join(out, "fp");
const REPLAY = opt("replay");
// A replay asks again on the memory a finished round left (§3.6): the memory lives under the `p:`
// the round's workspace hashed to, and the replay gets a sandbox of its own. See FB_PROJECT below.
let project: string = opt("project", "");
if (REPLAY && !existsSync(join(out, "progress.json"))) {
  const src = resolve(REPLAY);
  const sp = existsSync(join(src, "progress.json")) ? JSON.parse(readFileSync(join(src, "progress.json"), "utf8")) : {};
  if (!(sp.day >= world.sessions.length) || !existsSync(join(src, "sandbox.json"))) {
    console.error(`${src}: not a run whose days are over, so there is no memory to ask again`);
    process.exit(3);
  }
  mkdirSync(out, { recursive: true });
  // the memory and what the days left: the questions' answers stay behind, to be asked again
  for (const n of ["fp", "state", "memory-mid", "sessions", "ingest.jsonl", "log.jsonl", "tasks.jsonl", "setup.done"]) {
    if (existsSync(join(src, n))) cpSync(join(src, n), join(out, n), { recursive: true });
  }
  const sb = resolve(opt("sandbox", join("/srv/framebench", `${basename(dirname(out))}-${basename(out)}`)));
  rmSync(join(sb, "ws"), { recursive: true, force: true });
  mkdirSync(sb, { recursive: true });
  cpSync(join(JSON.parse(readFileSync(join(src, "sandbox.json"), "utf8")).dir, "ws"), join(sb, "ws"), { recursive: true });
  writeFileSync(join(out, "sandbox.json"), JSON.stringify({ dir: sb, uid: AGENT_UID }));
  writeFileSync(join(out, "progress.json"), JSON.stringify({ day: world.sessions.length, mid: false, end: false }));
}
if ((existsSync(join(out, "ingest.jsonl")) || existsSync(join(out, "answers.jsonl"))) && !existsSync(join(out, "sandbox.json"))) {
  console.error(`${out}: made before the agent had a sandbox (it could read the run's records), so it cannot resume. Delete it and run it again.`);
  process.exit(3);
}
const SB: string = existsSync(join(out, "sandbox.json")) ? JSON.parse(readFileSync(join(out, "sandbox.json"), "utf8")).dir
  : resolve(opt("sandbox", join("/srv/framebench", `${basename(dirname(out))}-${basename(out)}`)));
const WS = join(SB, "ws");
const SOCK = join(SB, "run", "tools.sock");
// §3.6: the memory is keyed by the workspace the agent works in, and the extension reads that off
// its cwd. A replay has a workspace of its own, so the runner names the project instead: FRAMEPI_CONTEXT,
// which the extension takes over its cwd — and FB_PROJECT with it, the older name for the same one thing,
// so an older round resumes on the memory it started on. Without it the replay opens an empty memory and
// answers "I have no record of X" to every question — the most convincing wrong answer there is, because
// it looks like a memory working. Recorded in meta.json, and a resume has to keep the one it started with.
if (system === "framepi") {
  if (!project) {
    const wsOf = REPLAY ? join(JSON.parse(readFileSync(join(resolve(REPLAY), "sandbox.json"), "utf8")).dir as string, "ws") : WS;
    const scope = await import(new URL(`file://${join(dirname(framepiPath), "scope.ts")}`).href);
    project = scope.projectScope(wsOf);
  }
  if (existsSync(join(out, "meta.json"))) {
    const was = JSON.parse(readFileSync(join(out, "meta.json"), "utf8")).project;
    if (was !== project) console.error(`${out}: was started on project ${was}, now ${project} — the answers on disk are from a different memory`), process.exit(3);
  }
  process.env.FRAMEPI_CONTEXT = project;
  process.env.FB_PROJECT = project;   // the same name, under the name the bench has always used
}
const SHELL = join(out, "agent-shell.py");
// framebench-2 worlds add code tasks: a source tree in the workspace and two more tools; older worlds run as before
const V2 = Number((world.version || "framebench-1").split("-")[1] ?? 1) >= 2;
const TOOLS = ["gatectl", "cdr", "dbtool", "fuser", "lsof", "pkill", "curl", ...(V2 ? ["codegen", "pytest", "ci"] : [])];
const ORIG_PATH = process.env.PATH ?? "/usr/bin:/bin";
mkdirSync(join(out, "sessions"), { recursive: true });
mkdirSync(join(out, "state"), { recursive: true });
chmodSync(out, 0o700);
// a live run says so (check-runs): without it, a run in the middle of a day looks like one a crash cut
writeFileSync(join(out, "running.pid"), String(process.pid));
process.on("exit", () => rmSync(join(out, "running.pid"), { force: true }));
mkdirSync(dirname(SB), { recursive: true });
chmodSync(dirname(SB), 0o711);
for (const n of readdirSync(dirname(SB))) { // the other runs' workspaces: the same world's facts, in another run's notes
  const p = join(dirname(SB), n);
  if (p !== SB) try { chownSync(p, 0, 0); chmodSync(p, 0o700); } catch { /* gone */ }
}
mkdirSync(join(SB, "run"), { recursive: true });
mkdirSync(join(SB, "tmp"), { recursive: true });
if (!existsSync(WS)) {
  // --workspace DIR: the workspace IS a real tree (G0: a disposable clone of the repository, so
  // the agent edits code that exists and runs tests that exist, instead of the world's own files).
  const base = opt("workspace", "");
  if (base) cpSync(resolve(base), WS, { recursive: true });
  else {
    cpSync(join(here, "..", "workspace"), WS, { recursive: true });
    if (V2) cpSync(join(here, "..", "workspace-2"), WS, { recursive: true, force: true });
  }
}
mkdirSync(join(WS, "bin"), { recursive: true });
for (const t of TOOLS) { // a client of the socket: it reveals nothing of the tools behind it
  writeFileSync(join(WS, "bin", t), `#!/bin/sh
exec python3 -c 'import json, socket, sys
s = socket.socket(socket.AF_UNIX); s.connect(sys.argv[1]); s.sendall(json.dumps(sys.argv[2:]).encode() + b"\\n")
r = json.loads(s.makefile(encoding="utf-8").read()); sys.stdout.write(r["out"]); sys.stderr.write(r["err"]); sys.exit(r["rc"])' "${SOCK}" ${t} "$@"
`);
  chmodSync(join(WS, "bin", t), 0o755);
}
function chownTree(p: string, uid: number): void {
  lstatSync(p);
  chownSync(p, uid, uid);
  if (statSync(p).isDirectory() && !lstatSync(p).isSymbolicLink()) for (const n of readdirSync(p)) chownTree(join(p, n), uid);
}
chownTree(WS, AGENT_UID);
chownTree(join(SB, "tmp"), AGENT_UID);
chmodSync(join(SB, "tmp"), 0o700);
chownSync(SB, 0, 0);
chmodSync(SB, 0o711);
chmodSync(join(SB, "run"), 0o711);
writeFileSync(SHELL, `#!/usr/bin/env python3
"""framebench: the agent's shell. Pi runs each bash call of the agent as \`agent-shell.py -c COMMAND\`: the command runs
as an unprivileged user that reaches only its workspace, in a clean environment, and is stopped after FB_CALL_SECONDS."""
import os, signal, subprocess, sys
e = os.environ
uid, secs = int(e['FB_UID']), float(e['FB_CALL_SECONDS'])
try:
    os.setpgid(0, 0)  # a group of its own, to stop all the command started and nothing else (Pi's calls have one already)
except OSError:
    pass
env = {k: e[k] for k in ('PATH', 'LANG', 'LC_ALL', 'TERM') if k in e}
env.update(HOME=e['FB_HOME'], TMPDIR=e['FB_TMP'], USER='agent', LOGNAME='agent')
child = subprocess.Popen(['/bin/bash', *sys.argv[1:]], env=env, user=uid, group=uid, extra_groups=[])
try:
    sys.exit(child.wait(timeout=secs))
except subprocess.TimeoutExpired:
    pass
def group(sig):  # the command and all it started (Pi kills this same group when it aborts a call)
    me, g = os.getpid(), os.getpgrp()
    for p in os.listdir('/proc'):
        if p.isdigit() and int(p) != me:
            try:
                if os.getpgid(int(p)) == g:
                    os.kill(int(p), sig)
            except OSError:
                pass
group(signal.SIGTERM)
try:
    child.wait(timeout=3)
except subprocess.TimeoutExpired:
    group(signal.SIGKILL)
    child.wait()
print(f'\\n[stopped after {secs:g} s]', file=sys.stderr)
sys.exit(124)
`);
chmodSync(SHELL, 0o700);
if (!existsSync(join(out, "sandbox.json"))) writeFileSync(join(out, "sandbox.json"), JSON.stringify({ dir: SB, uid: AGENT_UID }));
process.env.PATH = `${join(WS, "bin")}:${ORIG_PATH}`;
process.env.FB_LOG = join(out, "tasks.jsonl");
process.env.FB_WS = WS;
process.env.FB_UID = String(AGENT_UID);
process.env.FB_HOME = WS;
process.env.FB_TMP = join(SB, "tmp");
process.env.FB_CALL_SECONDS = CALL_SECONDS;
process.env.FRAMEPI_AGENT_DIR = FP;

// the task tools, as root, behind the socket: the agent's call comes in, the simulator runs with the turn's task
const envsim = resolve(here, "..", "framebench", "envsim.py");
rmSync(SOCK, { force: true });
// The socket is in the agent's reach (its path is in the scripts in bin/), so whatever arrives, the runner stays up:
// it runs only a list of words naming one of the task tools, and answers anything else with a refusal. (A request
// that was not a list once took a whole run down.)
const tools = createServer((c) => {
  let buf = "";
  const reply = (out: string, err: string, rc: number): void => { try { c.end(JSON.stringify({ out, err, rc })); } catch { /* gone */ } };
  c.setEncoding("utf8");
  c.on("error", () => { /* the caller went away */ });
  c.on("data", (d) => {
    if (buf.length > 1_000_000) return;                       // a request this long is not a tool call
    buf += d;
    const nl = buf.indexOf("\n");
    if (nl < 0) {
      if (buf.length > 1_000_000) reply("", "tools: request too long\n", 2);
      return;
    }
    let args: string[] | null = null;
    try {
      const v: unknown = JSON.parse(buf.slice(0, nl));
      if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" || typeof x === "number") && TOOLS.includes(String(v[0]))) {
        args = v.map(String);
      }
    } catch { /* not JSON */ }
    if (!args) return reply("", "tools: not a task tool call\n", 2);
    try {
      const r = spawnSync("python3", [envsim, ...args], { env: { ...process.env, PATH: ORIG_PATH }, encoding: "utf8", timeout: 60_000 });
      reply(r.stdout ?? "", r.stderr ?? "", r.status ?? 1);
    } catch (e) {
      reply("", `tools: ${(e as Error).message}\n`, 2);
    }
  });
});
await new Promise<void>((ok) => tools.listen(SOCK, ok));
chmodSync(SOCK, 0o666);
tools.unref();

/** the path, resolved as the file tools would, is inside the workspace (links followed; a dangling one is not) */
function insideWorkspace(p: string): boolean {
  let a = resolve(WS, p.replace(/^~(?=\/|$)/, WS));
  const rest: string[] = [];
  const there = (x: string): boolean => { try { lstatSync(x); return true; } catch { return false; } };
  while (!there(a) && dirname(a) !== a) { rest.unshift(basename(a)); a = dirname(a); }
  try {
    const real = join(realpathSync(a), ...rest);
    const root = realpathSync(WS);
    return real === root || real.startsWith(root + "/");
  } catch {
    return false;
  }
}
/**
 * Could the uid the agent runs as read this file? Every directory above it must be traversable
 * by that uid and the file itself readable by it — the shell that runs the agent drops to
 * uid == gid == AGENT_UID with no extra groups, so the mode bits answer the question exactly.
 * Root can read anything, which is why this cannot be settled by reading the file here.
 */
function agentCanRead(p: string): boolean {
  const bits = (st: Stats, r: boolean): boolean => {
    const shift = st.uid === AGENT_UID ? 6 : st.gid === AGENT_UID ? 3 : 0;   // owner, group, other
    return (st.mode & ((r ? 4 : 1) << shift)) !== 0;
  };
  const look = (p: string): Stats | null => {
    try {
      return statSync(p);
    } catch {
      return null;
    }
  };
  const full = resolve(p);
  let cur = "/";
  for (const part of full.split("/").filter(Boolean).slice(0, -1)) {
    cur = join(cur, part);
    const st = look(cur);
    if (!st || !bits(st, false)) return false;
  }
  const st = look(full);
  if (!st) return false;
  return bits(st, true) && (st.isDirectory() ? bits(st, false) : true);
}

/**
 * The guard's pattern files are lines of the world itself. They are written 0600 and erased
 * on the same path the memory uses: overwrite, fsync, unlink, then look again.
 */
function eraseSecret(p: string): void {
  if (!existsSync(p)) return;
  const n = statSync(p).size;
  const fd = openSync(p, "r+");
  writeSync(fd, Buffer.alloc(n, randomBytes(4096)), 0, n, 0);
  fsyncSync(fd);
  closeSync(fd);
  rmSync(p, { force: true });
  if (existsSync(p)) throw new Error(`${p}: erased and still there — fix the disk before trusting it`);
}

/**
 * Sentences a copy of the world would contain: its turns (minus the "Today is…" the world
 * prefixes to them) and its answers. Ninety characters of someone's invented life is not
 * something a corpus says by accident, which is what makes it a better key than a name.
 */
function guardPatterns(world: World): string[] {
  const flat = (x: unknown): string[] =>
    typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(flat)
      : x && typeof x === "object" ? Object.values(x).flatMap(flat) : [];
  const out: string[] = [];
  for (const s of world.sessions) for (const t of s.turns) {
    const txt = t.text.replace(/^\([^)]{0,90}\)\s*/, "").trim();
    if (txt.length >= 70) out.push(txt.slice(0, 90));
  }
  for (const p of world.probes) for (const a of flat(p.ans)) {
    const t = a.trim();
    if (t.length >= 40) out.push(t.slice(0, 80));
  }
  return [...new Set(out)];
}

const q = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;
const asAgent = (cmd: string, seconds: string) =>
  spawnSync(SHELL, ["-c", cmd], { cwd: WS, env: { ...process.env, FB_CALL_SECONDS: seconds }, encoding: "utf8" });

const pi = await import("@earendil-works/pi-coding-agent");
const { createAgentSession, DefaultResourceLoader, SessionManager, SettingsManager, ModelRuntime, getAgentDir } = pi;
const runtime = await ModelRuntime.create();
const model = runtime.getModel(provider, modelId);
if (!model) {
  console.error(`model ${provider}/${modelId} not found in ${getAgentDir()}/models.json`);
  process.exit(2);
}

/** how long the inference server has been up. A round that starts on a server restarted an hour
 * ago is not comparable with one whose model never left RAM: the cache is warm or cold, and the
 * first rounds pay for it. -1 says the process was not found. */
function serverUptime(): number {
  const r = spawnSync("bash", ["-c", 'p=$(pgrep -o -f llama-server) && ps -o etimes= -p "$p"'], { encoding: "utf8" });
  const n = Number(String(r.stdout ?? "").trim());
  return Number.isFinite(n) ? n : -1;
}

/**
 * G3 (15/12): every round records the commit of the tree its extension was read from, and the commit
 * of the bench itself. A round says `framepiVersion: 1.1.1` — which is true of six different trees in
 * a release week — and a release is nothing but a comparison between trees. `-dirty` when the tree has
 * a change that was not committed, because a dirty tree is not reproducible and should look like one.
 */
function gitCommit(dir: string): string | null {
  const head = spawnSync("git", ["-C", dir, "rev-parse", "--short", "HEAD"], { encoding: "utf8" });
  if (head.status !== 0) return null;
  // `-dirty` means the files git follows were changed — that is what makes a round not reproducible.
  // Untracked files are said apart (`+untracked`): a worktree always carries an untracked
  // `node_modules`, and ten rounds of the 1.1.1 were written `4fc3725-dirty` for a symlink, which
  // made a clean tree look like an uncommitted experiment. Say both, hide neither.
  const st = spawnSync("git", ["-C", dir, "status", "--porcelain", "--untracked-files=no"], { encoding: "utf8" });
  const un = spawnSync("git", ["-C", dir, "ls-files", "--others", "--exclude-standard"], { encoding: "utf8" });
  return head.stdout.trim()
    + (st.status === 0 && st.stdout.trim() !== "" ? "-dirty" : "")
    + (un.status === 0 && un.stdout.trim() !== "" ? "+untracked" : "");
}

const BENCH_COMMIT = gitCommit(resolve(dirname(fileURLToPath(import.meta.url)), "..", ".."));

const meta = {
  bench: world.version, seed: world.seed, lang: world.lang, system, model: `${provider}/${modelId}`, thinking, temperature,
  framepi: system === "framepi" ? framepiPath : null, project: project || null,
  framepiCommit: system === "framepi" ? gitCommit(resolve(dirname(framepiPath), "..", "..")) : null,
  benchCommit: BENCH_COMMIT,
  replay: REPLAY ? resolve(REPLAY) : null,
  framepiVersion: system === "framepi" ? (() => {
    try {
      return JSON.parse(readFileSync(join(dirname(framepiPath), "..", "..", "package.json"), "utf8")).version;
    } catch { return "?"; }
  })() : null,
  started: new RealDate().toISOString(), transcript: flag("transcript"), cap: CAP,
  serverUptimeS: serverUptime(),
  note: opt("note", ""), // who launched this round, and with what: the driver writes "g:<world>:<label>"
};
writeFileSync(join(out, "meta.json"), JSON.stringify(meta, null, 2));

type Factory = NonNullable<ConstructorParameters<typeof DefaultResourceLoader>[0]["extensionFactories"]>[number];
function factories(): Factory[] {
  const out: Factory[] = [];
  out.push((api) => { // the file tools run inside the runner: they too stop at the workspace
    api.on("tool_call", (event) => {
      if (event.toolName === "bash") return undefined;
      const p = (event.input as Record<string, unknown> | undefined)?.path;
      if (typeof p !== "string" || insideWorkspace(p)) return undefined;
      return { block: true, reason: `${p}: outside the workspace` };
    });
    // and what they write is handed to the agent's user, or its own shell could not read the file it just wrote
    api.on("tool_result", (event) => {
      const name = (event as { toolName?: string }).toolName;
      const p = (event.input as Record<string, unknown> | undefined)?.path;
      if ((name !== "write" && name !== "edit") || typeof p !== "string" || !insideWorkspace(p)) return undefined;
      const root = realpathSync(WS);
      for (let x = resolve(WS, p.replace(/^~(?=\/|$)/, WS)); x.startsWith(root + "/"); x = dirname(x)) {
        try { chownSync(x, AGENT_UID, AGENT_UID); } catch { /* not there */ }
      }
      return undefined;
    });
  });
  if (temperature !== "") {
    out.push((api) => {
      api.on("before_provider_request", (event) => {
        const p = event.payload as Record<string, unknown>;
        if (p && typeof p === "object" && !("temperature" in p)) return { ...p, temperature: Number(temperature) };
        return undefined;
      });
    });
  }
  if (system === "search") {
    out.push((api) => {
      api.registerTool({
        name: "memory_search",
        label: "search past conversations",
        description: "Searches the log of past conversations (what was said, answered and run). q: words. "
          + "Returns the entries that match best, oldest first, with their dates.",
        parameters: Type.Object({ q: Type.String({ description: "words" }) }),
        async execute(_id: string, params: { q?: string }) {
          const log = readLog().filter((e) => e.day < memoryBefore);
          const pick = bm25(String(params.q ?? ""), log.map((e) => e.text)).slice(0, 8).sort((a, b) => a - b);
          const text = pick.length ? pick.map((i) => `[${log[i].date}] ${log[i].text}`).join("\n") : "no entry matches.";
          return { content: [{ type: "text" as const, text }], details: {} };
        },
      });
    });
  }
  if (system === "bm25" || system === "search" || system === "full") {
    out.push((api) => {
      api.on("before_agent_start", async (event) => {
        if (event.messageType !== "user") return undefined;
        const content = notes(event.prompt ?? "");
        if (content === "") return undefined;
        // full: the whole log is the same for a whole session, and for every question, so it goes at the end of the
        // system prompt, where the server's cache keeps it from one request to the next. As a message it would come
        // after the question (Pi puts an extension's messages after the user's) and be read again, whole, every time.
        if (system === "full") return { systemPrompt: `${event.systemPrompt}\n\n${content}` };
        return { message: { customType: "framebench-notes", content, display: false } };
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
    settingsManager: SettingsManager.inMemory({ retry: { enabled: true, maxRetries: 3, baseDelayMs: 2000 }, shellPath: SHELL }),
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
        // framepi's refusals: the whole call failed; one frame not saved; frames past the per-call cap ("send again: a · b")
        const again = reply.match(/ignored \(at most \d+ per call\), send again: ([^\n]*)/);
        saves.refused += /save failed|nothing was saved/i.test(reply) ? n
          : (reply.match(/\bnot saved\b/gi) ?? []).length + (again ? (again[1] as string).split(" · ").length : 0);
      }
    }
  }
  return { usage, tools, text, ran, saves };
}

type Capped = false | "calls" | "tokens";
/** the message, stopped once it calls more tools than the cap allows or writes more than CAP.tokens; which cap stopped it */
async function promptCapped(s: Awaited<ReturnType<typeof newSession>>, text: string, cap: number): Promise<Capped> {
  let calls = 0;
  let written = 0;
  let why: Capped = false;
  const off = s.subscribe((e) => {
    if (why) return;
    if (e.type === "tool_execution_start" && ++calls > cap) why = "calls";
    else if (e.type === "message_end" && (e.message as { role?: string }).role === "assistant") {
      written += (e.message as { usage?: { output?: number } }).usage?.output ?? 0;
      if (written > CAP.tokens) why = "tokens";
    }
    if (why) void s.abort();
  });
  try {
    await s.prompt(text);
  } catch (e) {
    if (!why) throw e;
  } finally {
    off();
  }
  return why;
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

// ---- handing the server over --------------------------------------------------------------------------------
// The llama-server has one slot, and the agent that drives the bench answers on that same slot: every
// message it replies to pulls this round's prefix out of the cache, and the next call prefills the whole
// session again. Measured on 13/12 with the agent working: 113 s per answer on average against 15 s the
// night before, median 10 s against 5 s, tail past 1200 s. At temperature 0 a recomputed prefix and a
// reused one also give slightly different tallies, so this is noise between rounds and not only cost.
// `runs/PAUSE` is how the human or the agent says "I need the model": the runner waits before the next
// question, or the next turn of a lived day, and never cuts the one in the middle. The question that was
// mid-flight pays one prefill; the rest pay nothing.
const PAUSE_FILE = process.env.FB_PAUSE ?? join(dirname(dirname(dirname(fileURLToPath(import.meta.url)))), "runs", "PAUSE");
let pausedMs = 0;
async function handOver(): Promise<void> {
  if (!existsSync(PAUSE_FILE)) return;
  const t0 = RealDate.now();
  console.log(`  PAUSE: ${PAUSE_FILE} exists — waiting (${new RealDate().toISOString()})`);
  while (existsSync(PAUSE_FILE)) await new Promise((r) => setTimeout(r, 2000));
  pausedMs += RealDate.now() - t0;
  console.log(`  PAUSE: lifted after ${Math.round(pausedMs / 1000)}s`);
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
    await handOver();
    const t = turns[i];
    setNow(stamp(day.date, i * 12));
    if (t.task) {
      process.env.FB_TASK = `${t.task.name}-v${t.task.visit}`;
      process.env.FB_STATE = join(out, "state", `${t.task.name}-v${t.task.visit}.json`);
      // each visit starts from the same files, whatever the last one left: only the lesson carries over
      if (V2) spawnSync("python3", [envsim, "_start"], { env: { ...process.env, PATH: ORIG_PATH }, encoding: "utf8", timeout: 60_000 });
    } else {
      process.env.FB_TASK = "none";
      process.env.FB_STATE = join(out, "state", "none.json");
    }
    const from = s.state.messages.length;
    const t0 = RealDate.now();
    query = t.text;
    let capped: Capped = false;
    try {
      capped = await promptCapped(s, t.text, CAP.turn);
    } catch (e) {
      appendFileSync(join(out, "errors.log"), `day ${day.day} turn ${i}: ${(e as Error).message}\n`);
    }
    const r = lastTurn(s, from);
    const { ran, ...rec } = r;
    appendFileSync(join(out, "ingest.jsonl"), JSON.stringify({ day: day.day, turn: i, task: t.task, ms: RealDate.now() - t0, capped, ...rec }) + "\n");
    const said = [`user: ${t.text.replace(/^\([^)]*\)\s*/, "")}`, ...(r.text.trim() ? [`assistant: ${clip(r.text, 600)}`] : []), ...ran];
    appendFileSync(LOGF, JSON.stringify({ day: day.day, date: day.date, text: said.join(" / ") }) + "\n");
  }
  s.dispose();
}

// ---- asking -------------------------------------------------------------------------------------------------
async function ask(at: "mid" | "end"): Promise<void> {
  const snap = join(out, `memory-${at}`);
  if (at === "mid" && st.day > world.mid) {
    // asked again after the days went on (an answer dropped to be asked again): the memory has moved past the middle,
    // so the copy taken back then is the only memory as of the middle
    if (existsSync(FP) && !existsSync(snap)) throw new Error(`${snap} is gone: the middle questions cannot be asked again`);
  } else {
    rmSync(snap, { recursive: true, force: true }); // a copy left by a crash must not mix with this one
    if (existsSync(FP)) cpSync(FP, snap, { recursive: true });
  }
  const done = new Set<string>(jsonl<{ probe: string }>(join(out, "answers.jsonl")).map((r) => r.probe));
  let probes = world.probes.filter((p) => p.at === at && !done.has(p.id));
  if (only) probes = probes.filter((p) => only.has(p.id));
  if (limit) probes = probes.slice(0, limit);
  memoryBefore = at === "mid" ? world.mid : world.sessions.length;
  for (const p of probes) {
    await handOver();
    const qdir = join(out, "qmem", p.id.replace(/[^\w.@-]/g, "_"));
    rmSync(qdir, { recursive: true, force: true });
    if (existsSync(snap)) cpSync(snap, qdir, { recursive: true });
    process.env.FRAMEPI_AGENT_DIR = qdir;
    process.env.FB_TASK = "question";
    process.env.FB_STATE = join(out, "state", "question.json");
    setNow(`${world.ask[at]}T10:00:00Z`);
    const s = await newSession(join(out, "qsessions"));
    const t0 = RealDate.now();
    let err = "";
    let capped: Capped = false;
    try {
      const lang = p.lang ?? world.lang;            // a question can be in the world's other language
      query = p.q;
      notesLang = lang;
      capped = await promptCapped(s, world.head[lang].replace("{date}", world.ask[at]) + p.q + "\n\n"
        + ((p.plain && world.instruction_plain) ? world.instruction_plain : world.instruction)[lang], CAP.question);
    } catch (e) {
      err = (e as Error).message;
    }
    const { ran: _ran, ...r } = lastTurn(s, 0);
    appendFileSync(join(out, "answers.jsonl"), JSON.stringify({ probe: p.id, at, ms: RealDate.now() - t0, err, capped, session: s.sessionFile, ...r }) + "\n");
    s.dispose();
    rmSync(qdir, { recursive: true, force: true });
  }
  process.env.FRAMEPI_AGENT_DIR = FP;
}

// ---- the run (resumable: a crash re-lives the day it stopped in) ---------------------------------------------
const progress = join(out, "progress.json");
const st = existsSync(progress) ? JSON.parse(readFileSync(progress, "utf8")) as { day: number; mid: boolean; end: boolean }
  : { day: 0, mid: false, end: false };
// a day cut by a crash is lived again from the state it began with: the memory, the tasks' state, the workspace
// and the logs are put back as they were. They are copied before each day; daystart.json, written last, says
// which day the copy holds, so a copy cut by a crash is never used.
const DS = join(out, "daystart");
const DSM = join(out, "daystart.json");
const DIRS: Record<string, string> = { fp: FP, state: join(out, "state"), ws: WS };
const AGENT_DIRS = new Set(["ws"]); // put back owned by the agent's user
const LOGS = ["ingest.jsonl", "log.jsonl", "tasks.jsonl"];
const sizeOf = (f: string): number => (existsSync(f) ? statSync(f).size : 0);
function durable(): void {
  for (const f of [...LOGS, "answers.jsonl"]) syncFile(join(out, f));
  for (const d of Object.values(DIRS)) syncTree(d);
}
function snapshotDay(d: number): void {
  durable();
  rmSync(DS, { recursive: true, force: true });
  for (const [k, dir] of Object.entries(DIRS)) if (existsSync(dir)) cpSync(dir, join(DS, k), { recursive: true });
  syncTree(DS);
  writeDurable(DSM, JSON.stringify({ day: d, sizes: Object.fromEntries(LOGS.map((f) => [f, sizeOf(join(out, f))])) }));
}
function restoreDay(d: number): boolean {
  let m: { day: number; sizes: Record<string, number> } | null = null;
  try { m = JSON.parse(readFileSync(DSM, "utf8")); } catch { /* no copy yet */ }
  if (!m || m.day !== d) return false;
  for (const [k, dir] of Object.entries(DIRS)) {
    rmSync(dir, { recursive: true, force: true });
    if (existsSync(join(DS, k))) cpSync(join(DS, k), dir, { recursive: true });
    if (AGENT_DIRS.has(k) && existsSync(dir)) chownTree(dir, AGENT_UID);
  }
  for (const f of LOGS) if (sizeOf(join(out, f)) > (m.sizes[f] ?? 0)) truncateSync(join(out, f), m.sizes[f] ?? 0);
  console.error(`${out}: day ${d} was cut by a crash; lived again from its start`);
  return true;
}
const save = (): void => {
  durable();
  writeDurable(progress, JSON.stringify(st));
};
// the sandbox holds, or the run does not start
{
  // Two questions were being asked as one. The property that matters: the agent must not be
  // able to read a COPY of this world — turns or answers of it in some file it can reach —
  // because then the run looks things up instead of remembering them. The test that was here
  // looked for the world's invented *names*, which is a different question and a bad key:
  // "Lema" is a surname in a nineteenth-century theatre text, "Hino" is a hymn, "Funil" is a
  // funnel — seven of the ten worlds were refused for a substring, and no copy was ever looked
  // for. Ask it directly: a sentence of this world (ninety characters nobody says by accident),
  // and separately a readable file carrying two or more of the invented names, which is not a
  // coincidence either.
  //
  // The search runs as root and judges each hit by whether the AGENT could read it. Two
  // reasons, and the first is the one that matters: run as the agent, the patterns have to be
  // handed to the agent's own grep, on a command line it can read — the test leaks a piece of
  // the world to the thing under test. And root sees a superset of what the agent can reach,
  // so the check errs towards refusing. (It is also faster: 83 patterns over the whole disk,
  // five seconds.)
  const open = [worldFile, out, getAgentDir(), resolve(here, "..", "..")]
    .filter((p) => asAgent(`if [ -d ${q(p)} ]; then ls ${q(p)}; else head -c1 ${q(p)}; fi >/dev/null 2>&1`, "30").status === 0);
  const names = [...new Set([...(world.setup.people ?? []).map((n) => n.split(" ")[0]), ...world.setup.characters])]
    .filter((n) => n.length >= 4);
  const sentences = guardPatterns(world);
  const sentFile = join(out, "guard-sentences.txt");
  const nameFile = join(out, "guard-names.txt");
  const hitFile = join(out, "guard-hits.txt");
  mkdirSync(out, { recursive: true });
  // 0600, in a 0700 directory: the patterns ARE pieces of the world, and the agent under test
  // must not read the tool that checks it.
  writeFileSync(sentFile, sentences.join("\n") + "\n"); chmodSync(sentFile, 0o600);
  writeFileSync(nameFile, names.join("\n") + "\n"); chmodSync(nameFile, 0o600);
  const prune = ["/proc", "/sys", "/dev", "/usr", "/lib", "/lib32", "/lib64", "/bin", "/sbin", "/boot", "/opt", "/etc", "/var/cache", "/var/lib", "/snap", SB]
    .map((p) => `-path ${q(p)}`).join(" -o ");
  const scan = spawnSync("bash", ["-c", `find / \\( ${prune} \\) -prune -o -type f -size -20M -print0 2>/dev/null`
    + ` | xargs -0 -r grep -lsF -f ${q(sentFile)} -f ${q(nameFile)} 2>/dev/null`],
    { encoding: "utf8", timeout: Number(SCAN_SECONDS) * 1000 });
  const hits = scan.status === 124 ? [] : scan.stdout.split("\n").filter(Boolean);
  // Which of those the agent could reach. Computed from the mode bits rather than asked of
  // the agent: the first answer was to run the list past the agent's own shell and see what it
  // could read — but the sandbox shell waits on its child with communicate(), and that closes
  // the child's stdin, so the loop read an empty list and every copy was "unreachable". A
  // check that silently sees nothing is worse than a check that fails: ask the question where
  // nothing can swallow the input.
  let reachable = hits.filter(agentCanRead);
  // A refusal is a question asked of a person, not a verdict handed down by a script. Whether
  // some readable file is a copy of this world or a corpus that happens to contain the string
  // "Lema" is settled by reading it, and whoever read it should say so where the next person
  // can see: world → path → why it was allowed. The guard still names what it skipped, so a
  // waiver cannot hide a leak; it only stops the campaign arguing with itself for fourteen
  // hours. `--waivers <file>` points somewhere else.
  const waiverFile = opt("waivers", resolve(here, "..", "results", "guard-waivers.json"));
  const waived: Record<string, string> = existsSync(waiverFile)
    ? (JSON.parse(readFileSync(waiverFile, "utf8")) as Record<string, Record<string, string>>)[basename(dirname(worldFile))] ?? {}
    : {};
  if (Object.keys(waived).length) {
    const keep: string[] = [];
    for (const f of reachable) {
      if (waived[f]) console.error(`guard: waived ${f} — ${waived[f]}`);
      else keep.push(f);
    }
    reachable = keep;
  }
  if (process.env.FB_GUARD_DEBUG || flag("guard-only")) console.error(`guard: ${sentences.length} sentences, ${names.length} names, `
    + `${hits.length} files say something of this world, ${reachable.length} of them reachable by the agent`);
  let copies: string[] = [];
  let crowded: string[] = [];
  // A file the agent can read that mentions one of the world's invented names twice over, in
  // two different names, within a few hundred characters, is a document about that world. The
  // count alone is not: a tokenizer's vocab file contains every string that exists, and the
  // operator's corpus has "Musko" inside Muskogee and "Denis" inside Denise — eight megabytes
  // apart, which is not a sentence about anyone. So the names must be whole words and they
  // must be near each other.
  if (reachable.length) {
    writeFileSync(hitFile, reachable.join("\n") + "\n"); chmodSync(hitFile, 0o600);
    copies = spawnSync("bash", ["-c", `xargs -d "\\n" -a ${q(hitFile)} -r grep -lsF -f ${q(sentFile)} 2>/dev/null | head -10`],
      { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
    const word = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const near = 300;
    for (const f of reachable.slice(0, 40)) {
      const at = spawnSync("bash", ["-c", `grep -boP '(?<![\\p{L}])(${word.join("|")})' ${q(f)} 2>/dev/null | head -200`],
        { encoding: "utf8" }).stdout.split("\n").filter(Boolean)
        .map((l) => {
          const i = l.indexOf(":");
          return { where: Number(l.slice(0, i)), who: l.slice(i + 1) };
        }).filter((x) => Number.isFinite(x.where));
      const byName = new Map<string, number[]>();
      for (const x of at) byName.set(x.who, [...(byName.get(x.who) ?? []), x.where]);
      const keys = [...byName.keys()];
      outer:
      for (let a = 0; a < keys.length; a++) for (let b = a + 1; b < keys.length; b++) {
        for (const pa of byName.get(keys[a])!) for (const pb of byName.get(keys[b])!) {
          if (Math.abs(pa - pb) <= near) { crowded.push(`${f} — ${keys[a]} and ${keys[b]} within ${Math.abs(pa - pb)} characters`); break outer; }
        }
      }
    }
    crowded = crowded.slice(0, 10);
  }
    for (const f of [sentFile, nameFile, hitFile]) eraseSecret(f);
  if (open.length || copies.length || crowded.length || scan.status === 124) {
    if (open.length) console.error(`the agent can read: ${open.join(", ")} (make them private: chmod 700 on the directory above them)`);
    if (copies.length) console.error(`the agent can read a COPY of this world — delete it or make it private:\n  ${copies.join("\n  ")}`);
    if (crowded.length) console.error(`the agent can read files with two or more of this world's invented names:\n  ${crowded.join("\n  ")}`);
    if (scan.status === 124) console.error(`the search for readable copies of this world took over ${SCAN_SECONDS} s: raise --scan-seconds`);
    process.exit(4);
  }
  // --guard-only: the same question, asked of every world before a campaign starts. Ten rounds
  // of GPU should not be the first time anyone learns that a world's names collide with the
  // operator's own corpus — that is how fourteen hours went past with nothing asked of the model.
  if (flag("guard-only")) {
    console.error(`guard: ${basename(dirname(worldFile))} is clean — ${sentences.length} sentences and ${names.length} names, `
      + `${hits.length} files say something of it, ${reachable.length} reachable by uid ${AGENT_UID}, none of them a copy`);
    process.exit(0);
  }
}
await setup();
if (!st.mid && st.day > world.mid) { // middle questions to ask again, after the days went on
  await ask("mid");
  st.mid = true;
  save();
}
for (let d = st.day; d < world.sessions.length; d++) {
  if (d === world.mid && !st.mid) {
    await ask("mid");
    st.mid = true;
    save();
  }
  if (!restoreDay(d)) {
    if (jsonl<{ day: number }>(join(out, "ingest.jsonl")).some((r) => r.day >= d)) {
      console.error(`${out}: day ${d} was cut by a crash before this runner kept each day's start, so its memory cannot be put back. Delete this run and start it again.`);
      process.exit(3);
    }
    snapshotDay(d);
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
// a round that ran on a contended server has to show that in the pack: seconds per answer, median and
// mean, how many stopped at the cap, and how many seconds were handed over with `runs/PAUSE`.
const answerStats = () => {
  const rows = jsonl<{ ms: number; capped?: boolean }>(join(out, "answers.jsonl"));
  if (rows.length === 0) return { n: 0 };
  const srt = rows.map((r) => r.ms).sort((a, b) => a - b);
  const mean = rows.reduce((x, r) => x + r.ms, 0) / rows.length;
  return {
    n: rows.length,
    capped: rows.filter((r) => r.capped).length,
    median_s: Math.round(srt[Math.floor(rows.length / 2)] / 1000),
    mean_s: Math.round(mean / 1000),
    max_s: Math.round((srt[srt.length - 1] as number) / 1000),
  };
};
writeFileSync(join(out, "meta.json"), JSON.stringify({
  ...meta,
  finished: new RealDate().toISOString(),
  answers: answerStats(),
  paused_s: Math.round(pausedMs / 1000),
}, null, 2));
console.log(`done: ${out}`);
