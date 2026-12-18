// LANGUAGE — one tokenizer for every script (§3.3, §3.4), the base of the index.
// Ported from reference/ref104.py. Where the two disagree about the core, ref104.py wins:
// test/language.test.ts compares this file against golden outputs frozen from it.
//
// No word list of any language, and no Unicode tables of our own: NFKD/NFC, case fold and
// the letter/mark/number classes come from the runtime. One consequence is recorded in
// test/language.test.ts ("Unicode version drift").

/** §8 constants used by this file. */
import { C } from "./config.ts";

const END_CHARS = C.endChars;

const RE_MARK = /\p{M}/u;
const RE_LETTER = /\p{L}/u;
/** letters and numbers: `category[0] in 'LN'` in the reference. */
const RE_LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;

const isAscii = (s: string): boolean => /^[\0-\x7f]*$/.test(s);

/**
 * `norm` (§3.3): lowercase, compatibility forms folded (NFKC in effect through NFKD + NFC),
 * the accents of LATIN letters go, every other mark stays.
 */
export function norm(s: string): string {
  const lower = s.toLowerCase();
  if (isAscii(lower)) return lower;
  const out: string[] = [];
  let latin = false;
  for (const c of lower.normalize("NFKD")) {
    if (RE_MARK.test(c)) {
      if (latin) continue;
    } else {
      latin = RE_LETTER.test(c) && c < "\u0250";
    }
    out.push(c);
  }
  return out.join("").normalize("NFC");
}

/**
 * scripts written without spaces between words (§3.3): Thai, Lao, Myanmar, Khmer, kana and Han.
 */
export function unspaced(c: string): boolean {
  const o = c.codePointAt(0) as number;
  return (
    (o >= 0x0e00 && o <= 0x0eff) ||
    (o >= 0x1000 && o <= 0x109f) ||
    (o >= 0x1780 && o <= 0x17ff) ||
    (o >= 0x3005 && o <= 0x3007) ||
    (o >= 0x3040 && o <= 0x30ff) ||
    (o >= 0x3400 && o <= 0x4dbf) ||
    (o >= 0x4e00 && o <= 0x9fff) ||
    (o >= 0xf900 && o <= 0xfaff) ||
    (o >= 0xff66 && o <= 0xff9f) ||
    (o >= 0x20000 && o <= 0x3ffff)
  );
}

/** letters with their marks: the units of a word (§3.3). */
export function units(w: string): string[] {
  const out: string[] = [];
  for (const c of w) {
    if (out.length > 0 && RE_MARK.test(c)) out[out.length - 1] += c;
    else out.push(c);
  }
  return out;
}

/** overlapping pairs of units — how Han, kana, Thai, Lao, Myanmar and Khmer are searched. */
export function pairs(w: string): string[] {
  const u = units(w);
  const out: string[] = [];
  for (let i = 0; i + 1 < u.length; i++) out.push(u[i] + u[i + 1]);
  return out;
}

type Piece = [word: string, units: number, unspaced: boolean];

/**
 * normalized text -> words: runs of letters, marks and digits; a run changes when the script
 * changes between spaced and unspaced (§3.3).
 */
export function pieces(s: string): Piece[] {
  if (isAscii(s)) {
    // for an ASCII string `[\W_]+` is exactly "not a letter or a digit"
    return s
      .split(/[^A-Za-z0-9]+/)
      .filter((w) => w.length > 0)
      .map((w) => [w, w.length, false] as Piece);
  }
  const out: Piece[] = [];
  let run = "";
  let cont = false;
  for (const c of (s + " ")[Symbol.iterator]()) {
    if (RE_MARK.test(c) && run.length > 0) {
      run += c;
      continue;
    }
    if (RE_LETTER_OR_NUMBER.test(c) && (run.length === 0 || unspaced(c) === cont)) {
      run += c;
      cont = unspaced(c);
      continue;
    }
    if (run.length > 0) out.push([run, units(run).length, cont]);
    if (RE_LETTER_OR_NUMBER.test(c)) {
      run = c;
      cont = unspaced(c);
    } else {
      run = "";
      cont = false;
    }
  }
  return out;
}

