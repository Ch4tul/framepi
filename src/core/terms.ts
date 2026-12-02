// M1/M3 — what a frame means once it is parsed: roles, words, references, kind, trigger
// conditions, dates (§3.2–§3.4, §5.2, §2.4). Ported from reference/ref104.py; where the two
// disagree, ref104.py wins. test/terms.test.ts is the proof.
import { canon, parseArgs } from "./frames.ts";
import { C } from "./config.ts";
import { norm, tokens, wordsOf } from "./language.ts";
import type { Arg, Value } from "./frames.ts";
import { FrameError } from "./frames.ts";

/** §8: a value with more words than this reads as a sentence, not a value. */
export const SENTENCE_WORDS = C.sentenceWords;

const RE_REF_FULL = /^#[1-9][0-9]*$/u;
// Python's str.strip()/str.split() set, not JS's: it keeps \x1c-\x1f and \x85 that trim() misses.
const WS = "[ \\t\\n\\v\\f\\r\\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const RE_WS_EDGE = new RegExp(`^${WS}+|${WS}+$`, "g");
const RE_WS_RUN = new RegExp(`${WS}+`, "g");
const pyStrip = (s: string): string => s.replace(RE_WS_EDGE, "");
const pySplit = (s: string): string[] => pyStrip(s).split(RE_WS_RUN).filter((w) => w.length > 0);

/** top-level role -> value, in WRITTEN order; positional arguments become `#1`, `#2`… */
export function roles(fr: Value): Map<string, Value> {
  const d = new Map<string, Value>();
  let k = 0;
  for (const [role, value] of (fr as ["frame", string, Arg[]])[2]) {
    if (role === null) d.set(`#${++k}`, value);
    else d.set(norm(role), value);
  }
  return d;
}

/** everything a frame or value says, as words in written order. */
export function vtext(v: Value): string {
  if (v[0] === "frame") return (v[2] as Arg[]).map(([, x]) => vtext(x)).join(" ");
  if (v[0] === "list") return v[1].map(vtext).join(" ");
  return v[1];
}

export const isRef = (v: Value): boolean => v[0] === "atom" && RE_REF_FULL.test(v[1]);

/**
 * The tokens of a frame or value, in written order, with repeats (§3.3; the index, §3.5):
 * relation and role names only with `names`; an atom is read like free text; a string only by
 * its words of 3+ letters (2 letters count as a name); a reference `#n` is a pointer, not a word.
 */
export function frameWords(v: Value, names = true): string[] {
  if (v[0] === "frame") {
    const out = names ? wordsOf(v[1]) : [];
    for (const [role, value] of v[2] as Arg[]) {
      if (names && role !== null) out.push(...wordsOf(role));
      out.push(...frameWords(value, names));
    }
    return out;
  }
  if (v[0] === "list") return v[1].flatMap((x) => frameWords(x, names));
  return isRef(v) ? [] : wordsOf(v[1], v[0] === "atom");
}

export const frameTokens = (fr: Value): string[] => [...new Set(frameWords(fr))];
/** the content, without the structure's names. */
export const valueTokens = (fr: Value): string[] => [...new Set(frameWords(fr, false))];

/** `[(m, top-level role)]` for every `#m` atom, also inside lists and nested frames. */
export function references(fr: Value): [number, string][] {
  const out: [number, string][] = [];
  const walk = (v: Value, role: string): void => {
    if (isRef(v)) out.push([Number(v[1].slice(1)), role]);
    else if (v[0] === "list") for (const x of v[1]) walk(x, role);
    else if (v[0] === "frame") for (const [, x] of v[2] as Arg[]) walk(x, role);
  };
  for (const [role, value] of (fr as ["frame", string, Arg[]])[2]) walk(value, role === null ? "" : norm(role));
  return out;
}

export const citations = (fr: Value): number[] =>
  [...new Set(references(fr).filter(([, role]) => role !== "parent").map(([m]) => m))].sort((a, b) => a - b);

/** path -> canonical leaf, for diffing two versions of the same frame. */
export function leaves(fr: Value, pre = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [role, v] of roles(fr)) {
    const p = pre + role;
    if (v[0] === "frame") {
      out[p] = norm(v[1]);
      Object.assign(out, leaves(v, `${p}.`));
    } else out[p] = norm(canon(v));
  }
  return out;
}

export function diff(a: Value, b: Value): string[] {
  const fa = leaves(a);
  const fb = leaves(b);
  return [...new Set([...Object.keys(fa), ...Object.keys(fb)])].filter((p) => fa[p] !== fb[p]).sort();
}

export function valueAt(fr: Value, p: string): Value | null {
  let v: Value | null = fr;
  for (const seg of p.split(".")) {
    v = v !== null && v[0] === "frame" ? roles(v).get(seg) ?? null : null;
    if (v === null) return null;
  }
  return v;
}

