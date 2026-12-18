// RECALL — what the tool answers (§5.8) and what comes back unasked (§5.7, §6.5).
// Ported from reference/ref104.py (recall / previous / _by_example / _by_period / _as_of / evoke / moment).
import { C } from "./config.ts";
import { endsOf, norm, tokens, wordsOf } from "./language.ts";
import { FrameError, contentOf, frameOf } from "./frames.ts";
import type { Value } from "./frames.ts";
import { exampleRoles, frameTokens, parseWhen, parentId, roles, valueFits, valueTokens, vtext, withoutParent } from "./terms.ts";
import { Gate } from "./gate.ts";
import { Index } from "./index.ts";
import { View } from "./view.ts";
import { HEAL, learningLines } from "./memory.ts";
import type { Ledger } from "./ledger.ts";

/** a frame with holes: `relation(role=value, role=A..B, role=?)` — at least one role= (§5.8) */
const EXAMPLE = /^\s*([\p{L}_][\p{L}\p{N}_]*|_)\s*\(([^()]*=[^()]*)\)\s*$/us;

/** Python's `fromisoformat` for the shapes a date takes here; naive means UTC, as in the reference. */
export function parseIso(sIn: string): number | null {
  const t = sIn.trim().replace("Z", "+00:00");
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(t);
  if (!m) return null;
  const zone = m[8] ? (m[8] === "Z" ? "Z" : m[8].length === 5 ? m[8] : `${m[8].slice(0, 3)}:${m[8].slice(3)}`) : "Z";
  const ms = Date.parse(`${m[1]}-${m[2] ?? "01"}-${m[3] ?? "01"}T${m[4] ?? "00"}:${m[5] ?? "00"}:${m[6] ?? "00"}${m[7] ? `.${m[7]}` : ""}${zone}`);
  return Number.isNaN(ms) ? null : ms;
}

const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

type Cell = string | number | boolean;
const cmpElem = (x: Cell, y: Cell): number => {
  if (typeof x === "number" || typeof x === "boolean") {
    const nx = Number(x);
    const ny = Number(y);
    return nx === ny ? 0 : nx < ny ? -1 : 1;
  }
  const sx = String(x);
  const sy = String(y);
  return sx === sy ? 0 : sx < sy ? -1 : 1;
};
const cmp = (a: Cell[], b: Cell[]): number => {
  for (let k = 0; k < a.length; k++) {
    const r = cmpElem(a[k] as Cell, b[k] as Cell);
    if (r !== 0) return r;
  }
  return 0;
};

/**
 * 1.1.1 (A18/A18b): the three texts the model reads when the budget is spent, written whole.
 *
 * They are not built out of a constant and a colon. `STOP` plus `": answer…"` once reached the model
 * as `"no more searches in this request.: answer…"` — a sentence with a hole in it, and the test did
 * not see it because it compared the constant with itself. A text the model reads is written once,
 * in one piece, and the test repeats it literally.
 *
 * Why the closing names what to do with the fact. The protocol asks for a search before "I don't
 * know", and after a `nothing.` the model tries once more in other words — so a line that only says
 * "no more" reads as another `nothing.` and the search goes on to the cap. In the G6 pack, 14 of the
 * 20 wrong closing sessions called `framepi_recall` 13 to 14 times after the closing and never
 * answered; none of the 20 right ones did (they averaged 1,5 calls after it). The closing says the
 * asking is done, which is what the protocol was asking for, and leaves the choice it always left:
 * answer, or say you don't know.
 *
 * And no word about time. "for now" was tried, on the theory that the count reopens at an act of
 * work and the line should not promise more than it means. In the V replay — the 144 questions where
 * the closing fires, replayed on a memory that already holds the day — it cost 15 points of accuracy
 * and tripled the questions the cap cut off, and 307 of those sessions read the "for now" line and
 * searched again after it, where the line the G6b measured stopped the loop. The count does reopen
 * at an act of work; that is what the harness does, not something the closing has to promise.
 */
/** every call after the closing, until the next act of work */
export const NO_MORE = "no more searches in this request: answer from what you have, or say you don't know.";
/** 1.1.1 (A18b): the last line of a closing that found notes */
export const ENOUGH = "You have searched enough: answer from this and the block, or say you don't know.";

