// THE TRAIL — what the session holds, what the request asks for, and the learning checks (§7.2-7.6).
// Ported from reference/ref104.py (in_ctx / request_focus / error_focus / derive / missed_by_request /
// learning_checks / check_text / contexts_line). `_old_*` stayed dead in the reference and stays out here.
import { CHECKPOINT_MESSAGE, C, CPI, RECALL_MESSAGE } from "./config.ts";
import { endsOf, tokens } from "./language.ts";
import { isExternal } from "./gate.ts";
import type { Memory } from "./memory.ts";

export type TrailEntry = {
  id: string;
  type: "user" | "assistant" | "tool_call" | "tool_result" | "custom" | "compaction";
  text?: string;
  name?: string;
  command?: string;
  call?: string;
  error?: boolean;
  hashes?: string[];
  wrote?: string[];
  custom?: string;
  kept?: string;
  origin?: string;
  ctx?: string;
};

/** §7.6, each asked once per run: what the checkpoint asks the AI to learn, as keyed lines. */
export const CHECK = {
  use: (ids: number[]): string =>
    "check: " + ids.map((i) => `#${i}`).join(", ") +
    ' came up in this work. Followed it? record result(parent=#ID of the branch followed, outcome=ok|fail, signal="..."); ' +
    'a new case? branch(parent=#ID, trigger=[...], then="..."), trigger = words of the case.',
  missed: (x: number): string =>
    `check: #${x} matches what was done here but did not come back for the request: if the request was its case, edit its trigger ` +
    "with the words the request used for the action or the case.",
  lesson: (): string =>
    "check: this work failed before it worked. A lesson for next time? rule(trigger=[...], steps=\"...\") — or, if a rule guided you, a branch of it.",
  long: (): string => "check: long work and nothing saved: any decision, preference or state worth keeping?",
  full: (): string => "check: the context is nearly full: save now what must outlast it.",
};

/** the entries of one context (an entry without `ctx` belongs to every one) (§7.4). */
export const inCtx = (trail: TrailEntry[], ctx: string | null): TrailEntry[] =>
  ctx === null ? trail : trail.filter((e) => (e.ctx ?? ctx) === ctx);

/** §7.2: the request's own words, then the newest messages of the trail, capped at focusTokens. */
export function requestFocus(userMsg: string, trail: TrailEntry[], ctx: string | null = null): string {
  const out = tokens(endsOf(userMsg), C.focusTokens);
  const last = inCtx(trail, ctx).filter((e) => ["user", "assistant", "tool_result"].includes(e.type)).slice(-CPI.focusMessages);
  for (const e of [...last].reverse()) {
    for (const x of tokens(e.type === "tool_result" ? endsOf(e.text ?? "") : e.text ?? "", C.focusTokens)) {
      if (out.length >= C.focusTokens) return out.join(" ");
      if (!out.includes(x)) out.push(x);
    }
  }
  return out.join(" ");
}

/** §7.3: the start and end of each tool result with an error in this turn. The reference reads these
 * two fields off a dict, so a bare `{text, error}` is enough here. */
export const errorFocus = (results: readonly { text?: string; error?: boolean }[]): string =>
  results.filter((e) => e.error).map((e) => endsOf(e.text ?? "")).join(" ");

/** §7.4: what the session read, what is in its context now, and whether outside content touched it. */
export function derive(trail: TrailEntry[], ctx: string | null = null): [Set<string>, Set<string>, boolean] {
  const t = inCtx(trail, ctx);
  const calls = new Map(t.filter((e) => e.type === "tool_call").map((e) => [e.id, e] as const));
  const nameOf = (e: TrailEntry): string | undefined => calls.get(e.call ?? "")?.name;
  const comp = t.filter((e) => e.type === "compaction");
  let start = comp.length > 0 ? t.findIndex((e) => e.id === (comp.at(-1) as TrailEntry).kept) : -1;
  if (start < 0) start = comp.length > 0 ? t.findIndex((e) => e === comp.at(-1)) : -1;
  if (start < 0) start = 0;
  const seen = new Set<string>();
  const inContext = new Set<string>();
  t.forEach((e, k) => {
    const came = (e.type === "custom" && [RECALL_MESSAGE, CHECKPOINT_MESSAGE].includes(e.custom ?? "")) ||
      (e.type === "tool_result" && nameOf(e) === "framepi_recall") ||
      (e.type === "tool_result" && e.origin === "error"); // error memory rides inside the failed tool's result
    if (came || (e.type === "tool_result" && nameOf(e) === "framepi_remember")) {
      for (const h of e.hashes ?? []) seen.add(h);
      if (came && k >= start) for (const h of e.hashes ?? []) inContext.add(h);
    }
    if (e.type === "tool_result" && e.wrote) {
      // what the AI just wrote is in its context: its own call
      for (const h of e.wrote) seen.add(h);
      if (k >= start) for (const h of e.wrote) inContext.add(h);
    }
  });
  const msgs = t.filter((e) => ["user", "assistant", "tool_result"].includes(e.type)).slice(-CPI.taintWindow);
  const tainted = msgs.some((e) => e.type === "tool_result" && calls.has(e.call ?? "") &&
    isExternal(calls.get(e.call ?? "")?.name ?? "", calls.get(e.call ?? "")?.command ?? ""));
  return [seen, inContext, tainted];
}

