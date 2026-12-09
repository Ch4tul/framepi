// INDEX — which rule the situation calls, what a frame is related to, what a rule scored (§5.4).
// Ported from reference/ref104.py. The order of the reference is the order of the answer: the same
// points must come out the same in every run, so the sort is total and does not depend on time.
import { C } from "./config.ts";
import { endsOf, norm, tokens, unspaced } from "./language.ts";
import { canon, frameOf, type Value } from "./frames.ts";
import { conditionWords, decodeConditions, diff, frameTokens, hasTrigger, isDoubling, kindOf, leafTokens, leaves, outcomeOf, parentId, pathName, roles, triggerWords, valueTokens, vtext, type Alt } from "./terms.ts";
import { Affixes, overlap, wordHits, type Known } from "./learn.ts";
import type { Conditions } from "./terms.ts";
import type { Ledger } from "./ledger.ts";

/** rules that match a situation: [(id, strong)] — strong = two or more conditions met. */
export type Hit = [id: number, strong: boolean];
/** what a new frame duplicates: (the frame, what differs there, other duplicates). */
export type Similar = [id: number, path: string | null, dups: number[]] | null;
/** a family of experiences and the rule that covers them. */
export type Pattern = [family: number[], covers: number] | null;
/** what to look at when a rule's failures doubled. */
export type Review = [ok: number, fail: number, shown: number[]] | null;

/** Python compares a tuple element by element: numbers (and bools) by value, words by spelling. */
type Cell = string | number | boolean;
const cmpCell = (x: Cell, y: Cell): number => {
  if (typeof x === "number" || typeof x === "boolean") {
    const nx = Number(x);
    const ny = Number(y);
    return nx === ny ? 0 : nx < ny ? -1 : 1;
  }
  const sx = String(x);
  const sy = String(y);
  return sx === sy ? 0 : sx < sy ? -1 : 1;
};
const isKnown = (x: unknown): x is Known => Array.isArray(x) && x.length === 5 && x[0] instanceof Map;

const cmp = (a: Cell[], b: Cell[]): number => {
  for (let k = 0; k < a.length; k++) {
    const r = cmpCell(a[k] as Cell, b[k] as Cell);
    if (r !== 0) return r;
  }
  return 0;
};

export class Index {
  readonly ledger: Ledger;
  readonly affixes: Affixes;

  constructor(ledger: Ledger) {
    this.ledger = ledger;
    this.affixes = new Affixes(ledger);
  }

  /** in how many frames of the file a term appears — the rarity that makes a trigger word worth hitting. */
  df(t: string): number {
    return Number(this.ledger.q1("SELECT doc FROM fts_vocab WHERE term=?", t) ?? 0);
  }

  /** a MATCH expression from tokens: quotes keep FTS5 syntax out of a word that contains one. */
  matchSql(terms: string[], op = "OR"): string {
    return `(${terms.map((t) => `"${t}"`).join(` ${op} `)})`;
  }

  /** [(id, hash, indexed words)] of the visible frames of a kind with some of the terms, best first. */
  byKind(terms: string[], kind: string, limit: number): { id: number; hash: string; text: string }[] {
    const sc = this.ledger.scopes();
    return this.ledger.db
      .prepare(
        `SELECT b.rowid AS id, a.hash AS hash, b.text AS text FROM fts b JOIN current a ON a.id=b.rowid
         WHERE fts MATCH ? AND a.scope IN (${sc.map(() => "?").join(",")}) AND a.kind=?
         ORDER BY bm25(fts) ASC, (a.scope<>?) ASC, b.rowid DESC LIMIT ?`
      )
      .all(this.matchSql(terms), ...(sc as never[]), kind, this.ledger.project, limit) as { id: number; hash: string; text: string }[];
  }

  countSet(terms: string[], kind: string): number {
    const sc = this.ledger.scopes();
    return Number(
      this.ledger.q1(
        `SELECT count(*) FROM fts b JOIN current a ON a.id=b.rowid WHERE fts MATCH ? AND a.scope IN (${sc.map(() => "?").join(",")}) AND a.kind=?`,
        this.matchSql(terms, "AND"), ...sc, kind
      ) ?? 0
    );
  }

