// framepi as a Pi extension (§7). The factory only registers; the database opens lazily; every hook
// fails open: Pi goes on, the tools answer the unavailable text (spec §7.8).
import { type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Type } from "typebox";
import { C, CPI } from "../core/config.ts";
import { Ledger } from "../core/ledger.ts";
import { Gate, isExternal, LOCAL_TOOLS } from "../core/gate.ts";
import { Index } from "../core/index.ts";
import { View } from "../core/view.ts";
import { Memory } from "../core/memory.ts";
import { Recall } from "../core/recall.ts";
import { checkText, contextsLine, derive, errorFocus, learningChecks, requestFocus } from "../core/trail.ts";
import { framepiOf, lastId, textOf, trailOf } from "./entries.ts";
import { HELD_HEAD, PROTOCOL, RECALL_DESCRIPTION, RECALL_MESSAGE, REMEMBER_DESCRIPTION, UNAVAILABLE } from "./protocol.ts";
import { FrameError, parseItem } from "../core/frames.ts";
import { relaxedParse } from "../core/lenient.ts";
import { agentDir, dbPath, gitRoot, prepareFile, projectScope, settleFileMode, strayDb, strayMove } from "./scope.ts";

type Core = { l: Ledger; gate: Gate; index: Index; view: View; mem: Memory; rec: Recall };
type Held = [string, string][];
type RunState = {
  user: string;
  origin: string;
  commands: string[];
  calledExternal: boolean;
  rulesInUse: number[];
  calls: number;
  savedCount: number;
  savedNow: boolean;
  learned: boolean;
  failedLast: boolean;
  failedThenOk: boolean;
  errors: number;
  asked: Set<string>;
  healed: Set<number>;
  /** the search budget of this request: calls of `framepi_recall`, what they showed, and whether the
   * closing has been given. `found` is the same Map the core mutates. */
  recalls: number;
  found: Map<number, { n: number; last: number }>;
  closed: boolean;
};

const newRun = (): RunState => ({
  user: "",
  origin: "interactive",
  commands: [],
  calledExternal: false,
  rulesInUse: [],
  calls: 0,
  savedCount: 0,
  savedNow: false,
  learned: false,
  failedLast: false,
  failedThenOk: false,
  errors: 0,
  asked: new Set(),
  healed: new Set(),
  recalls: 0,
  found: new Map(),
  closed: false,
});

/** §7.8: configuration, and nothing else. */
type Config = { localTools: string[]; checks: boolean; errorMemory: boolean };
// the same list the gate reads when a config file gives none: two copies is how "local" comes to
// mean one thing to the gate and another to the screen that shows the setting.
/** the screen quotes the beginning of the request, never all of it: the line exists to say which
 * run this is, and a long request would turn the screen into a wall of text. */
const SCREEN_REQUEST_CHARS = 60;
/** the version the screen quotes, read from `package.json` rather than written here: a copy in
 * the code is how the screen went on saying one version while the tree said the next. */
const PKG_VERSION = (() => {
  try {
    return String(JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf-8")).version);
  } catch {
    return "unknown";
  }
})();
/** the version of `details` a reader sees: the reference's number, and what the runner and the
 * tests read. A new field is still `v: 10`; a changed meaning is a different number. */
const DETAILS_V = 10;

const DEFAULTS: Config = { localTools: [...LOCAL_TOOLS], checks: true, errorMemory: true };

/**
 * §7.8: the settings live in `<agentDir>/framepi/config.json`, read once when the extension opens.
 * The screen lists them, so a machine with no way to change one shows options that are not
 * options. No file is the normal case and is not complained about; a file that cannot be read or
 * parsed falls back to the defaults and says why, because silence reads as a config that was
 * ignored rather than a config that was broken.
 */
function readConfigFile(dir = agentDir()): [Config, string] {
  const path = join(dir, "framepi", "config.json");
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (e) {
    return [{ ...DEFAULTS }, (e as { code?: string }).code === "ENOENT" ? "" : `${path}: ${(e as Error).message}`];
  }
  try {
    return [readConfig(JSON.parse(raw)), ""];
  } catch (e) {
    return [{ ...DEFAULTS }, `${path} is not JSON: ${(e as Error).message}`];
  }
}

function readConfig(json?: unknown): Config {
  if (typeof json !== "object" || json === null) return { ...DEFAULTS };
  const o = json as Record<string, unknown>;
  const list = Array.isArray(o.localTools) && o.localTools.every((x) => typeof x === "string") ? (o.localTools as string[]) : DEFAULTS.localTools;
  return { localTools: list, checks: typeof o.checks === "boolean" ? o.checks : DEFAULTS.checks, errorMemory: typeof o.errorMemory === "boolean" ? o.errorMemory : DEFAULTS.errorMemory };
}

const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : String(x ?? ""))).filter((x) => x !== "") : typeof v === "string" && v !== "" ? [v] : [];