/** rules whose trigger the run's ACTIONS match but that did not come back for its request: the checkpoint asks to heal them (§7.6). */
export function missedByRequest(mem: Memory, done: string): number[] {
  const l = mem.ledger;
  if (done === "" || mem.gate.user === "") return [];
  const came = new Set(mem.index.matchTriggers(tokens(endsOf(mem.gate.user)), mem.gate.user).map((x) => l.path(x).at(-1) as number));
  return mem.index
    .matchTriggers(tokens(done))
    .filter((x) => !came.has(l.path(x).at(-1) as number) && l.trustedPath(x) && !mem.gate.refused([x]) &&
      l.writable().has(l.currentScope(x) as string))
    .slice(0, 2);
}

/** §7.6: the checks worth asking now, as (key, line); new keys only — the same line is never asked twice in a run. */
export function learningChecks(
  mem: Memory,
  rulesInUse: number[],
  opts: { done?: string; failedThenOk?: boolean; learned?: boolean; calls?: number; saved?: boolean; usagePct?: number; requestsSince?: number; inCycle?: boolean; asked?: string[]; end?: boolean } = {},
): [string, string][] {
  const done = opts.done ?? "";
  const asked = new Set(opts.asked ?? []);
  const out: [string, string][] = [];
  const ids = [...new Set(rulesInUse)].sort((a, b) => a - b).filter((i) => !asked.has(`use:${i}`)).slice(0, 3);
  if (ids.length > 0) out.push([ids.map((i) => `use:${i}`).join(" "), CHECK.use(ids)]);
  for (const x of missedByRequest(mem, done)) if (!asked.has(`missed:${x}`)) out.push([`missed:${x}`, CHECK.missed(x)]);
  if (opts.failedThenOk && !opts.learned && !asked.has("lesson")) out.push(["lesson", CHECK.lesson()]);
  if (opts.end && (opts.requestsSince ?? 99) >= CPI.checkpointGap) {
    if ((opts.calls ?? 0) >= CPI.callsWithoutSave && !opts.saved && !asked.has("long")) out.push(["long", CHECK.long()]);
    if ((opts.usagePct ?? 0) >= CPI.preCompactPct && !opts.inCycle && !asked.has("full")) out.push(["full", CHECK.full()]);
  }
  return out;
}

/** the check lines, then (a learning moment, §6.5) the rules their words match. */
export function checkText(mem: Memory, lines: string[]): [string, string[]] {
  if (lines.length === 0) return ["", []];
  const t = lines.join("\n");
  mem.ledger.printed = [];
  const block = mem.momentText(t, []);
  return [block === "" ? t : `${t}\n${block}`, mem.ledger.printed.map((x) => mem.ledger.currentHash(x) ?? "")];
}

/** the protocol's last line when this context sees or reads others: a narrator with characters (§6.2). */
export function contextsLine(mem: Memory): string {
  const l = mem.ledger;
  const r = l.db.prepare("SELECT sees, reads FROM contexts WHERE name=?").get(l.project) as { sees: string; reads: string } | undefined;
  const parts = (r ? `${r.sees} ${r.reads}` : "").split(" ").filter(Boolean);
  const names = [...new Set(parts)].filter((x) => x !== "g");
  if (names.length === 0) return "";
  const item = (x: string): string => {
    const k = mem.knownTo([x]).filter((y) => y !== l.label(x));
    return `[${l.label(x)}]${k.length >= 2 ? ` (known to ${k.join(", ")})` : ""}`;
  };
  const minds = names.filter((x) => mem.knownTo([x]).includes(l.label(x)));
  const who = (minds.length > 0 ? minds : names).slice(0, 2);
  return "Contexts here: " + names.map(item).join(", ") +
    "; unmarked = yours. Voicing one? framepi_recall(q, as=name) first: only what it knows. " +
    "What someone saw or heard goes in= those who were there: in=[" + who.map((x) => l.label(x)).join(", ") + "].";
}