  /** A13.2: how many active notes of the visible scopes have some (op OR) or every (op AND) of
   * these words — the same match the search itself makes, so the number is the one the model can
   * check with the search it has. */
  countWords(terms: string[], op = "OR"): number {
    if (terms.length === 0) return 0;
    const sc = this.ledger.scopes();
    return Number(this.ledger.q1(
      `SELECT count(*) FROM fts b JOIN current a ON a.id=b.rowid WHERE fts MATCH ? AND a.scope IN (${sc.map(() => "?").join(",")})`,
      this.matchSql(terms, op), ...(sc as never[])
    ) ?? 0);
  }

  /** A13.2: the ids of the active notes that have some of these words — the same match as the search. */
  idsWith(terms: string[]): number[] {
    if (terms.length === 0) return [];
    const sc = this.ledger.scopes();
    return (this.ledger.db.prepare(
      `SELECT b.rowid AS id FROM fts b JOIN current a ON a.id=b.rowid WHERE fts MATCH ? AND a.scope IN (${sc.map(() => "?").join(",")}) ORDER BY b.rowid`
    ).all(this.matchSql(terms), ...(sc as never[])) as { id: number }[]).map((r) => Number(r.id));
  }

  /** A13.3: every active note that carries this whole value (a name, a place, a list item), oldest
   * first. Counting and listing stops being a walk over `#n` when the value itself is the question. */
  byValue(value: string): number[] {
    const want = norm(value).trim();
    if (want === "" || this.countWords(tokens(want)) === 0) return [];   // o índice já sabe que nenhuma nota tem estas palavras
    const sc = this.ledger.scopes();
    const ids = (this.ledger.col(`SELECT id FROM current WHERE scope IN (${sc.map(() => "?").join(",")}) ORDER BY id`,
      ...(sc as never[])) as number[]).map(Number);
    const out: number[] = [];
    for (const id of ids) {
      try {
        for (const [, v] of roles(frameOf(this.ledger.textOf(id) ?? ""))) {
          const w = v[0] === "list" ? (v[1] as Value[]).map((x) => norm(vtext(x))) : [norm(vtext(v))];
          if (w.some((x) => x === want)) { out.push(id); break; }
        }
      } catch { /* a note we cannot read is not a hit */ }
    }
    return out;
  }

  /** A13.3: every active note of a relation, oldest first. */
  byRel(rel: string): number[] {
    const sc = this.ledger.scopes();
    return (this.ledger.col(`SELECT id FROM current WHERE rel=? AND scope IN (${sc.map(() => "?").join(",")}) ORDER BY id`,
      norm(rel), ...(sc as never[])) as number[]).map(Number);
  }

  /**
   * Possible relatives of a FACT or EXPERIENCE: visible loose frames of the same kind that share some
   * value and the relation (no value: the newest of the relation). Rules have their own — `similar`
   * compares their triggers directly (§6.2).
   */
  relatives(fr: Value, sameRel = true): number[] {
    const kind = kindOf(fr);
    const rel = norm(fr[0] === "frame" ? fr[1] : "");
    const terms = valueTokens(fr).slice(0, 12);
    if (terms.length === 0) return this.ledger.loose(kind, rel, C.candidates);
    const sc = this.ledger.scopes();
    return (this.ledger.col(
      `SELECT b.rowid FROM fts b JOIN current a ON a.id=b.rowid
         WHERE fts MATCH ? AND a.scope IN (${sc.map(() => "?").join(",")}) AND a.parent=0 AND a.kind=?` +
        (sameRel ? " AND a.rel=?" : "") + " ORDER BY bm25(fts) ASC, b.rowid DESC LIMIT ?",
      this.matchSql(terms), ...sc, kind, ...(sameRel ? [rel] : []), C.candidates
    ) as number[]).map(Number);
  }