const wire = (l: Ledger): Core => {
  const index = new Index(l);
  const view = new View(l, index);
  const gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
  return { l, gate, index, view, mem, rec };
};

const RetireParam = Type.Array(Type.String(), { description: 'ids to retire, with their branches: "#12", "12" or 12' });
const InParam = Type.Array(Type.String(), { description: "a context this one writes, or a list of them, by label" });

export default function framepi(pi: ExtensionAPI): void {
  const [cfg, configWhy] = readConfigFile();
  let core: Core | null = null;
  let file = "";
  let failure = "";
  let project = "";
  let session = "";
  let mindsLine = ""; // the last line of the protocol: which minds are here (constant for a context)
  let cache: { key: string; seen: string[]; inContext: string[]; tainted: boolean } | null = null;
  let cycle = "";
  let fullAsked = false;
  const held = new Map<string, Held>();
  const sinceSave = new Map<string, number>();
  let run = newRun();

  const open = (): Core | null => {
    if (core) return core;
    try {
      file = dbPath(agentDir());
      prepareFile(file);
      const l = new Ledger(file);
      settleFileMode();
      l.project = project;
      core = wire(l);
      return core;
    } catch (e) {
      failure = e instanceof Error ? e.message : String(e);
      return null;
    }
  };

  const derived = (ctx: ExtensionContext) => {
    const entries = ctx.sessionManager.getBranch();
    const key = lastId(entries);
    if (!cache || cache.key !== key) {
      const [seen, inContext, tainted] = derive(trailOf(entries), null);
      cache = { key, seen: [...seen], inContext: [...inContext], tainted };
    }
    return cache;
  };

  /** §7.5: every core call gets the run as it is now. */
  const applyRun = (k: Core, ctx: ExtensionContext): { inContext: string[]; tainted: boolean } => {
    const d = derived(ctx);
    const l = k.l;
    const tainted = run.calledExternal || d.tainted;
    l.project = project;
    l.session = session;
    l.now = Date.now();
    l.today = new Date().toISOString().slice(0, 10); // the context's calendar, else the real date (§7.5)
    l.shown = [...d.seen];
    l.commands = [...run.commands];
    l.saved = run.savedCount;
    l.healed = run.healed;
    // The search budget is one act of work wide. A user message starts it in
    // before_agent_start (with `newRun()`); a call that changes the workspace starts it again in
    // tool_result. Nothing else does: reading and running are not work, and a request that already
    // closed does not get a fresh budget from a compaction or another tool call.
    l.recalls = run.recalls;
    l.found = run.found;
    l.closed = run.closed;
    l.learned = run.learned;
    l.came = [];   // "came" speaks about this call: a value left by an earlier one would put back a rule that just left (§6.6)
    k.gate.user = run.user;
    k.gate.tainted = tainted;
    // §4.1: two separate things. Where the request came from decides whether the words are the
    // user's (an `input` from another extension is not); what the run touched decides whether it
    // carries outside content. Tainted is not "not the user's words": in a tainted run a value the
    // user did say stays clean.
    k.gate.direct = run.origin !== "extension";
    return { inContext: d.inContext, tainted };
  };

  /**
   * A label is matched without case. `Maria` and `maria` are the same name said twice, and the
   * model writes labels the way it writes sentences — capitalised at the start of a line. Matching
   * them byte for byte made a second context nobody named, and the saves landed there. The *name*
   * (`p:…`, `g`) stays byte for byte: it is a key, not a word.
   */
  const byLabel = (k: Core, name: string): string => {
    return k.l.contextNamed(name) ?? name;
  };

  /** §7.6 pull: the checks worth asking ride inside the reply of framepi_remember. */
  const pullChecks = (k: Core, ctx: ExtensionContext): string[] => {
    if (!cfg.checks) return [];
    const usage = ctx.getContextUsage();
    const window = ctx.model?.contextWindow ?? 0;
    const lines = learningChecks(k.mem, run.rulesInUse, {
      done: run.commands.join(" "),
      failedThenOk: run.failedThenOk,
      learned: run.learned,
      calls: run.calls,
      saved: run.savedCount > 0,
      usagePct: window > 0 && usage?.tokens ? (100 * usage.tokens) / window : 0,
      requestsSince: sinceSave.get(project) ?? CPI.unknownGap,
      inCycle: fullAsked,
      asked: [...run.asked],
      end: false,
    });
    for (const [key] of lines) for (const part of key.split(" ")) run.asked.add(part);
    return lines.map(([, line]) => line);
  };

  // ---------------------------------------------------------------- registration
  pi.registerTool({
    name: "framepi_remember",
    label: "framepi: save",
    description: REMEMBER_DESCRIPTION,
    parameters: Type.Object({
      frames: Type.Optional(Type.Array(Type.String(), { description: "one frame per item: relation(role=value, ...)" })),
      retire: Type.Optional(RetireParam),
      scope: Type.Optional(Type.String({ description: '"project" (default) or "global"' })),
      in: Type.Optional(InParam),
    }),
    async execute(_id, params, _signal, _update, ctx) {
      const k = open();
      if (!k) return { content: [{ type: "text", text: UNAVAILABLE }], details: { hashes: [], rules: [] } };
      run.calls++;
      applyRun(k, ctx);
      const wanted = params.scope === "global" ? "g" : project;
      const named = asList(params.in).map((x) => byLabel(k, x));
      const scope = named.length > 1 ? named : named.length === 1 ? (named[0] as string) : wanted;
      // The text the model sent is repaired BEFORE the strict parser sees it, and only what has a
      // single reading: an unquoted value holding `( [ =`, a role written twice (it becomes a list),
      // a missing `)`, roles written outside the brackets. Two readings stay refused, with the usual
      // message. Grammar, canonical form and hash do not change; what changes is that the model does
      // not spend a turn on a bracket it forgot, and sees what was adjusted.
      const raw = asList(params.frames);
      const fixes: string[] = [];
      const frames = raw.map((f) => {
        try { parseItem(f); return f; }
        catch (e) {
          if (!(e instanceof FrameError)) throw e;
          const r = relaxedParse(f);
          if (r === null) return f;
          fixes.push(...r.fixes);
          return r.text;
        }
      });
      const said = k.mem.remember(frames, asList(params.retire), scope);
      const text = fixes.length > 0
        ? `${said}
(read as saved except: ${[...new Set(fixes)].join("; ")})`
        : said;
      run.savedCount = k.l.saved;
      run.savedNow = k.mem.wrote.length > 0;
      // the core already knows what it saved: a lesson, a result or a rule sets l.learned as it
      // writes (memory.ts). Reading the words back off the arguments says the same thing less
      // exactly — a note that merely mentions "trigger=" would count as having learned.
      run.learned = k.l.learned;
      if (run.savedNow) sinceSave.set(project, 0);
      // §6.6: a result saved with parent=#x takes the ids of that tree out of rules in use, so the
      // reply that carries the result does not also ask for it.
      for (const h of k.mem.wrote) {
        const r = k.l.db.prepare("SELECT parent FROM current WHERE hash=? AND kind='experience' AND parent>0").get(h) as { parent: number } | undefined;
        if (r) run.rulesInUse = k.rec.dropInUse(run.rulesInUse, r.parent);
      }
      const checks = pullChecks(k, ctx);
      const [block, checkHashes] = checkText(k.mem, checks);
      const out = block === "" ? text : `${text}\n${block}`;
      const hashes = [...new Set([...k.l.printed.map((x) => k.l.currentHash(x) ?? ""), ...checkHashes])];
      const rules = [...new Set(run.rulesInUse.concat(k.l.came))];
      run.rulesInUse = rules;
      return { content: [{ type: "text", text: out }], details: { hashes, rules, wrote: k.mem.wrote } };
    },
  });

  pi.registerTool({
    name: "framepi_recall",
    label: "framepi: search",
    description: RECALL_DESCRIPTION,
    parameters: Type.Object({
      q: Type.Optional(Type.String({ description: "words, #12, or a frame with holes: task(owner=Ana, due=..2026-12)" })),
      when: Type.Optional(Type.String({ description: "YYYY, YYYY-MM, YYYY-MM-DD or A..B" })),
      as_of: Type.Optional(Type.String({ description: "a date or #N: the memory as it was then" })),
      as: Type.Optional(Type.String({ description: "a context this one sees, by label" })),
    }),
    async execute(_id, params, _signal, _update, ctx) {
      const k = open();
      if (!k) return { content: [{ type: "text", text: UNAVAILABLE }], details: { hashes: [], rules: [] } };
      run.calls++;
      applyRun(k, ctx);
      const text = k.rec.recall(params.q ?? "", params.when ?? "", params.as_of ?? "", params.as ? byLabel(k, params.as) : "");
      // the budget lives in the request, not in the core call that spent it
      run.recalls = k.l.recalls;
      run.closed = k.l.closed;
      const hashes = k.l.printed.map((x) => k.l.currentHash(x) ?? "");
      const rules = [...new Set(run.rulesInUse.concat(k.l.came))];
      run.rulesInUse = rules;
      return { content: [{ type: "text", text }], details: { hashes, rules } };
    },
  });

  pi.registerCommand("framepi", {
    description: "One screen: the memory file, the scope, what this run carries, and what is on",
    handler: async (args, ctx) => {
      const say = (text: string, kind: "info" | "error" = "info"): void => {
        // a headless run has no screen to notify: the report goes to stdout instead (§7.8)
        if (ctx.hasUI) ctx.ui.notify(text, kind);
        else process.stdout.write(`${text}\n`);
      };
      const k = open();
      if (!k) {
        say(`${UNAVAILABLE}\nfile: ${file || dbPath(agentDir())}\n${failure}`, "error");
        return;
      }
      if (args.trim() === "rebuild") {
        const before = k.l.check();
        if (before.length === 0) {
          say("framepi rebuild: the derived tables are the log's own, nothing to do");
          return;
        }
        const after = k.l.rebuild();
        say(`framepi rebuild: ${before.join(", ")} diverged; ${after.length === 0 ? "rebuilt and they match" : `still ${after.join(", ")}`}`, after.length === 0 ? "info" : "error");
        return;
      }
      // §3.6: a context is named by the harness or by the user, never by a tool of the model. The
      // core had the door (setContext) and nothing opened it, so on a memory with no rows there is
      // no `in=`, no `as=`, no "known to", and the protocol's line about the minds here never prints.
      // A context this memory knows: `g`, this session's own scope, or a row in `contexts`.
      // Anything else is a typo — and a typo taken for a context is a scope nobody sees, where the
      // frame goes on living and cannot be read back (§3.6).
      // `this` is the running context in every position of every command and every list: naming the
      // scope of this session should not require knowing its p:… string.
      const contextName = (word: string): string | null =>
        word === "this" || word === "g" || word === project
          ? (word === "this" ? project : word)
          : k.l.contextNamed(word);
      const words = args.trim().split(/\s+/u).filter(Boolean);
      if (words[0] === "contexts") {
        const rows = k.l.db.prepare("SELECT name, label, sees, writes, reads FROM contexts ORDER BY name")
          .all() as { name: string; label: string; sees: string; writes: string; reads: string }[];
        say([
          `framepi contexts — this one: ${project}`,
          ...(rows.length === 0
            ? ["  nothing written down: only g and this scope. /framepi context <label> sees=a,b writes=a reads=c"]
            : rows.map((r) => `  ${r.name}${r.label ? ` (${r.label})` : ""} sees=${r.sees || "nothing, sealed"} writes=${r.writes || "-"} reads=${r.reads || "nothing"}`)),
        ].join("\n"));
        return;
      }
      if (words[0] === "move") {
        const which = /^#?([1-9][0-9]*)$/u.exec(words[1] ?? "");
        const where = words[2] ?? "";
        if (which === null || where === "" || words.length > 3) {
          say("framepi move #n <context|this> — a whole tree, from its root, to a context you name", "error");
          return;
        }
        // the other half of §3.6's door: the reference's `move` is a policy act of the harness or
        // the user, which is why it is a command and never a tool the model can call. The reply
        // says how many frames came along, because "the tree went whole" is a number.
        const scope = contextName(where);
        if (scope === null) {
          say(`framepi move: no context named ${where}: /framepi contexts`, "error");
          return;
        }
        cache = null;
        say(`framepi move: ${k.l.move(Number(which[1]), scope)}`);
        return;
      }
      if (words[0] === "context") {
        const named = words[1] ?? "";
        const pairs = words.slice(2).map((w) => /^([a-z]+)=(.*)$/u.exec(w)).filter((m): m is RegExpExecArray => m !== null);
        if (named === "" || pairs.length !== words.length - 2 || pairs.some((m) => ![("sees"), "writes", "reads", "label"].includes(m[1]))) {
          say("framepi context <label|this> [label=…] [sees=a,b] [writes=a,b] [reads=a,b] — other contexts by label; sees= with nothing after seals it", "error");
          return;
        }
        // the same name shape the harness uses (§3.6): p: + 16 hex. The label is what the model
        // reads. `this` is the running context: without it, setting this one up means typing its
        // p:… string, and a row written that way carries no label, so the model is given a hash
        // where it should read a name. `label=` sets it; without one, what it had is kept.
        const name = named === "this" ? project : named === "g" || named.startsWith("p:") ? named : `p:${createHash("sha256").update(named).digest("hex").slice(0, 16)}`;
        // What the row already holds. A key this call does not write keeps that value:
        // `/framepi context this label=mestre` is a rename, not a reset of the door — and a door
        // that quietly narrows to sees=g writes=g makes the `in=` the user typed next a refusal.
        // The §3.6 default is for a row that does not exist yet. `sees=` with nothing after it
        // stays a call to seal: the empty list is what was asked for.
        const row = k.l.db.prepare("SELECT label, sees, writes, reads FROM contexts WHERE name=?").get(name) as
          { label: string; sees: string; writes: string; reads: string } | undefined;
        const given = pairs.find((x) => x[1] === "label")?.[2] ?? "";
        // A brand-new row takes the word typed as its label — except when the word is a way of
        // pointing (`this`, `g`, a p:… name): those name the row, they are not a label for it.
        const label = given !== "" ? given : row !== undefined ? row.label : named === "this" || name === named ? "" : named;
        // Two rows cannot carry the same label. `in=` and `as=` pick a context by label, and with a
        // duplicate SQLite answers with whichever row it meets first — so half the saves land in a
        // context nobody named (§3.6). A label that shadows a name (`g`) is the same trap.
        // A word the resolver answers to before it reads the table cannot be a label. `this` and `g`
        // point at contexts, and `p:…` is the name shape §3.6 gives them: given as a label, the word
        // is what byLabel meets first, so the model's `in=["g"]` lands in whoever borrowed it.
        const pointed = label.toLowerCase();
        if (pointed === "this" || pointed === "g" || pointed.startsWith("p:")) {
          say(`framepi context: label ${label} is a word that points (this, g, p:…) — pick another label`, "error");
          return;
        }
        if (label !== "") {
          const hit = k.l.contextNamed(label);
          const owner = hit !== null && hit !== name ? hit : null;
          if (owner !== null) {
            say(`framepi context: label ${label} is ${owner}'s already`, "error");
            return;
          }
        }
        // the same rule for the words in sees=/writes=/reads=: a name that matches no context is a
        // typo, and writing it down as a scope would invent a mind nobody sees or reads.
        const miss: string[] = [];
        const list = (key: "sees" | "writes" | "reads"): string[] => {
          const m = pairs.find((x) => x[1] === key);
          if (!m) return row !== undefined ? [...new Set((row[key] ?? "").split(" ").filter(Boolean))] : key === "reads" ? [] : ["g"];
          const out: string[] = [];
          for (const x of m[2].split(",").filter(Boolean)) {
            if (x === named || x === name) out.push(name);
            else {
              const hit = contextName(x);
              if (hit === null) miss.push(x);
              else out.push(hit);
            }
          }
          return [...new Set(out)];
        };
        const [sees, writes, reads] = [list("sees"), list("writes"), list("reads")];
        if (miss.length > 0) {
          say(`framepi context: no context named ${miss[0]} — create it first: /framepi context ${miss[0]}`, "error");
          return;
        }
        k.l.setContext(name, label, sees, writes, reads);
        mindsLine = ""; // it is derived from this table, so a change here invalidates it
        cache = null;
        // `writes=` replaces the whole list (§3.6, unchanged): a line typed to add a name can drop
        // `g` on the way, and a scope that does not name `g` loses the right to save globally — a
        // refusal that reads as a bug to whoever set the label. The rule stays; the reply says what
        // the new list means.
        const dropped = pairs.some((x) => x[1] === "writes") && !writes.includes("g");
        const note = dropped
          ? name === project
            ? "\n  note: g is not in writes — global saves from here are refused"
            : `\n  note: g is not in writes for ${label || name} — global saves there are refused`
          : "";
        say(`framepi context ${name}${label ? ` (${label})` : ""}: sees=${sees.join(" ") || "nothing, sealed"} writes=${writes.join(" ") || "-"} reads=${reads.join(" ") || "nothing"}${note}`);
        return;
      }
      if (args.trim() !== "") {
        say("framepi: no arguments, or 'rebuild', 'contexts', 'context <label> …', 'move #n <context>'");
        return;
      }
      const n = (sql: string): number => Number(k.l.q1(sql) ?? 0);
      // the screen opens the database, which creates it: the empty file that arrives is the same
      // amnesia as no file at all, so the emptiness is what is asked, not the existence.
      const stray = strayDb(agentDir(), n("SELECT count(*) FROM log") === 0);
      const move = strayMove(stray);
      const d = derived(ctx);
      const kinds = (["fact", "rule", "experience", "result"] as const).map((x) => `${x} ${n(`SELECT count(*) FROM current WHERE kind='${x}'`)}`).join(" · ");
      const root = gitRoot(ctx.cwd);
      say(
        [
          `framepi ${PKG_VERSION} — ${file}`,
          `scope: ${project}${root ? ` (git root ${root})` : " (no git above cwd)"}`,
          `session: ${session}`,
          `frames now: ${kinds} · contexts ${n("SELECT count(*) FROM contexts")} · log ${n("SELECT count(*) FROM log")} rows`,
          `this run: user="${run.user.slice(0, SCREEN_REQUEST_CHARS)}" · calls ${run.calls} · saved ${run.savedCount} · rules in use ${run.rulesInUse.map((x) => `#${x}`).join(", ") || "-"}`,
          `taint: ${d.tainted ? `outside content in the last ${CPI.taintWindow} messages` : "clean"}${run.calledExternal ? " + an external call this run" : ""}`,
          `on: error memory ${cfg.errorMemory ? "yes" : "no"} · checks ${cfg.checks ? "yes" : "no"} · local tools ${cfg.localTools.length}`,
          `held for the next request: ${[...held.entries()].filter(([, v]) => v.length > 0).map(([p, v]) => `${p} (${v.length})`).join(", ") || "nothing"}`,
          configWhy === "" ? "" : `note: ${configWhy}; the defaults are in use`,
          stray === "" ? "" : `note: a memory at ${stray} is not this agent directory's and this one is empty; nothing was moved.\n  close pi first, then:\n  ${move.join("\n  ")}`,
          ].join("\n"));
    },
  });

  // ---------------------------------------------------------------- hooks
  pi.on("session_start", async (_event, ctx) => {
    // §3.6: which memory a session works in is named from outside, not only guessed from the directory.
    // `FRAMEPI_CONTEXT` is that name — one variable, one concept. A value that already points (`p:…`)
    // is taken as it is: the bench's replay passes one, because a replay has a workspace of its own and
    // the memory it is asking about is not the one this cwd would hash to. Without a name from outside
    // the replay opens an empty memory and answers "I have no record of X" — the most convincing wrong
    // answer there is, because it looks like a memory working.
    //
    // A value that does not point is read as a path, as `FB_PROJECT` always read it; in 1.1.3 it becomes
    // a context label and gets `p:` and a hash of the label itself.
    //
    // `FB_PROJECT` is the bench's older name for the same single thing and is still read, so a round that
    // started with it opens the memory it started on. `FRAMEPI_CONTEXT` wins when both are set.
    const named = (process.env.FRAMEPI_CONTEXT || process.env.FB_PROJECT || "").trim();
    project = named === "" ? projectScope(ctx.cwd) : named.startsWith("p:") ? named : projectScope(named);
    session = ctx.sessionManager.getSessionId();
    core = null;
    cache = null;
    mindsLine = "";
    held.clear(); // a new session starts with no checks held (§7.6)
    sinceSave.clear();
    run = newRun();
  });

  pi.on("session_shutdown", async () => {
    try {
      core?.l.close();
    } catch {
      // closing a database that never opened is nothing
    }
    core = null;
  });

  pi.on("input", async (event) => {
    run.origin = event.source; // where the next request came from; never transforms it (§7.1)
    return { action: "continue" };
  });

  pi.on("before_agent_start", async (event, ctx) => {
    const k = open();
    if (!k) return; // fail open: nothing to say
    if (event.messageType !== "user") return;
    const origin = run.origin;
    run = newRun();
    run.origin = origin;
    run.user = event.prompt ?? "";
    sinceSave.set(project, (sinceSave.get(project) ?? 0) + 1);
    const compaction = ctx.sessionManager.getBranch().filter((e) => e.type === "compaction").at(-1)?.id ?? "";
    if (compaction !== cycle) {
      cycle = compaction;
      fullAsked = false; // a full context is judged once per compaction cycle (§7.6)
    }
    const apply = applyRun(k, ctx);
    try {
      if (mindsLine === "") mindsLine = contextsLine(k.mem);
      event.systemPromptOptions.sections.framepi = mindsLine === "" ? PROTOCOL : `${PROTOCOL}\n${mindsLine}`;
    } catch {
      // the protocol is worth having, but never at the price of the run
    }
    const trail = trailOf(ctx.sessionManager.getBranch());
    const focus = requestFocus(run.user, trail, null);
    const [block, hashes, inUse] = k.rec.evoke(focus, apply.inContext, C.facts, C.rules, run.user, false);
    run.rulesInUse = inUse;
    const mine = held.get(project) ?? [];
    held.delete(project);
    const head = mine.length > 0 ? `${HELD_HEAD}\n${mine.map(([, line]) => line).join("\n")}` : "";
    const content = [head, block].filter((x) => x !== "").join("\n");
    if (content === "") return;
    return {
      message: {
        customType: RECALL_MESSAGE,
        content,
        display: false,
        // the checks that came in for the next request are not hashes of what the model was
        // shown — they are notes held back. They get their own field instead of a `held:` prefix
        // hidden inside `hashes`, where every reader had to know the trick.
        details: { v: DETAILS_V, hashes, held: mine.map(([key]) => key) },
      },
    };
  });

  pi.on("tool_result", async (event, ctx) => {
    const k = open();
    if (!k) return;
    const input = event.input as { command?: unknown } | undefined;
    const command = input && typeof input.command === "string" ? input.command : "";
    if (isExternal(event.toolName, command, cfg.localTools)) run.calledExternal = true; // §7.7
    // An act of work reopens the search budget. A tool that changes the workspace means
    // the model went and did something, so the question it asks next is a new question.
    //
    // `read` and `bash` are not work. In the sessions the calibration ran, a model in a loop answered the
    // closing by running a command and searching again, over and over; a reset on those would hand
    // the budget straight back to the loop the budget exists to stop.
    if (event.toolName === "edit" || event.toolName === "write") {
      run.recalls = 0;
      run.found = new Map();
      run.closed = false;
    }
    const exit = (event.details as { exitCode?: number } | undefined)?.exitCode;
    const failed = event.isError === true || (event.toolName === "bash" && typeof exit === "number" && exit !== 0);
    if (!failed) {
      if (run.failedLast) run.failedThenOk = true; // §7.6: a tool failed and a later one worked
      run.failedLast = false;
      if (event.toolName === "bash" && command !== "") run.commands.push(command);
      return;
    }
    run.failedLast = true;
    if (!cfg.errorMemory || run.errors >= CPI.errorsPerRun) return; // §7.3: at most two per run
    const apply = applyRun(k, ctx);
    const [block, hashes, inUse] = k.rec.evoke(errorFocus([{ text: textOf(event.content), error: true }]), apply.inContext, CPI.factsOnError, CPI.rulesOnError, "", true);
    if (block === "") return;
    run.errors++;
    const prev = framepiOf(event.details);
    const details = typeof event.details === "object" && event.details !== null ? (event.details as Record<string, unknown>) : {};
    // §6.6 rulesOnError: the rules the trigger chose, plus the roots of the trees shown that are
    // not facts. A rule that came with a mistake is in use, so the end of the run asks for its
    // result; the third return of evoke was thrown away and the ledger's `came` was whatever an
    // earlier call left in it.
    run.rulesInUse = [...new Set([...run.rulesInUse, ...k.rec.rulesOnError(inUse, k.l.printed)])];
    const rules = run.rulesInUse;
    // the block rides inside the failed result: as its own message a model reads it as an order (§7.3)
    return {
      content: [...event.content, { type: "text", text: `\n${block}` }],
      details: { ...details, hashes: [...(prev.hashes ?? []), ...hashes], wrote: prev.wrote, origin: "error", rules },
    };
  });

  pi.on("agent_settled", async (_event, ctx) => {
    const k = open();
    if (!k || !cfg.checks) return;
    const usage = ctx.getContextUsage();
    const window = ctx.model?.contextWindow ?? 0;
    const lines = learningChecks(k.mem, run.rulesInUse, {
      done: run.commands.join(" "),
      failedThenOk: run.failedThenOk,
      learned: run.learned,
      calls: run.calls,
      saved: run.savedCount > 0,
      usagePct: window > 0 && usage?.tokens ? (100 * usage.tokens) / window : 0,
      requestsSince: sinceSave.get(project) ?? CPI.unknownGap,
      inCycle: fullAsked,
      asked: [...run.asked],
      end: true,
    });
    if (lines.length > 0) held.set(project, [...(held.get(project) ?? []), ...lines]);
    if (lines.some(([key]) => key === "full")) fullAsked = true;
    run = newRun();
  });
}

