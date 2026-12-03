// LEARNING — the memory's own morphology, at both ends of its words (§3.4).
// Ported from reference/ref104.py. No word list of any language: the affixes come from the
// vocabulary the memory itself has written, and are relearned when the log has grown 10%.
import { C } from "./config.ts";
import { alphabet, commonStart, endings, hasDigit, pairs, pairCounts, unspaced, units } from "./language.ts";
import type { Ledger } from "./ledger.ts";

/** (pairs of endings, their bar, pairs of beginnings, their bar per alphabet, pairs of Japanese kana by kanji) */
export type Known = [E: Map<string, number>, eb: number, B: Map<string, number>, bb: Map<number, number>, J: Map<string, number>];

/** a memory that has learned nothing */
export const COLD: Known = [new Map(), 2, new Map(), new Map(), new Map()];

/** hiragana: the kana Japanese conjugates in */
export const hira = (c: string): boolean => c >= "\u3041" && c <= "\u309f";

/**
 * Japanese conjugates in the kana after a kanji stem (書く/書いた, 見る/見た, 飲む/飲んだ). The memory's pairs of letters
 * already hold a kanji with the kana that came after it; two kana seen after the same kanji, after `kanaPairs` kanji
 * or more, are a conjugation; after one, chance (生き/生ま). Counted by kanji, as endings are by stem.
 */
export function learnKana(words: string[]): Map<string, number> {
  const after = new Map<string, Set<string>>();
  for (const w of words) {
    const u = units(w);
    if (u.length === 2 && unspaced(u[0] as string) && !hira(u[0] as string) && hira(u[1] as string)) {
      after.set(u[0] as string, (after.get(u[0] as string) ?? new Set()).add(u[1] as string));
    }
  }
  const J = new Map<string, number>();
  for (const ks of after.values()) {
    const s = [...ks].sort();
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
      const key = ekey(s[i] as string, s[j] as string);
      J.set(key, (J.get(key) ?? 0) + 1);
    }
  }
  return J;
}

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
  return [E, eb, B, bb, learnKana(words)];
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
 * Japanese: a word of kanji (or katakana) and the kana after them is found when, in each of its pieces
 * (寿司を食べる: 寿司を, 食べる), the pairs of the stem are there and its last kanji is followed by a kana
 * that conjugates from the word's own: the same one, a pair the memory learned (learnKana), or any when the
 * stem has two kanji or more, too specific to be another word. No list of the language.
 */
export function kanaHit(g: string, P: Set<string>, after: Map<string, Set<string>>, J: Map<string, number>): boolean {
  const u = units(g);
  const segs: string[][] = [[]];
  for (let i = 0; i < u.length; i++) {
    if (i > 0 && hira(u[i - 1] as string) && !hira(u[i] as string)) segs.push([]);
    (segs[segs.length - 1] as string[]).push(u[i] as string);
  }
  for (const seg of segs) {
    let k = 0;
    while (k < seg.length && !hira(seg[k] as string)) k++;
    const stem = seg.slice(0, k);
    const tail = seg.slice(k);
    if (stem.length === 0 || tail.length === 0) { // all kana, or no kana: its pairs, as any unspaced word
      const ok = seg.length > 1 ? pairs(seg.join("")).every((p) => P.has(p)) : [...P].some((r) => r.includes(seg[0] as string));
      if (!ok) return false;
      continue;
    }
    if (stem.length > 1 && !pairs(stem.join("")).every((p) => P.has(p))) return false;
    const t0 = tail[0] as string;
    const next = after.get(stem[stem.length - 1] as string) ?? new Set<string>();
    if (![...next].some((h) => h === t0 || stem.length > 1 || (J.get(ekey(h, t0)) ?? 0) >= C.kanaPairs)) return false;
  }
  return true;
}

/**
 * The words of G that are the same word as some word of R; a word of an unspaced script is found when
 * all its pairs are in R (or, of one letter, inside a word of R), and a Japanese one also by its stem
 * (kanaHit). G may be large (every trigger word of the file): it is bucketed by its first and last 4
 * letters once.
 */
export function wordHits(G: Iterable<string>, R: Iterable<string>, known: Known = COLD): Set<string> {
  const rset = new Set(R);
  const S = C.sameStart;
  const start = new Map<string, string[]>();
  const end = new Map<string, string[]>();
  const out = new Set<string>();
  let P: Set<string> | null = null;
  let after: Map<string, Set<string>> | null = null;
  for (const g of G) {
    if (rset.has(g)) out.add(g);
    else if (unspaced(g[0] as string)) {
      if (P === null) {
        P = new Set(rset);
        for (const r of rset) if (unspaced(r[0] as string)) for (const p of pairs(r)) P.add(p);
      }
      const ps = pairs(g);
      if (units(g).length > 1 ? ps.every((p) => P!.has(p)) : [...rset].some((r) => r.includes(g))) out.add(g);
      else if ([...g].some(hira) && [...g].some((c) => !hira(c))) {
        if (after === null) {
          after = new Map();
          for (const p of P) {
            const v = units(p);
            if (v.length === 2 && unspaced(v[0] as string) && !hira(v[0] as string) && hira(v[1] as string)) {
              after.set(v[0] as string, (after.get(v[0] as string) ?? new Set()).add(v[1] as string));
            }
          }
        }
        if (kanaHit(g, P, after, known[4])) out.add(g);
      }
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
