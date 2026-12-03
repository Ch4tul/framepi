/**
 * cli.ts — the memory from the command line, for the person who owns the file.
 *
 * Not part of the package: `npm pack --dry-run` lists 21 files and no `tools/`. It is tracked so it
 * is not lost: this is the quickest way to put a sentence in a memory and see what comes back, which
 * is how the examples in the README, the spec and the release notes were written and checked.
 *
 *   node tools/cli.ts ask "the request as the user typed it"      the block that request brings back
 *   node tools/cli.ts ask "手紙を書いた"                          書く comes back: a kanji stem and the kana it conjugates in
 *   node tools/cli.ts prompt ["the request"]                      protocol + contexts line + block, with counts
 *   node tools/cli.ts recall "words to look for"                  framepi_recall
 *   node tools/cli.ts recall 'task(owner=Ana, due=..2026-12)'     a frame with holes
 *   node tools/cli.ts save 'rule(trigger=[escrever,carta], steps="1) … 2) …")'   framepi_remember, one frame per argument
 *   node tools/cli.ts save 'note(…)' --in maria --retire '#12'    another context writes; #12 retires
 *   node tools/cli.ts save 'note(…)' --project maria              do the same as that context (by label too)
 *   node tools/cli.ts contexts                                    the minds in this file: who sees what
 *   node tools/cli.ts context maria --sees g,maria --writes maria set one (a field not given keeps its value)
 *   node tools/cli.ts show [8]                                    the newest frames, with their words
 *
 * Flags that read: --when 2026-05, --as-of '#12', --as maria (only what maria knows), --seen '#12,#13'
 * (rules already on screen: the gate drops them), --project p:demo, --session S1, --scope global.
 *
 * --db <path> opens another memory and FRAMEPI_AGENT_DIR another agent directory; with neither it is
 * the one pi uses. Every command prints the file it opened first, because writing to the wrong memory
 * is the one mistake this tool can make. Words typed here are the user's own: the run is direct and
 * not tainted, which is what a person at a terminal is.
 */
import { C } from "../src/core/config.ts";
import { Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";
import { contextsLine, requestFocus } from "../src/core/trail.ts";
import { PROTOCOL } from "../src/pi/protocol.ts";
import { agentDir, dbPath, prepareFile, settleFileMode } from "../src/pi/scope.ts";

const usage = (): string =>
  [
    "framepi — the memory from the command line",
    "  ask <text>              the block a request brings back on its own",
    "  prompt [text]           protocol + contexts line + block, with counts",
    "  recall <q>              framepi_recall (--when, --as-of, --as)",
    "  save <frame>…           framepi_remember (--in, --scope, --retire)",
    "  contexts                the contexts in this file",
    "  context <name>          set one: --label, --sees, --writes (a field not given keeps its value)",
    "  show [n]                the newest n frames (default 20)",
    "  --db <path>             another memory; else FRAMEPI_AGENT_DIR, else the one pi uses",
    "  --seen '#12,#13'        rules already on screen",
  ].join("\n");

const argv = process.argv.slice(2);
const flags: Record<string, string> = {};
const words: string[] = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i] as string;
  if (a === "-h" || a === "--help") {
    console.log(usage());
    process.exit(0);
  }
  if (!a.startsWith("--")) {
    words.push(a);
    continue;
  }
  const eq = a.indexOf("=");
  if (eq > 1) {
    flags[a.slice(2, eq)] = a.slice(eq + 1);
    continue;
  }
  const next = argv[i + 1];
  if (next === undefined || next.startsWith("--")) flags[a.slice(2)] = "";
  else {
    flags[a.slice(2)] = next;
    i++;
  }
}

const list = (s: string | undefined): string[] => (s ?? "").split(",").map((x) => x.trim()).filter((x) => x !== "");

if (words.length === 0) {
  console.log(usage());
  process.exit(0); // no words: say nothing to the memory, open nothing
}

const file = flags.db ?? process.env.FRAMEPI_DB ?? dbPath(agentDir());
if (file !== ":memory:") prepareFile(file);
const l = new Ledger(file);
settleFileMode();
const index = new Index(l);
const view = new View(l, index);
const gate = new Gate(l);
const mem = new Memory(l, gate, index);
const rec = new Recall(l, index, gate, view);
mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);

l.session = flags.session ?? "cli";
l.now = Date.now();
l.today = new Date(l.now).toISOString().slice(0, 10);
l.shown = list(flags.seen);
l.commands = [];
l.saved = 0;
l.healed = new Set<number>();
l.learned = false;
l.came = [];
gate.direct = true;
gate.tainted = false;
gate.user = words.slice(1).join(" ");

