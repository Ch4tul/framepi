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

/** 1.1.1 (A9): the answer to a search that found nothing and is made again in the same run */
export const NOTHING_AGAIN = "nothing (same search as before).";
/** A13.2: a word search that found nothing says so by the counts (`boiling 0 · water 0`), which is
 * what gives the model leave to stop — so "found nothing" is now a shape, not one word. */
export const NOTHING_MARK = "none of these words is in the notes";
export const foundNothing = (text: string): boolean =>
  text === "nothing." || (text.startsWith("matches:") && text.includes(NOTHING_MARK));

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
   * the answer of `framepi_recall`. A search that found nothing, made again in the same run (the same words in any case
   * or order, the same when, as_of and as), says so (1.1.1, A9): a bare "nothing." left the context unchanged, and a model
   * decoding greedily repeated the same call without end. Only the fact is shown; the model decides what to do with it.
   */
  recall(q = "", when = "", asOf = "", asCtx = ""): string {
    const out = this.search(q, when, asOf, asCtx);
    if (!foundNothing(out)) return out;
    const t = [...new Set(tokens(q))].sort();
    const key = [t.length > 0 ? t.join(" ") : q, when, asOf, asCtx].join("\u0001");
    if (this.ledger.emptySearches.has(key)) return NOTHING_AGAIN;
    this.ledger.emptySearches.add(key);
    return out;
  }

  /** A13.4: a recall answer says the day of every note it brings. The block does not (A13.5 keeps
   * it there only where two notes claim the same thing), so the flag is on for the answer and off
   * for the block, and one renderer serves both. */
  private search(q = "", when = "", asOf = "", asCtx = ""): string {
    const was = this.ledger.noted;
    this.ledger.noted = true;
    try {
      return this.doSearch(q, when, asOf, asCtx);
    } finally {
      this.ledger.noted = was;
    }
  }

  /** ids with their tree, words with the three queues, an example, a period, or a moment. */
  private doSearch(q = "", when = "", asOf = "", asCtx = ""): string {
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
        out = this.doSearch(q, when, asOf);
      } finally {
        l.project = me;
        l.viewer = null;
      }
      return foundNothing(out) ? "nothing." : `(as ${l.label(asCtx)}: only what it knows)\n${out}`;
    }
    if (when === "" && asOf === "" && EXAMPLE.test(q)) return this.byExample(q);
    if (asOf !== "" && when !== "") return "use as_of or when, not both";
    if (asOf !== "") return this.asOf(q, asOf);
    if (when !== "") return this.byPeriod(q, when);

    const out: string[] = [];
    const printed: number[] = [];
    const found: number[] = [];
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
    // A13.3: a search that is a name, or a relation, is answered with the whole set of it, oldest
    // first — counting and listing stops being a walk over #n. Only when the query is nothing but
    // that word: a query with an id or two in it says what it says.
    if (tq.length > 0 && !/#[0-9]/.test(q)) {
      const closed = this.closedSet(q.trim(), tq);
      if (closed !== null) return closed;
    }
    if (tq.length > 0) {
      // one queue per kind, interleaved: the kind that piles up hides no other (§5.8)
      const queues = (["fact", "rule", "experience"] as const).map((kind) => this.index.byKind(tq, kind, C.searchLimit).map((r) => r.id));
      for (let k = 0; k < C.searchLimit; k++) for (const f of queues) if (k < f.length) found.push(f[k] as number);
      found.length = Math.min(found.length, C.searchLimit); // the interleaving is capped too
      if (found.length > 0) {
        // A13.2: the first line is the coverage the index already has: what each word has, how many
        // have all of them, how many are shown of those. It is what ends a search — the rule that
        // used to end it ("search again in other words") never ended anything.
        out.unshift(this.coverage(tq, []));
        const rest = found.filter((x) => !printed.includes(x));
        out.push(...this.view.render(rest.filter((x) => !l.isResult(x)), rest.filter((x) => l.isResult(x)), rest));
        printed.push(...l.printed);
      }
    }
    l.printed = printed;
    // A13.2: a search that found nothing answers with the counts, not with a bare "nothing.":
    // `boiling 0 · water 0` is the evidence that the memory has no say here (the I4 finding) and
    // that other words may (the F4 finding). A search with no words to count still says "nothing.".
    if (out.length === 0) return tq.length > 0 ? this.coverage(tq, []) : "nothing.";
    // A13.2 again: the coverage line counts what was shown, now that we know it.
    const at = out.findIndex((x) => x.startsWith("matches:"));
    if (at >= 0) out[at] = this.coverage(tq, printed);
    out.push(...this.maintenance(printed, found, tq));
    const block = this.moment(learningLines(out));
    if (block !== "") out.push(block);
    return out.join("\n");
  }

  /**
   * A11/A13.6 — what a search teaches besides the notes. The ⚠ line stays in the answer and is said
   * once per request; the HEAL and the alias tip leave the answer and ride with the checks at the
   * end of the request, once per note. The same for every answer shape, the closed set included:
   * a search that is a name teaches the same thing, and twelve copies of one tip in twelve answers
   * taught nothing (257 tips in 125 questions, 60 of them the same #n).
   */
  private maintenance(printed: number[], found: number[], tq: string[]): string[] {
    const l = this.ledger;
    const out: string[] = [];
    if (printed.some((x) => l.n(x) === 0) && !l.warn.said) {
      l.warn.said = true;
      out.push("hint: ⚠ = external source only; it does not come back on its own until it is saved again independently (a run without external content) or confirmed by the user.");
    }
    const came = new Set(this.gate.user !== "" ? this.index.matchTriggers(tokens(endsOf(this.gate.user)), this.gate.user) : []);
    const heal = found.find((x) => (l.q1("SELECT kind FROM current WHERE id=?", x) as string | null) === "rule" &&
      !came.has(x) && l.trustedPath(x) && !this.gate.refused([x])) ?? 0;
    if (heal && l.viewer === null) l.tips.set(heal, HEAL(heal));
    else if (this.gate.user !== "" && l.viewer === null) {
      // the request called a fact by another name, and the search found it by its own name
      const ut = new Set(tokens(endsOf(this.gate.user)));
      const alias = found.find((x) => (l.q1("SELECT kind FROM current WHERE id=?", x) as string | null) === "fact" && l.trustedPath(x) &&
        ![...valueTokens(frameOf(l.textOf(x) ?? ""))].some((w) => ut.has(w)) &&
        [...valueTokens(frameOf(l.textOf(x) ?? ""))].some((w) => tq.includes(w))) ?? 0;
      if (alias) l.tips.set(alias, `hint: #${alias} did not come back on its own here, and the request uses none of its words. If the request calls it by another name, teach the name: ` +
        `frames=["alias(parent=#${alias}, names=[...])"], names = the words of the request; next time it comes back along.`);
    }
    return out;
  }

  /**
   * A13.2 — the first line of a word search, and of the block: what the memory holds for each word
   * of the query, how many notes hold all of them, how many are shown of those that hold any. The
   * format is the one a person reading a search result already knows (`0 matches for x`, `showing
   * 12 of 41`), so it needs no rule in the protocol to be acted on: `all 1 · shown 1 of 1` closes a
   * question, `boiling 0 · water 0` says the memory has nothing to search in, and `Klometh 9 ·
   * shown 5 of 9` says there is more to ask for. Counts are active notes of the scopes this one
   * sees, by the same match the search makes, so the number is checkable with the search itself.
   */
  coverage(terms: string[], shownIds: number[]): string {
    let words = [...new Set(terms.map((w) => w.trim()).filter((w) => w !== ""))];
    if (words.length === 0) return "";
    // words of two and three letters carry no question in any of the languages here (`the`, `is`,
    // `a`): they fill the line and say nothing. They stay when the question has nothing else.
    const long = words.filter((w) => [...w].length >= 4);
    if (long.length >= 3) words = long;
    let counts = words.map((w) => [w, this.index.countWords([w])] as [string, number]);
    // uma palavra curta que não tem nenhuma nota (the, is, of) é mobília: diz 0 de uma coisa que
    // ninguém perguntou. Uma curta que tem notas fica — pode ser a pergunta (`car`, `bus`, `pai`).
    const kept = counts.filter(([w, n]) => [...w].length >= 4 || n > 0);
    if (kept.length > 0) { counts = kept; words = kept.map(([w]) => w); }
    const all = this.index.countWords(words, "AND");
    const anyIds = new Set(this.index.idsWith(words));
    const shown = shownIds.filter((i) => anyIds.has(i)).length;
    // the rare words first, and the longer of them first: `broken 0 · target 0` is the question,
    // `the 0` is furniture.
    const rare = [...counts].sort((a, b) => a[1] - b[1] || [...b[0]].length - [...a[0]].length || (a[0] < b[0] ? -1 : 1));
    const cut = rare.slice(0, C.coverageWords);
    const rest = rare.length > cut.length ? " · …" : "";
    const listed = cut.map(([w, n]) => `${w} ${n}`).join(" · ");
    // nothing of what was asked is in the notes: said plainly, because that is the case where the
    // memory has no say and the model answers from what it knows (the I4 finding, 7 of 10 losses).
    if (anyIds.size === 0) return `matches: ${listed}${rest} · none of these words is in the notes · shown ${shownIds.length}`;
    return `matches: ${listed}${rest} · all ${all} · shown ${shown} of ${anyIds.size}`;
  }

  /**
   * A13.3 — the query is nothing but a name, or nothing but a relation: answer with the whole set
   * of it, oldest first, up to C.countLimit, and let the coverage line say what is left. "Quantos
   * amigos têm papagaio" was answered by walking #n one friend at a time until the tool cap; the
   * closed set is what makes counting a question with an answer.
   */
  private closedSet(cand: string, tq: string[]): string | null {
    const l = this.ledger;
    if (tq.length === 0 || tq.length > 3 || cand.includes("#")) return null;   // a query with an id in it says what it says
    const found = this.index.byRel(cand).length > 0 ? this.index.byRel(cand) : this.index.byValue(cand);
    if (found.length === 0) return null;
    const ids = found.slice(0, C.countLimit);
    const show = ids.filter((i) => !l.isResult(i));
    const res = ids.filter((i) => l.isResult(i));
    const head = this.view.render(show, res, show);
    const line = `matches: ${cand} ${found.length} · all ${found.length} · shown ${l.printed.length} of ${found.length}` +
      (found.length > ids.length ? " (add a role or a when to narrow)" : "");
    // the closed set answers with the same epilogue as any other search: the ⚠ once, and the tips
    // that belong to the end of the request.
    return [line, ...head, ...this.maintenance(l.printed, ids, tq)].join("\n");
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
        for (const [pos, r] of this.index.byKind(query, kind, C.candidates).entries()) queue.push([kind, pos, r.id, r.hash, r.text]);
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
    // A13.2: the block says what the request's words cover before it shows the notes it picked, so
    // "nothing here" is said by the evidence and not by a rule the model has to obey.
    if (lines.length > 0) {
      const asked = [...new Set(tokens(endsOf(request)))];
      lines.unshift(this.coverage(asked.length > 0 ? asked : query, l.printed));
    }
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

