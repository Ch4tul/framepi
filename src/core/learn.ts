// LEARNING — the memory's own morphology, at both ends of its words (§3.4).
// Ported from reference/ref104.py. No word list of any language: the affixes come from the
// vocabulary the memory itself has written, and are relearned when the log has grown 10%.
import { C } from "./config.ts";
import { alphabet, commonStart, endings, hasDigit, pairs, pairCounts, unspaced, units } from "./language.ts";
import type { Ledger } from "./ledger.ts";

/** (pairs of endings, their bar, pairs of beginnings, their bar per alphabet) */
export type Known = [E: Map<string, number>, eb: number, B: Map<string, number>, bb: Map<number, number>];

/** a memory that has learned nothing */
export const COLD: Known = [new Map(), 2, new Map(), new Map()];

const ekey = (x: string, y: string): string => [x, y].sort().join("\t");

export function learnAffixes(words: string[]): Known {
  const W = words.filter((w) => w.length >= C.sameStart && !unspaced(w[0]) && !hasDigit(w));
  const eb = Math.max(2, W.length / C.endingsPer);
  const E = pairCounts(W, Math.min(eb - 2, C.beginningsMin / C.beginningsShare));
  const bb = new Map<number, number>();
  for (const [pair, n] of E) {
    const [x, y] = pair.split("\t") as [string, string];
    const a = alphabet((x === "" ? y : x)[0] as string); // one of the two endings has letters: they say the alphabet
    bb.set(a, Math.max(bb.get(a) ?? C.beginningsMin, C.beginningsShare * n));
  }
  const by = new Map<number, string[]>();
  for (const w of W) {
    const a = alphabet(w.slice(-1)); // words that share an end share its alphabet
    by.set(a, [...(by.get(a) ?? []), [...w].reverse().join("")]);
  }
  const B = new Map<string, number>();
  for (const [a, ws] of by) for (const [k, v] of pairCounts(ws, bb.get(a) ?? C.beginningsMin)) B.set(k, v);
  return [E, eb, B, bb];
}

/**
 * The same word in another form, in any language: equal; or, with no digit, a common start of 4+
 * letters whose pair of endings the memory knows (2 fewer if the start is 2/3 of the longer word, so
 * a new memory already links test/tests, falha/falhou, migrate/migrated); or a common end of 4+
 * letters whose pair of beginnings it knows.
 */
export function sameWord(a: string, b: string, known: Known = COLD): boolean {
  if (a === b) return true;
  if (unspaced(a[0] as string) || unspaced(b[0] as string) || hasDigit(a) || hasDigit(b)) return false;
  const [E, eb, B, bb] = known;
  const n = commonStart(a, b);
  if (n >= C.sameStart && (E.get(ekey(a.slice(n), b.slice(n))) ?? 0) >= eb - (3 * n >= 2 * Math.max(a.length, b.length) ? 2 : 0)) return true;
  const ra = [...a].reverse().join("");
  const rb = [...b].reverse().join("");
  const m = commonStart(ra, rb);
  return m >= C.sameStart && (B.get(ekey(ra.slice(m), rb.slice(m))) ?? 0) >= (bb.get(alphabet(a.slice(-1))) ?? C.beginningsMin);
}

/**
 * The words of G that are the same word as some word of R; a word of an unspaced script is found when
 * all its pairs are in R (or, of one letter, inside a word of R). G may be large (every trigger word
 * of the file): it is bucketed by its first and last 4 letters once.
 */
export function wordHits(G: Iterable<string>, R: Iterable<string>, known: Known = COLD): Set<string> {
  const rset = new Set(R);
  const S = C.sameStart;
  const start = new Map<string, string[]>();
  const end = new Map<string, string[]>();
  const out = new Set<string>();
  let P: Set<string> | null = null;
  for (const g of G) {
    if (rset.has(g)) out.add(g);
    else if (unspaced(g[0] as string)) {
      if (P === null) {
        P = new Set(rset);
        for (const r of rset) if (unspaced(r[0] as string)) for (const p of pairs(r)) P.add(p);
      }
      const ps = pairs(g);
      if (units(g).length > 1 ? ps.every((p) => P!.has(p)) : [...rset].some((r) => r.includes(g))) out.add(g);
    } else {
      start.set(g.slice(0, S), [...(start.get(g.slice(0, S)) ?? []), g]);
      end.set(g.slice(-S), [...(end.get(g.slice(-S)) ?? []), g]);
    }
  }
  for (const r of rset) {
    for (const g of [...(start.get(r.slice(0, S)) ?? []), ...(end.get(r.slice(-S)) ?? [])]) {
      if (!out.has(g) && sameWord(g, r, known)) out.add(g);
    }
  }
  return out;
}

/** Jaccard over token sets — how much of one frame's content is in another's. */
export function overlap(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  if (A.size === 0 && B.size === 0) return 0;
  let shared = 0;
  for (const x of A) if (B.has(x)) shared++;
  return shared / Math.max(A.size, B.size);
}

/** `known()` of the memory: the vocabulary of `fts_vocab`, relearned when the log grew 10% (§3.4). */
export class Affixes {
  private at: number | null = null;
  private known: Known = COLD;

  readonly ledger: Ledger;

  constructor(ledger: Ledger) { this.ledger = ledger; }

  get(): Known {
    const at = Number(this.ledger.q1("SELECT max(pos) FROM log") ?? 0);
    if (this.at === null || at > this.at * C.relearn) {
      this.at = at;
      this.known = learnAffixes(this.ledger.col("SELECT term FROM fts_vocab") as string[]);
    }
    return this.known;
  }
}