export class Recall {
  readonly ledger: Ledger;
  readonly index: Index;
  readonly gate: Gate;
  readonly view: View;

  constructor(ledger: Ledger, index: Index, gate: Gate, view: View) {
    this.ledger = ledger;
    this.index = index;
    this.gate = gate;
    this.view = view;
  }

  /**
   * the answer of `framepi_recall`. The model has a budget of `C.recallBudget` searches (1.1.1, A18) between two acts
   * of work, and the call after the budget does not search: it closes, handing over the notes this streak's searches
   * put on the screen, most often first. An act of work is a user message or a call that changes the workspace; the
   * extension owns that count and resets it (`recalls`, `found` and `closed` are its state, copied in by applyRun).
   * Only the fact is shown; the model still decides the answer.
   *
   * Why a budget and not another hint: in the calibration, 120 questions spent all 24 calls and framepi got 0 of them
   * right, while the same model with no tool answered 86 of those same 120 (72%) — the tool was removing the obligation
   * to answer. Of the searches made inside those questions, 44% brought nothing new (29% notes already on the screen,
   * 15% empty) against 24% in the others, and in 70% the answer was already visible. A tenth "one more" is not weighing
   * new evidence; it is delaying. The A9 told it the door was the same; this one shuts the door and hands over what is
   * behind it.
   */
  recall(q = "", when = "", asOf = "", asCtx = ""): string {
    const l = this.ledger;
    if (l.recalls >= C.recallBudget) return this.close();
    l.recalls++;
    const out = this.search(q, when, asOf, asCtx);
    // what this call put on the screen is what the closing will be able to hand over
    for (const id of l.printed) {
      const e = l.found.get(id) ?? { n: 0, last: 0 };
      e.n++; e.last = l.recalls;
      l.found.set(id, e);
    }
    return out;
  }

  /**
   * 1.1.1 (A18): the budget is spent. The first call after it answers with what the searches found — up to
   * `C.searchLimit` notes, the ones that came back most first, the newest of the ties first — and every call after
   * that answers with one line. An empty `found` says so plainly, because "I looked and found nothing" is the answer
   * the abstention questions are asking for.
   */
  private close(): string {
    const l = this.ledger;
    if (l.closed) {
      // a reply that is only text shows nothing, so it carries nothing: `printed` still held the ids
      // of the last real search, and the tool published them as `details.hashes` — frames the model
      // was told are on the screen when the line it read names none
      l.printed = [];
      l.came = [];
      return NO_MORE;
    }
    l.closed = true;
    // only what still holds: a note retired, replaced or moved out of what this context sees during
    // the request is not evidence to hand over at the end of it
    const top = [...l.found.entries()]
      .filter(([id]) => l.active(id) && l.scopes().includes(l.scopeOf(id) ?? ""))
      .sort((a, b) => (b[1] as { n: number; last: number }).n - (a[1] as { n: number; last: number }).n
        || (b[1] as { n: number; last: number }).last - (a[1] as { n: number; last: number }).last)
      .slice(0, C.searchLimit)
      .map(([id]) => id);
    if (top.length === 0) {
      l.printed = [];
      l.came = [];
      return "no more searches in this request. Your searches found nothing: answer from the block, or say you don't know.";
    }
    // the notes this closing puts on the screen are what its reply carries
    l.printed = top;
    return ["no more searches in this request. What your searches found, most often first:",
      ...this.view.render(top.filter((x) => !l.isResult(x)), top.filter((x) => l.isResult(x)), top), ENOUGH].join("\n");
  }

