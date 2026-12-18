// M1 — the grammar, the canonical form and the hash (§3.1, §3.2).
// Ported from reference/ref104.py ("strict parser"): where the two disagree, ref104.py wins.
// test/parse.test.ts compares this against golden outputs frozen from the reference.
import { createHash } from "node:crypto";
import { C } from "./config.ts";
import { norm } from "./language.ts";

/** §8 constants this file uses, read from the config table: one file to change them, not three. */
export const NESTING = C.nesting;
export const FRAME_CHARS = C.frameChars;

/** ('frame', name, [(role|None, value, (start, end))]) | ('list', [values]) | ('str', text) | ('atom', text) */
export type Arg = [role: string | null, value: Value, span: [number, number]];
export type Value =
  | ["frame", string, Arg[]]
  | ["list", Value[]]
  | ["str", string]
  | ["atom", string];

export class FrameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FrameError";
  }
}

/** Characters Python's `str.strip()` and `str.split()` treat as whitespace — not JS's set. */
const PY_WS = "[ \\t\\n\\v\\f\\r\\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const RE_WS_EDGE = new RegExp(`^${PY_WS}+|${PY_WS}+$`, "g");
const RE_WS_RUN = new RegExp(`${PY_WS}+`, "g");

/** Python's `str.strip()`, on Python's whitespace set. The one copy: `terms.ts` splits frames
 * with the same rules, and two lists of characters that "look the same" drift apart in exactly
 * the cases a test would not catch. */
export const pyStrip = (s: string): string => s.replace(RE_WS_EDGE, "");
/** Python's `x.split()`: the words, with nothing empty between them. */
export const pySplit = (s: string): string[] => pyStrip(s).split(RE_WS_RUN).filter((w) => w.length > 0);
/** Python's `' '.join(x.split())`: drop leading/trailing, collapse every run to one space. */
export const pyJoinSplit = (s: string): string => pyStrip(s).replace(RE_WS_RUN, " ");

const BLANK = " \t\n";
const ATOM_FORBIDDEN = new Set([",", "(", ")", "[", "]", "=", '"']);
// the reference uses re.fullmatch, so both are anchored: JS .test() would only search
const RE_REF = /^#[1-9][0-9]*$/u;
const RE_REF_PARTS = /^#[0-9]+$/u;

const isBlank = (c: string | undefined): boolean => c !== undefined && BLANK.includes(c);
const isLetter = (c: string): boolean => /\p{L}/u.test(c);
const isLetterMarkNumber = (c: string): boolean => /[\p{L}\p{M}\p{N}]/u.test(c);

/**
 * End of the NAME starting at i (a letter or `_`, then letters, marks, digits and `_ . -`),
 * or i when there is none. The text is a code-point array, so an index here means the same
 * thing it means in the reference (JS indexes UTF-16 units; that would cut a name at an emoji).
 */
export function nameEnd(t: readonly string[], i: number): number {
  if (i >= t.length || !(t[i] === "_" || isLetter(t[i]))) return i;
  let j = i + 1;
  while (j < t.length && ("_-.".includes(t[j]) || isLetterMarkNumber(t[j]))) j++;
  return j;
}

// Node's type stripping accepts erasable syntax only: no parameter properties here.
class Parser {
  private i = 0;
  private readonly t: readonly string[];
  constructor(t: readonly string[]) {
    this.t = t;
  }

  private ws(): void {
    while (this.i < this.t.length && isBlank(this.t[this.i])) this.i++;
  }
  private end(): boolean {
    return this.i >= this.t.length;
  }