  /** every trigger word of the file, with the rule count of each; and the rarity measure over them. */
  private triggerDoc(): { rules: [number, ReturnType<typeof decodeConditions>, string, number][]; doc: Map<string, number> } {
    const rules = this.ledger.rules();
    const doc = new Map<string, number>();
    for (const [, Cs] of rules) for (const w of conditionWords(Cs)) doc.set(w, (doc.get(w) ?? 0) + 1);
    return { rules, doc };
  }

  /**
   * Rules that match a situation, best first. With a request — any request, even "ok" or "!!!" — a
   * rule comes back only if some of its hits are words of the request: the history (earlier messages,
   * tool output) *completes* its hits, never starts them. Only with NO request (error memory: the
   * error is the situation) does the focus alone decide (§5.4).
   */
  matchTriggers(focusTokens: string[], request: string, strength: true, known?: Known): Hit[];
  matchTriggers(focusTokens: string[], request?: string, known?: Known): number[];
  matchTriggers(
    focusTokens: string[],
    request = "",
    strengthOrKnown?: true | Known,
    known?: Known
  ): number[] | Hit[] {
    const { rules, doc } = this.triggerDoc();
    const strength = strengthOrKnown === true;
    const kn = known ?? (isKnown(strengthOrKnown) ? strengthOrKnown : this.affixes.get());
    const I = (g: string): number => Math.log(1 + rules.length / ((doc.get(g) ?? 0) + 0.5));
    const hit = wordHits(doc.keys(), focusTokens, kn);
    const rq = tokens(endsOf(request));
    const scopes = this.ledger.scopes();
    const cands: (number | boolean)[][] = [];
    for (const [i, Cs, sc] of rules) {
      const met = Cs.map((c) => c.filter((a) => a.every((x) => hit.has(x)))).filter((m) => m.length > 0);
      if (met.length === 0 || !scopes.includes(sc) || met.length < Math.min(C.triggerHits, Cs.length) || !this.ledger.trustedPath(i)) continue;
      const hits = new Set<string>(met.flat(2) as string[]);
      if (request !== "" && wordHits(hits, rq, kn).size === 0) continue; // a request without tokens starts no rule
      // a condition weighs its rarest word met; the min is the word itself, so the order is total
      const pts: Cell[][] = met
        .map((m: Alt[]) => {
          const ws = m.flat() as string[];
          return [[...ws].sort()[0] as string, Math.max(...ws.map(I))] as Cell[];
        })
        .sort(cmp);
      cands.push([-pts.reduce((s, p) => s + (p[1] as number), 0), sc !== this.ledger.project, -i, met.length >= 2]);
    }
    cands.sort(cmp);
    return strength
      ? cands.map((x) => [-(x[2] as number), x[3] as boolean] as Hit)
      : cands.map((x) => -(x[2] as number));
  }

  /**
   * Rules the request ALMOST matches, to name in the block's footer (ids only): a trigger of 2+
   * conditions with one condition met by the request and another half met — a phrase of it with some
   * of its words in the request ("bring back" / "roll back").
   */
  nearTriggers(request: string, skipRoots: number[] = [], known?: Known): number[] {
    const rq = tokens(endsOf(request));
    const kn = known ?? this.affixes.get();
    const out: number[] = [];
    if (rq.length === 0) return out;
    for (const [i, Cs, sc] of this.ledger.rules()) {
      const root = this.ledger.path(i).at(-1) as number;
      if (Cs.length < 2 || !this.ledger.scopes().includes(sc) || skipRoots.includes(root)) continue;
      const hit = wordHits(conditionWords(Cs), rq, kn);
      const full = Cs.filter((c) => c.some((a) => a.every((x) => hit.has(x))));
      const half = Cs.filter((c) => !full.includes(c) && c.some((a) => a.length > 1 && a.some((x) => hit.has(x))));
      if (full.length > 0 && half.length > 0 && full.length + half.length >= C.triggerHits && this.ledger.trustedPath(i)) out.push(i);
    }
    return out;
  }

