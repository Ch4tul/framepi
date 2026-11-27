// LANGUAGE — one tokenizer for every script (§3.3, §3.4), the base of the index.
// Ported from reference/ref104.py. Where the two disagree about the core, ref104.py wins:
// test/language.test.ts compares this file against golden outputs frozen from it.
//
// No word list of any language, and no Unicode tables of our own: NFKD/NFC, case fold and
// the letter/mark/number classes come from the runtime. One consequence is recorded in
// test/language.test.ts ("Unicode version drift").

/** §8 constants used by this file. */
export const END_CHARS = 600;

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

export type Piece = [word: string, units: number, unspaced: boolean];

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
export function tokens(s: string, limit = 200, short = true, whole = false): string[] {
  return [...new Set(wordsOf(s, short, whole))].slice(0, limit);
}