const byLabel = (name: string): string =>
  (l.db.prepare("SELECT name FROM contexts WHERE label=? OR name=?").get(name, name) as { name: string } | undefined)?.name ?? name;

l.project = byLabel(flags.project ?? "g"); // by label too: --project maria is p:maria
// first, and on its own line: writing to the wrong memory is the one mistake this tool can make
console.error(`memory: ${file}  as ${l.project}`);

const command = words[0] as string;
const args = words.slice(1);

switch (command) {
  case "ask": {
    const text = args.join(" ");
    const [block] = rec.evoke(requestFocus(text, [], null), [], C.facts, C.rules, text, false);
    console.log(block === "" ? "(nothing came back)" : block);
    break;
  }

  case "prompt": {
    const text = args.join(" ");
    const line = contextsLine(mem);
    const [block] = rec.evoke(requestFocus(text, [], null), [], C.facts, C.rules, text, false);
    const protocol = line === "" ? PROTOCOL : `${PROTOCOL}\n${line}`;
    console.log(`protocol          ${protocol.length} characters`);
    console.log(`contexts line     ${line.length === 0 ? "(one context: nothing to say)" : `${line.split("\n").length} lines, ${line.length} characters`}`);
    console.log(`the block         ${block.length} characters`);
    console.log(`all together      ${protocol.length + block.length} characters\n`);
    console.log(block === "" ? "(the block is empty: this request brought nothing back)" : block);
    break;
  }

  case "recall":
    console.log(rec.recall(args.join(" "), flags.when ?? "", flags["as-of"] ?? "", flags.as ? byLabel(flags.as) : ""));
    break;

  case "save": {
    const named = list(flags.in).map(byLabel);
    const scope = named.length > 1 ? named : named.length === 1 ? (named[0] as string) : flags.scope === "global" ? "g" : l.project;
    console.log(mem.remember(args, list(flags.retire), scope));
    break;
  }

  case "retire":
    console.log(mem.remember([], args, l.project));
    break;

  case "contexts": {
    const rows = l.db.prepare("SELECT name, label, sees, writes FROM contexts ORDER BY name").all() as { name: string; label: string; sees: string; writes: string }[];
    for (const r of rows) console.log(`${l.label(r.name).padEnd(16)} ${r.name.padEnd(16)} sees=${r.sees || "-"} writes=${r.writes || "-"}`);
    if (rows.length === 0) console.log("(only the global context: nobody else is in this file)");
    break;
  }

  case "context": {
    const name = args[0] ?? "";
    if (name === "") {
      console.log("context <name> [--label x] [--sees g,maria] [--writes maria]");
      break;
    }
    const full = name.includes(":") || name === "g" ? name : `p:${name}`;
    const was = l.db.prepare("SELECT label, sees, writes FROM contexts WHERE name=?").get(full) as { label: string; sees: string; writes: string } | undefined;
    // a field that was not said keeps what the line had; the defaults (sees=g writes=g) are for a new line
    l.setContext(
      full,
      flags.label ?? (was?.label ?? ""),
      flags.sees !== undefined ? list(flags.sees) : (was ? was.sees.split(" ").filter((x) => x !== "") : ["g"]),
      flags.writes !== undefined ? list(flags.writes) : (was ? was.writes.split(" ").filter((x) => x !== "") : ["g"]),
    );
    console.log(`${full} label=${l.label(full)} sees=${flags.sees ?? was?.sees ?? "g"} writes=${flags.writes ?? was?.writes ?? "g"}`);
    break;
  }

  case "show": {
    const n = Number(args[0] ?? 20);
    const rows = l.db
      .prepare("SELECT id, kind, rel, scope, trigger, parent FROM current ORDER BY id DESC LIMIT ?")
      .all(Number.isFinite(n) && n > 0 ? n : 20) as { id: number; kind: string; rel: string; scope: string; trigger: string; parent: number }[];
    for (const r of rows) {
      const text = l.db.prepare("SELECT text FROM log WHERE id=? AND op=0 ORDER BY pos DESC LIMIT 1").get(r.id) as { text: string } | undefined;
      console.log(`#${r.id} ${r.kind} ${r.rel}${r.scope === "g" ? "" : ` [${l.label(r.scope)}]`}${r.parent > 0 ? ` parent=#${r.parent}` : ""}${r.trigger === "" ? "" : ` trigger=${r.trigger}`}\n    ${text?.text ?? ""}`);
    }
    if (rows.length === 0) console.log("(nothing in this memory yet)");
    break;
  }

  default:
    console.log(`I do not know "${command}".\n\n${usage()}`);
}