  /** the trigger words of a frame, as the index holds them. For the tests; what reads memory from
   * outside takes `current.trigger`. Not a surface to build on. */
  triggerOf(i: number): string[] {
    const enc = (this.ledger.q1("SELECT trigger FROM current WHERE id=?", i) as string | null) ?? "";
    return conditionWords(decodeConditions(enc));
  }

  /** result children of i created after the content version of i: [(id, outcome)], ascending by id. */
  resultsSinceVersion(i: number): { id: number; outcome: string }[] {
    return this.ledger.db
      .prepare("SELECT id, outcome FROM current WHERE parent=? AND kind='experience' AND id>? ORDER BY id")
      .all(i, this.ledger.sinceOf(i)) as { id: number; outcome: string }[];
  }

  /** (ok, fail) — occasions of the results of this rule since its content version; a fail is not an ok (§4.4). */
  score(i: number): [number, number] {
    const ok = new Set<string>();
    const fail = new Set<string>();
    for (const r of this.resultsSinceVersion(i)) {
      const into = r.outcome === "ok" ? ok : fail;
      for (const [se, m] of this.ledger.occasions(r.id)) into.add(`${se}|${m}`);
    }
    return [ok.size, fail.size];
  }


  /** what a new frame would duplicate, and what differs about it (§6.1). */
  similar(fr: Value): Similar {
    const l = this.ledger;
    if (parentId(fr) !== 0 || outcomeOf(fr) !== "") return null;
    if (hasTrigger(fr)) {
      const G = [...new Set(triggerWords(fr))];
      const kn = this.affixes.get();
      const loose = l.rules()
        .filter(([, , sc, par]) => l.scopes().includes(sc) && par === 0)
        .map(([i, Ci]) => [i, [...new Set(conditionWords(Ci as Conditions))]] as [number, string[]]);
      const near = wordHits(loose.flatMap(([, Gi]) => Gi), G, kn); // their trigger words that are the same word as one of this one
      let best: [number, number] | null = null; // (how much, id)
      for (const [i, Gi] of loose) {
        if (!Gi.some((g) => near.has(g)) && !Gi.some((g) => unspaced(g[0] as string))) continue;
        const x = wordHits(G, Gi, kn).size / Math.max(G.length, Gi.length, 1);
        if (x >= C.similar && (best === null || x > best[0] || (x === best[0] && i > best[1]))) best = [x, i];
      }
      return best === null ? null : [best[1], null, []];
    }
    const strong: [number, string][] = [];
    const groups = new Map<string, number[]>();
    for (const x of this.relatives(fr)) {
      if (Number(l.q1("SELECT min(pos) FROM log WHERE id=?", x) ?? 0) > l.p0) continue; // not what this call wrote
      const txt = l.textOf(x);
      if (txt === null) continue;
      const other = frameOf(txt);
      const d = diff(fr, other);
      if (d.length > 1) continue;
      const lf = leaves(fr);
      const lo = leaves(other);
      if (d.length === 1 && (!(d[0]! in lf) || !(d[0]! in lo))) strong.push([x, pathName(d[0]!)]);
      else if (d.length === 0) strong.push([x, canon(fr) === canon(other) ? "the scope" : "the spelling"]);
      else groups.set(d[0]!, [...(groups.get(d[0]!) ?? []), x]);
    }
    if (strong.length > 0) {
      const m = strong.reduce((a, b) => (cmpCell(b[0], a[0]) > 0 || (cmpCell(b[0], a[0]) === 0 && cmpCell(b[1], a[1]) > 0) ? b : a));
      return [m[0], m[1], []];
    }
    if (groups.size > 0) {
      const order = [...roles(fr).keys()];
      const many = groups.size > 1 || [...groups.values()].some((v) => v.length > 1);
      const ed = many ? l.editedPaths(norm(fr[0] === "frame" ? fr[1] : "")) : new Set<string>();
      let bestP: string | null = null;
      let bestKey: [number, number] | null = null;
      for (const p of groups.keys()) {
        const key: [number, number] = [ed.has(p) ? 1 : 0, order.indexOf(p.split(".")[0] as string)];
        if (bestKey === null || key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1])) { bestKey = key; bestP = p; }
      }
      const p = bestP as string;
      const ids = (groups.get(p) as number[]).sort((a, b) => a - b);
      if (ids.length === 1) return [ids[0] as number, pathName(p), []];
      if (ed.has(p)) return [ids.at(-1) as number, pathName(p), ids.slice(0, -1).slice(-C.duplicatesMax)];
      const vp = leafTokens(fr, p); // flag only a value that mostly repeats one already held there
      const cm = ids.map((i) => {
        const set = new Set(leafTokens(frameOf(l.textOf(i) as string), p));
        let c = 0;
        for (const w of vp) if (set.has(w)) c++;
        return [c, i] as [number, number];
      });
      const mx = Math.max(...cm.map(([c]) => c));
      const top = cm.filter(([c]) => c === mx).map(([, i]) => i);
      return mx > 0 && 2 * mx >= vp.length && top.length === 1 ? [top[0] as number, pathName(p), []] : null;
    }
    const sc = l.scopes();
    if (l.q1(`SELECT 1 FROM current WHERE rel=? AND scope IN (${sc.map(() => "?").join(",")}) LIMIT 1`, norm(fr[0] === "frame" ? fr[1] : ""), ...sc) === null) {
      const T = valueTokens(fr); // relation drift: the same thing said under a relation the file does not have yet
      if (T.length > 0) {
        for (const i of this.relatives(fr, false)) {
          const other = frameOf(l.textOf(i) as string);
          const ca = canon(fr);
          const co = canon(other);
          if (ca.includes(co) || co.includes(ca)) continue;
          if (new Set(valueTokens(other)).size === new Set(T).size && [...new Set(valueTokens(other))].every((w) => new Set(T).has(w))) return [i, "the relation", []];
        }
      }
    }
    return null;
  }

  /** the family of experiences to show, and the rule that covers them (§6.3). Only for a new loose experience. */
  pattern(fr: Value): Pattern {
    const l = this.ledger;
    const T = valueTokens(fr);
    if (T.length === 0) return null;
    const kin = this.relatives(fr).filter((i) => overlap(T, valueTokens(frameOf(l.textOf(i) as string))) >= C.similar);
    const who = new Map<number, number>();
    const learned = new Set<number>();
    const sc = l.scopes();
    for (const i of kin) {
      for (const g of (l.col(
        `SELECT e.src FROM cites e JOIN current a ON a.id=e.src WHERE e.dst=? AND a.kind='rule' AND a.scope IN (${sc.map(() => "?").join(",")})`,
        i, ...sc
      ) as number[]).map(Number)) {
        who.set(g, (who.get(g) ?? 0) + 1);
        learned.add(i);
      }
    }
    const family = kin.filter((i) => !learned.has(i)).sort((a, b) => a - b);
    if (!isDoubling(family.length + 1)) return null;
    let covers = 0;
    if (who.size > 0) {
      let bestK: [number, number] | null = null;
      for (const [g, n] of who) if (bestK === null || n > bestK[1] || (n === bestK[1] && g > bestK[0])) bestK = [g, n];
      covers = (bestK as [number, number])[0];
    } else {
      const ids = this.matchTriggers(frameTokens(fr));
      covers = ids.length > 0 ? (ids[0] as number) : 0; // who would come back here
    }
    return [family.slice(Math.max(0, family.length - C.evidence)), covers];
  }

  /** after saving a result that failed: is there now a doubling of failures to look at? (§6.4) */
  review(parent: number, before: [number, number]): Review {
    const [a, b] = this.score(parent);
    if (b <= before[1] || b <= a || !isDoubling(b, 2)) return null;
    return [a, b, this.resultsSinceVersion(parent).filter((r) => r.outcome === "fail").map((r) => r.id).slice(-3)];
  }

}