/** tokens of the leaf at `path`: a nested frame counts by its relation name; free text, only words of 3+ letters. */
export function leafTokens(fr: Value, path: string): string[] {
  const v = valueAt(fr, path);
  if (v === null) return [];
  return [...(v[0] === "frame" ? new Set(tokens(norm(v[1]))) : new Set(valueTokens(v)))].sort();
}

export const pathName = (p: string): string =>
  p.split(".").map((x) => (x.startsWith("#") ? `value ${x.slice(1)}` : x)).join(".");

export const hasTrigger = (fr: Value): boolean => roles(fr).has("trigger");

/** an alternative is a list of words; a condition is met when any of its alternatives is; §5.2 */
export type Alt = string[];
export type Condition = Alt[];
export type Conditions = Condition[];

const wordsOfValue = (v: Value): string[] => tokens(vtext(v), 200, v[0] === "atom", true);
const altsOf = (v: Value): Alt[] =>
  v[0] === "list" ? v[1].flatMap((x) => (x[0] === "list" ? altsOf(x) : [wordsOfValue(x)])) : [];

/**
 * The trigger as conditions (§5.2): each word of a top-level item is a condition of its own; a
 * list inside the trigger is ONE condition, met by any of its items.
 */
export function triggerConditions(fr: Value): Conditions {
  const g = roles(fr).get("trigger") as Value;
  const items: Value[] = g[0] === "list" ? g[1] : [g];
  const out: Conditions = [];
  const key = (x: Alt | Condition): string => JSON.stringify(x);
  const present = (c: Condition): boolean => out.some((x) => key(x) === key(c));
  for (const v of items) {
    if (v[0] === "list") {
      const seen = new Set<string>();
      const cond: Condition = [];
      for (const a of altsOf(v)) {
        if (a.length === 0) continue;
        if (!seen.has(key(a))) { seen.add(key(a)); cond.push(a); }
      }
      if (cond.length > 0 && !present(cond)) out.push(cond);
    } else {
      for (const t of wordsOfValue(v)) {
        const cond: Condition = [[t]];
        if (!present(cond)) out.push(cond);
      }
    }
  }
  return out;
}

export const triggerWords = (fr: Value): string[] => [...new Set(triggerConditions(fr).flat().flat())];
export const encodeConditions = (cs: Conditions): string => cs.map((c) => c.map((a) => a.join(",")).join("|")).join(" ");
export const decodeConditions = (t: string): Conditions => pySplit(t).map((c) => c.split("|").map((a) => a.split(",")));
export const conditionWords = (cs: Conditions): string[] => [...new Set(cs.flat().flat())];

/** `'ok' | 'fail'` when the frame is an experience (no trigger; outcome ok|fail, atom or string, any case); else `''`. */
export function outcomeOf(fr: Value): string {
  const p = roles(fr);
  const o = p.get("outcome");
  if (p.has("trigger") || o === undefined || (o[0] !== "atom" && o[0] !== "str")) return "";
  const d = pyStrip(norm(o[1]));
  return d === "ok" || d === "fail" ? d : "";
}

/** `'rule'` (comes back by trigger) | `'experience'` | `'fact'`: a frame competes only within its kind. */
export const kindOf = (fr: Value): "rule" | "experience" | "fact" =>
  hasTrigger(fr) ? "rule" : outcomeOf(fr) !== "" ? "experience" : "fact";

export function parentId(fr: Value): number {
  const v = roles(fr).get("parent");
  return v !== undefined && isRef(v) ? Number(v[1].slice(1)) : 0;
}

/** the written text without the top-level `parent=` argument; the rest stays byte for byte. */
export function withoutParent(text: string): string {
  let args: Arg[];
  try {
    args = parseArgs(text);
  } catch (e) {
    if (e instanceof FrameError) return text;
    throw e;
  }
  const cps = [...text];
  for (let k = 0; k < args.length; k++) {
    const [role, , span] = args[k];
    if (role !== null && norm(role) === "parent") {
      const [a, b]: [number, number] =
        args.length === 1 ? [span[0], span[1]]
        : k < args.length - 1 ? [span[0], args[k + 1][2][0]]
        : [args[k - 1][2][1], span[1]];
      return cps.slice(0, a).join("") + cps.slice(b).join("");
    }
  }
  return text;
}

/** the inverse of without_parent: `parent=#p` as the first argument, the rest byte for byte. */
export function withParent(text: string, p: number): string {
  let args: Arg[];
  try {
    args = parseArgs(text);
  } catch (e) {
    if (e instanceof FrameError) return text;
    throw e;
  }
  const cps = [...text];
  if (args.length > 0) {
    const k = args[0][2][0];
    return cps.slice(0, k).join("") + `parent=#${p}, ` + cps.slice(k).join("");
  }
  const k = text.indexOf("(") + 1;
  return text.slice(0, k) + `parent=#${p}` + text.slice(k);
}