  private frame(depth: number): Value {
    if (depth > NESTING) throw new FrameError(`nesting deeper than ${NESTING}`);
    const e = nameEnd(this.t, this.i);
    if (e === this.i || e >= this.t.length || this.t[e] !== "(") throw new FrameError("expected a relation name");
    const name = this.t.slice(this.i, e).join("");
    this.i = e + 1;
    const args: Arg[] = [];
    this.ws();
    if (!this.end() && this.t[this.i] === ")") {
      this.i++;
      return ["frame", name, args];
    }
    for (;;) {
      this.ws();
      const start = this.i;
      let role: string | null = null;
      const ne = nameEnd(this.t, this.i);
      let k = ne;
      while (k < this.t.length && isBlank(this.t[k])) k++;
      if (ne > this.i && k < this.t.length && (this.t[k] === "=" || (this.t[k] === ":" && k + 1 < this.t.length && isBlank(this.t[k + 1])))) {
        role = this.t.slice(this.i, ne).join("");
        this.i = k + 1; // `role: value` is tolerated too
      }
      const v = this.value(depth);
      args.push([role, v, [start, this.i]]);
      this.ws();
      if (this.end()) throw new FrameError("missing ')'");
      if (this.t[this.i] === ",") {
        this.i++;
        this.ws();
        if (!this.end() && this.t[this.i] === ")") {
          this.i++; // a trailing comma is tolerated
          return ["frame", name, args];
        }
        continue;
      }
      if (this.t[this.i] === ")") {
        this.i++;
        return ["frame", name, args];
      }
      throw new FrameError("text after the frame");
    }
  }

  private value(depth: number): Value {
    this.ws();
    if (this.end()) throw new FrameError("missing ')'");
    const c = this.t[this.i];
    if (c === '"' || c === "'") {
      let j = this.i + 1;
      const out: string[] = [];
      for (;;) {
        if (j >= this.t.length) throw new FrameError("unclosed quotes");
        if (this.t[j] === "\\" && j + 1 < this.t.length) {
          out.push(this.t[j + 1]);
          j += 2;
          continue;
        }
        if (this.t[j] === c) break;
        out.push(this.t[j]);
        j++;
      }
      this.i = j + 1;
      return ["str", pyJoinSplit(out.join(""))];
    }
    if (c === "[") {
      if (depth + 1 > NESTING) throw new FrameError(`nesting deeper than ${NESTING}`);
      this.i++;
      const items: Value[] = [];
      this.ws();
      if (!this.end() && this.t[this.i] === "]") {
        this.i++;
        return ["list", items];
      }
      for (;;) {
        items.push(this.value(depth + 1));
        this.ws();
        if (this.end()) throw new FrameError("missing ')'");
        if (this.t[this.i] === ",") {
          this.i++;
          this.ws();
          if (!this.end() && this.t[this.i] === "]") {
            this.i++; // a trailing comma is tolerated
            return ["list", items];
          }
          continue;
        }
        if (this.t[this.i] === "]") {
          this.i++;
          return ["list", items];
        }
        throw new FrameError("text after the frame");
      }
    }
    const ne = nameEnd(this.t, this.i);
    if (ne > this.i && ne < this.t.length && this.t[ne] === "(") return this.frame(depth + 1);
    let j = this.i;
    while (j < this.t.length && !ATOM_FORBIDDEN.has(this.t[j])) j++;
    const a = pyJoinSplit(this.t.slice(this.i, j).join(""));
    this.i = j;
    if (!a) throw new FrameError("text after the frame");
    if (j < this.t.length && "([=\"'".includes(this.t[j])) throw new FrameError("a value with ( [ = or quotes must be quoted");
    const words = a.split(" ");
    if (words.every((w) => RE_REF_PARTS.test(w)) && (words.length > 1 || !RE_REF.test(a))) throw new FrameError("invalid reference");
    return ["atom", a];
  }

  parse(): Value {
    const fr = this.frame(1);
    this.ws();
    return fr;
  }
  get pos(): number {
    return this.i;
  }
  get text(): readonly string[] {
    return this.t;
  }
}

/** the marks a view line ends with are never part of a frame (§3.1) */
const MARKS = /\s+(?:×\d+|⚠|\[global\]|\[seen \d{4}-\d{2}\]|\[retired: [^\]]*\]|\[ok \d+ · fail \d+\]|\(\+\d+ below\)|\(retired\))$/u;

/**
 * Benign cleanup (§3.1): trims, code fences and backticks, curly quotes, a trailing `.` or `;`,
 * outer quotes, and the marks a view line ends with.
 */