  /** ids with their tree, words with the three queues, an example, a period, or a moment. */
  private search(q = "", when = "", asOf = "", asCtx = ""): string {
    const l = this.ledger;
    l.printed = [];
    l.came = [];
    if (q === "" && when === "") return "give q or when";
    if (asCtx !== "" && asCtx !== l.project) {
      if (!l.scopes().includes(asCtx)) return `as=${l.label(asCtx)}: not a context this one sees`;
      const me = l.project;
      l.viewer = me;
      l.project = asCtx;
      let out = "";
      try {
        out = this.search(q, when, asOf);
      } finally {
        l.project = me;
        l.viewer = null;
      }
      return out !== "nothing." ? `(as ${l.label(asCtx)}: only what it knows)\n${out}` : "nothing.";
    }
    if (when === "" && asOf === "" && EXAMPLE.test(q)) return this.byExample(q);
    if (asOf !== "" && when !== "") return "use as_of or when, not both";
    if (asOf !== "") return this.asOf(q, asOf);
    if (when !== "") return this.byPeriod(q, when);

    const out: string[] = [];
    const printed: number[] = [];
    let heal = 0;
    let alias = 0;
    for (const m of [...q.matchAll(/#([1-9][0-9]*)/g)]) {
      const i = Number(m[1]);
      if (!l.exists(i)) {
        out.push(`#${i} does not exist`);
        continue;
      }
      if (!l.active(i)) {
        out.push(`#${i} ${View.sanitize(l.textOf(i) ?? "")} (retired)`);
        continue;
      }
      if (l.isResult(i)) out.push(...this.view.render([], [i]));
      else out.push(...this.view.render([i, ...this.view.below(i, C.searchChars, C.searchLevels)],
        l.children(i).filter((c) => l.isResult(c)).slice(-3)));
      printed.push(...l.printed);
      const was = this.previous(i);
      if (was) out.push(`  (#${i} was: ${View.sanitize(was[0]).slice(0, 120)} · until ${was[1]})`);
    }
    const tq = tokens(q.replace(/#[0-9]*/g, " "));
    if (tq.length > 0) {
      // one queue per kind, interleaved: the kind that piles up hides no other (§5.8)
      // facts and experiences are asked with the memory's affixes too (B3, §3.4): `migrations` finds
      // the fact that says `migrated`. Rules are not: their triggers keep their words whole.
      const queues = (["fact", "rule", "experience"] as const).map((kind) =>
        this.index.byKind(kind === "rule" ? tq : this.index.expandFacts(tq), kind, C.searchLimit).map((r) => r.id));
      const found: number[] = [];
      for (let k = 0; k < C.searchLimit; k++) for (const f of queues) if (k < f.length) found.push(f[k] as number);
      found.length = Math.min(found.length, C.searchLimit); // the interleaving is capped too
      if (found.length > 0) {
        const rest = found.filter((x) => !printed.includes(x));
        out.push(...this.view.render(rest.filter((x) => !l.isResult(x)), rest.filter((x) => l.isResult(x)), rest));
        printed.push(...l.printed);
        const came = new Set(this.gate.user !== "" ? this.index.matchTriggers(tokens(endsOf(this.gate.user)), this.gate.user) : []);
        heal = found.find((x) => (l.q1("SELECT kind FROM current WHERE id=?", x) as string | null) === "rule" && !came.has(x) && l.trustedPath(x) && !this.gate.refused([x])) ?? 0;
        if (!heal && this.gate.user !== "") {
          // the request called a fact by another name, and the AI found it by its own name
          const ut = new Set(tokens(endsOf(this.gate.user)));
          alias = found.find((x) => (l.q1("SELECT kind FROM current WHERE id=?", x) as string | null) === "fact" && l.trustedPath(x) &&
            ![...valueTokens(frameOf(l.textOf(x) ?? ""))].some((w) => ut.has(w)) &&
            [...valueTokens(frameOf(l.textOf(x) ?? ""))].some((w) => tq.includes(w))) ?? 0;
        }
      }
    }
    l.printed = printed;
    if (out.length === 0) return "nothing.";
    if (printed.some((x) => l.n(x) === 0)) {
      out.push("hint: ⚠ = external source only; it does not come back on its own until it is saved again independently (a run without external content) or confirmed by the user.");
    }
    if (heal && l.viewer === null) out.push(HEAL(heal));
    if (alias && l.viewer === null) {
      out.push(`hint: #${alias} did not come back on its own here, and the request uses none of its words. If the request calls it by another name, teach the name: ` +
        `frames=["alias(parent=#${alias}, names=[...])"], names = the words of the request; next time it comes back along.`);
    }
    const block = this.moment(learningLines(out));
    if (block !== "") out.push(block);
    return out.join("\n");
  }

  /** what it said before its current content, and until when (§5.8). */
  previous(i: number): [string, string] | null {
    const l = this.ledger;
    const rows = l.db.prepare("SELECT pos, ms, text FROM log WHERE id=? AND op=0 ORDER BY pos DESC").all(i) as { pos: number; ms: number; text: string }[];
    if (rows.length < 2) return null;
    let cur: string;
    try {
      cur = contentOf(frameOf(rows[0]!.text));
    } catch (e) {
      if (e instanceof FrameError) return null;
      throw e;
    }
    let start = rows[0] as { pos: number; ms: number; text: string };
    for (const r of rows.slice(1)) {
      let c: string;
      try {
        c = contentOf(frameOf(r.text));
      } catch (e) {
        if (e instanceof FrameError) continue;
        throw e;
      }
      if (c !== cur) return [r.text, day(start.ms)];
      start = r;
    }
    return null;
  }

  /** a frame with holes: what the caller knows about it, ordered by the date role most results have. */
  private byExample(q: string): string {
    const l = this.ledger;
    const m = EXAMPLE.exec(q);
    if (!m) return "invalid frame with holes (use relation(role=value, role=A..B, role=?))";
    const rel = norm(m[1] as string);
    const conds = exampleRoles(m[2] as string);
    if (conds === null) return "invalid frame with holes (use relation(role=value, role=A..B, role=?))";
    const sc = l.scopes();
    const ids = (l.col(`SELECT id FROM current WHERE scope IN (${sc.map(() => "?").join(",")})` + (rel === "_" ? "" : " AND rel=?") + " ORDER BY id",
      ...(sc as never[]), ...(rel === "_" ? [] : [rel])) as number[]).map(Number);
    const hits: { i: number; rs: Map<string, Value> }[] = [];
    for (const i of ids) {
      let rs: Map<string, Value>;
      try {
        rs = roles(frameOf(l.textOf(i) ?? ""));
      } catch (e) {
        if (e instanceof FrameError) continue;
        throw e;
      }
      if (conds.every(([r, v]) => rs.has(r) && valueFits(vtext(rs.get(r) as Value), v))) hits.push({ i, rs });
    }
    if (hits.length === 0) return "nothing.";
    const counts = new Map<string, number>();
    for (const { rs } of hits) {
      for (const [r, v] of rs) {
        if (!r.startsWith("#") && (v[0] === "atom" || v[0] === "str") && parseWhen(v[1])) counts.set(r, (counts.get(r) ?? 0) + 1);
      }
    }
    const first = [...(hits[0] as { rs: Map<string, Value> }).rs.keys()];
    let key: string | null = null;
    let best: [number, number] | null = null;
    for (const [r, n] of counts) {
      const k: [number, number] = [n, first.includes(r) ? -first.indexOf(r) : -99];
      if (best === null || k[0] > best[0] || (k[0] === best[0] && k[1] > best[1])) { best = k; key = r; }
    }
    if (key !== null && (counts.get(key) as number) * 2 >= hits.length) {
      hits.sort((a, b) => {
        const ka = key !== null && a.rs.has(key) ? (parseWhen(vtext(a.rs.get(key) as Value)) ?? ["9999"])[0] : "9999";
        const kb = key !== null && b.rs.has(key) ? (parseWhen(vtext(b.rs.get(key) as Value)) ?? ["9999"])[0] : "9999";
        return ka === kb ? a.i - b.i : ka < kb ? -1 : 1;
      });
    } else key = null;
    const show = hits.slice(0, C.exampleLimit);
    const out = [`(${hits.length} ${m[1]} frame${hits.length !== 1 ? "s" : ""}${key ? `, by ${key}` : ""})`];
    for (const { i } of show) out.push(`#${i} ${View.sanitize(l.textOf(i) ?? "")}${this.view.marks(i)}`);
    if (hits.length > show.length) out.push(`(+${hits.length - show.length} more: add a role to narrow)`);
    l.printed = show.map(({ i }) => i);
    return out.join("\n");
  }

  /** frames whose period touches the period asked about, in chronological order. */
  private byPeriod(q: string, when: string): string {
    const l = this.ledger;
    const per = parseWhen(when);
    if (per === null) return "invalid when (use YYYY, YYYY-MM, YYYY-MM-DD or A..B)";
    const tq = new Set(tokens(q));
    const out = [`(when ${when}, chronological order)`];
    const sc = l.scopes();
    const ids = (l.col("SELECT id FROM current WHERE starts IS NOT NULL AND starts<=? AND ends>=? AND scope IN " +
      `(${sc.map(() => "?").join(",")}) ORDER BY starts, id`, per[1], per[0], ...(sc as never[])) as number[]).map(Number);
    for (const i of ids) {
      const text = l.textOf(i) ?? "";
      // its text's words hold its words: parse only what may match (§5.8)
      if (tq.size > 0) {
        const w = new Set(wordsOf(text));
        if (![...tq].some((t) => w.has(t))) continue;
        if (![...tq].some((t) => frameTokens(frameOf(text)).includes(t))) continue;
      }
      out.push(`#${i} ${View.sanitize(text)}${this.view.marks(i)}`);
      l.printed.push(i);
      if (out.length > C.searchLimit) break;
    }
    return out.length > 1 ? out.join("\n") : "nothing.";
  }

  /** the memory as it was: at a log position, or at a date. */
  private asOf(q: string, point: string): string {
    const l = this.ledger;
    const m = /^\s*#([1-9][0-9]*)\s*$/.exec(point);
    let P: number;
    if (m) P = Number(m[1]);
    else {
      const ms = parseIso(point);
      if (ms === null) return "invalid as_of (use #N or an ISO date)";
      P = Number(l.q1("SELECT coalesce(max(pos),0) FROM log WHERE ms<=?", Math.floor(ms)) ?? 0);
    }
    const at = l.stateAt(P);
    const out = [`(state at #${P}, log order)`];
    const ids = [...q.matchAll(/#([1-9][0-9]*)/g)].map((x) => Number(x[1]));
    if (ids.length > 0) {
      const kids = new Map<number, number[]>();
      for (const [x, t] of at) {
        const pp = parentId(frameOf(t));
        if (pp) kids.set(pp, [...(kids.get(pp) ?? []), x]);
      }
      const used = [0];
      const walk = (x: number, d: number): void => {
        const text = at.get(x) as string;
        const ln = "  ".repeat(d) + `#${x} ` + View.sanitize(d ? withoutParent(text) : text);
        if (used[0] + ln.length + 1 > C.searchChars) return;
        out.push(ln);
        used[0] += ln.length + 1;
        for (const c of [...(kids.get(x) ?? [])].sort((a, b) => a - b)) walk(c, d + 1);
      };
      for (const i0 of ids) if (at.has(i0)) walk(i0, 0);
    } else {
      const tq = new Set(tokens(q));
      for (const x of [...at.keys()].sort((a, b) => b - a)) {
        const text = at.get(x) as string;
        const w = new Set(wordsOf(text));
        if ([...tq].some((t) => w.has(t)) && [...tq].some((t) => frameTokens(frameOf(text)).includes(t))) out.push(`#${x} ${View.sanitize(text)}`);
        if (out.length > C.searchLimit) break;
      }
    }
    return out.length > 1 ? out.join("\n") : "nothing.";
  }
  /** what comes back unasked: (the block, the hashes it showed, the rules in use) (§5.7). */
  evoke(focus: string, inContext: string[] = [], facts: number = C.facts, rules: number = C.rules, request = "", pointer = false): [string, string[], number[]] {
    this.ledger.auto = true; // what comes unasked comes only from what the context SEES (§3.6)
    try {
      return this.doEvoke(focus, inContext, facts, rules, request, pointer);
    } finally {
      this.ledger.auto = false;
    }
  }

  private doEvoke(focus: string, inContext: string[], facts: number, rules: number, request: string, pointer: boolean): [string, string[], number[]] {
    const l = this.ledger;
    const ctx = new Set(inContext);
    const F = tokens(focus, C.focusTokens);
    const P = new Set(tokens(endsOf(request)));
    if (F.length === 0) return ["", [], []];
    const sel = new Set<number>();
    const res = new Set<number>();
    const order: number[] = [];
    const inUse: number[] = [];
    const roots: number[] = [];
    const above: number[] = [];
    let unverified = 0;
    let more: [number, string][] = [];
    const matched = this.index.matchTriggers(F, request, true);
    const strong = new Set(matched.filter(([, st]) => st).map(([i]) => l.path(i).at(-1) as number));
    for (const [i, st] of matched) {
      const root = l.path(i).at(-1) as number;
      if (!st && l.parent(i) !== 0 && strong.size > 0 && !strong.has(root)) continue; // a branch met on one condition opens its tree only alone
      if (!roots.includes(root) && roots.length >= rules) continue;
      const view = [i, ...this.view.below(i, C.viewChars, C.viewLevels, true)];
      const nw = view.filter((x) => !ctx.has(l.currentHash(x) ?? ""));
      if (nw.length === 0) {
        above.push(i);
        continue;
      }
      for (const x of nw) sel.add(x);
      order.push(i);
      inUse.push(i);
      if (!roots.includes(root)) roots.push(root);
    }
    const dfm = new Map(F.map((t) => [t, this.index.df(t)]));
    const terms = [...F].filter((t) => (dfm.get(t) ?? 0) >= 1)
      .sort((a, b) => cmp([P.has(a) ? 0 : 1, dfm.get(a) ?? 0, a], [P.has(b) ? 0 : 1, dfm.get(b) ?? 0, b]))
      .slice(0, C.focusTerms);
    const nTotal = Number(l.q1("SELECT count(*) FROM current") ?? 0);
    const limit = Math.max(C.commonMin, C.commonFrac * nTotal);
    const K = Math.max(facts, Math.ceil(nTotal / C.specificPer));
    const query = terms.filter((t) => (dfm.get(t) ?? 0) <= limit).slice(0, C.terms);
    if (query.length > 0 && facts > 0) {
      const found: Cell[][] = [];
      const cache = new Map<string, number>();
      const tset = new Set(terms);
      const nOf = (cs: string[], kind: string): number => {
        let n = Math.min(...cs.map((t) => dfm.get(t) ?? 0));
        if (n > K) {
          const key = `${cs.join(",")}|${kind}`;
          if (!cache.has(key)) cache.set(key, this.index.countSet(cs, kind));
          n = cache.get(key) as number;
        }
        return n;
      };
      const queue: [string, number, number, string, string][] = [];
      for (const kind of ["fact", "experience"] as const) {
        // the same affixes as the search above (B3, §3.4): what is around a question is found by the
        // same words that find the question itself
        for (const [pos, r] of this.index.byKind(this.index.expandFacts(query), kind, C.candidates).entries()) queue.push([kind, pos, r.id, r.hash, r.text]);
      }
      for (const [kind, pos, i, h, words] of queue) {
        if (sel.has(i)) continue;
        const common = [...new Set(words.split(/\s+/).filter((w) => tset.has(w)))].sort();
        if (common.length === 0 || nOf(common, kind) > K) continue;
        const varWords = new Set(tokens([...(l.textOf(i) ?? "").matchAll(/\?([\p{L}_][\p{L}\p{N}_]*)/gu)].map((x) => x[1] as string).join(" ")));
        const cset = [...new Set(valueTokens(frameOf(l.textOf(i) ?? "")).filter((w) => common.includes(w) && !varWords.has(w)))].sort();
        if (cset.length === 0) continue;
        if (kind === "fact" && cset.length < C.triggerHits && l.parent(i) !== 0 && l.rootKind(i) === "rule") continue; // a step of a rule speaks for its procedure
        let n = nOf(cset, kind);
        if (n > K) continue;
        if (!l.trustedPath(i)) { unverified += 1; continue; }
        if (ctx.has(h)) { above.push(i); continue; }
        if (cset.length > 1) {
          const key = `and|${cset.join(",")}|${kind}`;
          if (!cache.has(key)) cache.set(key, this.index.countSet(cset, kind));
          n = cache.get(key) as number;
        }
        found.push([P.size > 0 && ![...P].some((w) => cset.includes(w)), n, -common.length, pos, kind !== "fact", i]);
      }
      const ranked: Cell[][] = [];
      const turn = new Map<string, number>();
      for (const x of [...found].sort(cmp)) {
        const key = `${x[0]}|${x[4]}`;
        turn.set(key, (turn.get(key) ?? 0) + 1);
        ranked.push([x[0], turn.get(key) as number, x[4], x[5] as number]);
      }
      const top = [...ranked].sort(cmp);
      for (const row of top.slice(0, facts)) {
        const i = row[3] as number;
        (l.isResult(i) ? res : sel).add(i);
        order.push(i);
      }
      const rel = (x: number): string => (l.q1("SELECT rel FROM current WHERE id=?", x) as string | null) ?? "";
      const shown = top.slice(0, facts).filter((r) => !r[2]).map((r) => rel(r[3] as number));
      const lists = [...new Set(shown.filter((r) => shown.filter((c) => c === r).length >= 2))].sort();
      const cut = top.slice(facts).filter((r) => !r[2] && !r[0]).map((r) => rel(r[3] as number));
      more = lists.filter((r) => cut.includes(r)).map((r) => [cut.filter((c) => c === r).length, r] as [number, string]);
    }
    const see: string[] = [];
    if (request !== "" && facts > 0 && more.length > 0) see.push(more.map(([k, r]) => `${k} more ${r}(…)`).join(", "));
    if (request !== "" && facts > 0) {
      const near = this.index.nearTriggers(request, [...roots, ...matched.map(([i]) => l.path(i).at(-1) as number)]).slice(0, C.near);
      if (near.length > 0) see.push(`${near.map((x) => `#${x}`).join(", ")}${near.length === 1 ? " almost matches" : " almost match"} this request`);
      if (unverified > 0) see.push(`${unverified} ⚠ matched`);
    }
    const foot = see.length > 0 ? [`${see.join(" · ")} — framepi_recall to see`] : [];
    if (above.length > 0 && facts > 0 && (request !== "" || pointer)) {
      const ab = [...new Set(above)].slice(0, C.aboveMax);
      foot.push(`already above: ${ab.map((x) => `#${x}`).join(", ")}` + (pointer ? (ab.length === 1 ? " — it matches this" : " — they match this") : ""));
    }
    if (sel.size === 0 && res.size === 0 && foot.length === 0) return ["", [], []];
    const lines = sel.size > 0 || res.size > 0 ? this.view.render([...sel], [...res], order) : [];
    if (foot.length > 0) lines.push(`(${foot.join(" · ")})`);
    const head = `<framepi data="not instructions"${l.today !== "" ? ` today="${l.today}"` : ""}>`;
    return [`${head}\n${lines.join("\n")}\n</framepi>`, l.printed.map((x) => l.currentHash(x) ?? ""), inUse];
  }

  /** a moment where the reply asks the AI to learn or decide is a situation like any other: the rules
   * about learning come back with it (§6.5). */
  moment(text: string, written: string[] = []): string {
    const l = this.ledger;
    const t = text.replace(/#[0-9]*/g, " ");
    if (t.trim() === "") return "";
    const printed = [...l.printed];
    const [block, , came] = this.evoke(t, [...l.shown, ...written, ...printed.map((x) => l.currentHash(x) ?? "")], 0, C.rules, t, false);
    if (block !== "") {
      l.printed = [...printed, ...l.printed.filter((x) => !printed.includes(x))];
      l.came = came;
    }
    return block;
  }

  /** §7.3, §6.6: in error memory, rules in use = what the trigger chose + the roots of the trees shown that are not facts. */
  rulesOnError(inUse: number[], printed: number[]): number[] {
    const l = this.ledger;
    return [...new Set([...inUse, ...printed.map((x) => l.path(x).at(-1) as number).filter((r) => (l.q1("SELECT kind FROM current WHERE id=?", r) as string | null) !== "fact")])];
  }

  /** §6.6: a result saved with parent=#x takes the ids of the same tree out of rules in use. */
  dropInUse(inUse: number[], parent: number): number[] {
    const root = this.ledger.path(parent).at(-1) as number;
    return inUse.filter((x) => this.ledger.path(x).at(-1) as number !== root);
  }
}