const RE_DATE = /^([0-9]{4})(?:-([0-9]{2})(?:-([0-9]{2}))?)?$/u;
const ymd = (y: number, m: number, d: number): string => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** `YYYY`, `YYYY-MM`, `YYYY-MM-DD` or `A..B` -> `[start, end]`, or null when it is not a date (§2.3). */
export function parseWhen(s: string | null | undefined): [string, string] | null {
  const one = (d: string, last: boolean): string | null => {
    const m = RE_DATE.exec(d);
    if (!m) return null;
    const y = Number(m[1]);
    if (m[2] === undefined) return last ? ymd(y, 12, 31) : ymd(y, 1, 1);
    const mo = Number(m[2]);
    if (!(1 <= mo && mo <= 12)) return null;
    const leap = mo === 2 && y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const ld = leap ? 29 : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
    if (m[3] === undefined) return ymd(y, mo, last ? ld : 1);
    const dd = Number(m[3]);
    return 1 <= dd && dd <= ld ? ymd(y, mo, dd) : null;
  };
  const s0 = pyStrip(s ?? "");
  let start: string | null;
  let end: string | null;
  if (s0.includes("..")) {
    const i = s0.indexOf("..");
    const a = pyStrip(s0.slice(0, i));
    const b = pyStrip(s0.slice(i + 2));
    start = one(a, false);
    end = b.length > 0 ? one(b, true) : "9999-12-31";
  } else {
    start = one(s0, false);
    end = one(s0, true);
  }
  return start !== null && end !== null && start <= end ? [start, end] : null;
}

/** a `when=` that is not a date (kept as words, §2.3). */
export const whenWords = (fr: Value): boolean => roles(fr).has("when") && periodOf(fr) === null;

/** a loose fact told as a sentence: at most two named roles, one of them a string of more than sentenceWords words. */
export function sentenceLike(fr: Value): boolean {
  if (hasTrigger(fr) || parentId(fr) !== 0 || outcomeOf(fr) !== "" || ["suppose", "alias"].includes(norm((fr as ["frame", string, Arg[]])[1]))) return false;
  const named = [...roles(fr).entries()].filter(([r]) => !r.startsWith("#"));
  return named.length <= 2 && named.some(([, v]) => v[0] === "str" && pySplit(v[1]).length > SENTENCE_WORDS);
}

export function periodOf(fr: Value): [string, string] | null {
  const q = roles(fr).get("when");
  return q !== undefined && (q[0] === "atom" || q[0] === "str") ? parseWhen(q[1]) : null;
}

/** `'owner=Ana, due=..2026-12'` -> `[(role, value)]`, or null. Commas inside quotes or brackets do not split. */
export function exampleRoles(t: string): [string, string][] | null {
  const parts: string[] = [];
  let cur = "";
  let quote = "";
  let depth = 0;
  for (const ch of t) {
    if (quote !== "") {
      cur += ch;
      quote = ch === quote ? "" : quote;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  parts.push(cur);
  const out: [string, string][] = [];
  for (const x of parts) {
    if (pyStrip(x).length === 0) continue;
    if (!x.includes("=")) return null;
    const i = x.indexOf("=");
    const r = norm(pyStrip(x.slice(0, i)));
    let v = pyStrip(x.slice(i + 1));
    if (v.length >= 2 && v[0] === v[v.length - 1] && '"\''.includes(v[0])) v = v.slice(1, -1);
    if (r.length === 0) return null;
    out.push([r, v]);
  }
  return out;
}

const RE_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

/** does a frame's value meet the hole? `?` any; `A..B` a date or a number in range; else the same value (norm). */
export function valueFits(have: string, want: string): boolean {
  if (want === "?" || want === "_") return true;
  if (want.includes("..")) {
    const i = want.indexOf("..");
    const a = pyStrip(want.slice(0, i));
    const b = pyStrip(want.slice(i + 2));
    const pw = parseWhen(a.length === 0 ? `0000..${b}` : want);
    const ph = parseWhen(have);
    if (pw !== null && ph !== null) return ph[0] <= pw[1] && ph[1] >= pw[0];
    if (!RE_NUMBER.test(pyStrip(have))) return false; // Python's float() raises on anything else
    const x = Number(pyStrip(have));
    return (a.length === 0 || x >= Number(a)) && (b.length === 0 || x <= Number(b));
  }
  return norm(have) === norm(want);
}

/** `n ∈ {base, 2·base, 4·base, 8·base, …}` — the rhythm a repeated note is said at. */
export const isDoubling = (n: number, base = 3): boolean =>
  n >= base && n % base === 0 && (Math.floor(n / base) & (Math.floor(n / base) - 1)) === 0;