/**
 * every token of s, in order and with repeats (§3.3). Words of 3+ letters count everywhere;
 * words of 2 letters count as names, except `ok`, the value of `outcome`. A run of an
 * unspaced script gives its overlapping pairs, unless `whole` (a trigger keeps its word whole).
 */
export function wordsOf(s: string, short = true, whole = false): string[] {
  const out: string[] = [];
  for (const [w, n, cont] of pieces(norm(s))) {
    const parts = cont && n > 1 && !whole ? pairs(w) : [w];
    for (const t of parts) {
      if (cont || n >= 3 || (n === 2 && short && t !== "ok")) out.push(t);
    }
  }
  return out;
}

/** a long text by its first and last `endChars` characters (§3.3): the question of a paste is at its end. */
export function endsOf(t: string, n: number = END_CHARS): string {
  return t.length <= 2 * n ? t : `${t.slice(0, n)} ${t.slice(-n)}`;
}

/** the tokens of s: words_of without repeats, at most `limit` (§3.3). */
/** The words a request is searched by: the endings of its words, which is the shape a trigger
 * is written in. Said in place eight times across four modules; one name is what keeps the
 * eight from drifting into eight different searches. */
export function requestWords(s: string, limit = 200): string[] {
  return tokens(endsOf(s), limit);
}

export function tokens(s: string, limit = 200, short = true, whole = false): string[] {
  return [...new Set(wordsOf(s, short, whole))].slice(0, limit);
}

// ── morphology of the memory's own words (§3.3, §3.4) ────────────────────────────────────────

/** \p{N}, as in the tokenizer: a word with a digit in it decides nothing about endings. */
export function hasDigit(w: string): boolean {
  return [...w].some((c) => /\p{N}/u.test(c));
}

/** how many letters a and b share from the start. */
export function commonStart(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let k = 0;
  while (k < n && a[k] === b[k]) k++;
  return k;
}

/** what is left of two words after their common start, as an unordered pair: (migrate, migration) -> ('e','ion'). */
export function endings(a: string, b: string): [string, string] {
  const n = commonStart(a, b);
  return [a.slice(n), b.slice(n)].sort() as [string, string];
}

/**
 * How many STEMS share each pair of endings. A start of 4+ letters shares (x, y) when s+x and s+y are
 * both words and x, y begin differently. A pair cannot be shared by more stems than there are words
 * ending with each side, so endings of fewer than `least` words are not paired at all.
 */
export function pairCounts(words: string[], least = 1): Map<string, number> {
  const S = C.sameStart;
  const ends = new Map<string, number>();
  const by = new Map<string, string[]>();
  for (const w of words) for (let n = S; n <= w.length; n++) {
    const e = w.slice(n);
    ends.set(e, (ends.get(e) ?? 0) + 1);
  }
  for (const w of words) for (let n = S; n <= w.length; n++) {
    const e = w.slice(n);
    if ((ends.get(e) ?? 0) >= least) by.set(w.slice(0, n), [...(by.get(w.slice(0, n)) ?? []), e]);
  }
  const E = new Map<string, number>();
  for (const xs of by.values()) {
    for (let k = 0; k < xs.length; k++) {
      for (let j = k + 1; j < xs.length; j++) {
        const x = xs[k] as string;
        const y = xs[j] as string;
        if (x[0] !== y[0]) {
          const key = [x, y].sort().join("\t");
          E.set(key, (E.get(key) ?? 0) + 1);
        }
      }
    }
  }
  return E;
}

/**
 * The Unicode region of a letter: Latin is one (as in norm), every other script its block of 256 code
 * points, a Korean syllable by its first jamo. Words of different alphabets never share a core of 4
 * letters, so they never make a pair together.
 */
export function alphabet(c: string): number {
  return c < "\u0250" ? 0 : (c.normalize("NFD").codePointAt(0) as number) >> 8;
}