export function cleanItem(text: string): string {
  let t = pyStrip(text);
  t = pyStrip(t.replace(/^```(?:[a-zA-Z]*\s+)?|\s*```$/gu, ""));
  while (t.length >= 2 && t.startsWith("`") && t.endsWith("`")) t = pyStrip(t.slice(1, -1));
  t = t.replaceAll("\u201c", '"').replaceAll("\u201d", '"').replaceAll("\u2018", "'").replaceAll("\u2019", "'");
  t = pyStrip(t.replace(/[ .;]+$/u, ""));
  if (t.length >= 2 && t[0] === t[t.length - 1] && '"\''.includes(t[0]) && t.includes("(")) t = pyStrip(t.slice(1, -1));
  while (MARKS.test(t)) t = t.replace(MARKS, "");
  return t;
}

export type Item = { target: number; body: string; frame: Value };

/**
 * One item of `frames` -> edit target (or 0), frame text, frame. The reason that fails is exact,
 * because the reason is what teaches the model the fix (§2.2).
 */
export function parseItem(text: string): Item {
  const t = cleanItem(text);
  if (/^(?:↳\s*)?#[1-9][0-9]*\s+[^\s:]/u.test(t)) {
    throw new FrameError('a view line: to edit #n write "#n: frame"; to save a new frame, leave the id out');
  }
  const m = /^#([1-9][0-9]*)[ \t\n]*:[ \t\n]*([\s\S]*)$/u.exec(t);
  let target = 0;
  let body = t;
  if (m) {
    target = Number(m[1]);
    body = pyStrip(m[2]);
  }
  if ([...body].length > FRAME_CHARS) {
    throw new FrameError(`frame over ${FRAME_CHARS} characters (split it: the rest becomes branches with parent=#n)`);
  }
  const cps = [...body];
  const p = new Parser(cps);
  const fr = p.parse();
  if (p.pos < cps.length) {
    const rest = pyStrip(p.text.slice(p.pos).join(""));
    throw new FrameError(`text after the frame: ${[...rest].slice(0, 40).join("")}${rest.includes("=") ? " (roles go inside the parentheses)" : ""}`);
  }
  const seen = new Set<string>();
  for (const [role] of (fr as ["frame", string, Arg[]])[2]) {
    if (role === null) continue;
    const key = norm(role);
    if (seen.has(key)) throw new FrameError("repeated role");
    seen.add(key);
  }
  return { target, body, frame: fr };
}

/**
 * The top-level arguments of a frame **with their positions** (code-point indices), the way
 * the reference reads them for `without_parent`/`with_parent`: the written text stays byte for
 * byte around the argument that moves. No `clean_item` here, exactly as in the reference.
 */
export function parseArgs(text: string): Arg[] {
  return new Parser([...text]).parse()[2] as Arg[];
}

export const frameOf = (text: string): Value => parseItem(text).frame;

/** Relation and roles without case or accents; values exact (NFC) and strings without quotes; named args sorted. */
export function canon(v: Value): string {
  if (v[0] === "frame") {
    const pos: string[] = [];
    const nam: [string, string][] = [];
    for (const [role, value] of v[2]) {
      if (role === null) pos.push(canon(value));
      else nam.push([norm(role), canon(value)]);
    }
    nam.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return norm(v[1]) + "(" + [...pos, ...nam.map(([r, x]) => `${r}=${x}`)].join(",") + ")";
  }
  if (v[0] === "list") return "[" + v[1].map(canon).join(",") + "]";
  return v[1].normalize("NFC");
}

export const hashOf = (scope: string, fr: Value): string =>
  createHash("sha256").update(`${scope}\n${canon(fr)}`, "utf8").digest("hex");

/** The canonical form without the top-level trigger: what the frame says; the trigger says when it comes back. */
export function contentOf(fr: Value): string {
  const [kind, name, args] = fr as ["frame", string, Arg[]];
  return canon([kind, name, args.filter(([role]) => role === null || norm(role) !== "trigger")]);
}
