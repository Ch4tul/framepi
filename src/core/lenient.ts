// The lenient save: what the strict parser refuses only because of punctuation.
//
// A frame the strict parser refuses usually says exactly one thing and is stopped by a bracket:
// a value holding `( [ =` with no quotes around it, a role written twice, a `)` that never came,
// a relation name that never arrives, words left over after the frame. The counts behind that
// claim are in `bench/results/1.1.1/` and the story is in the CHANGELOG; the rule here is short.
//
// Repair what has exactly ONE reading, and say what was repaired. What is ambiguous is refused
// with the usual message. This is not a second grammar next to the old one: it repairs the text,
// and `frames.ts` decides — if the strict parser still refuses after the repair, the frame is not
// saved. The grammar, the canonical form and the hash do not change, and `test/parse.test.ts`
// reads the same text it always read.
import { parseItem } from "./frames.ts";
import { norm } from "./language.ts";

const FORBIDDEN = ["(", ")", "[", "]", "=", '"', "'"];

type Raw = { role: string | null; raw: string };

/** a frame's top-level arguments, read by hand: only quotes, brackets and nesting matter. Also
 * returns the text left after the `)` that closes the relation, which is where `text after the
 * frame` usually is. */
function scan(body: string): { rel: string; args: Raw[]; tail: string; unclosed: boolean } | null {
  const cps = [...body];
  let i = 0;
  while (i < cps.length && cps[i] === " ") i++;
  let rel = "";
  while (i < cps.length && /[^\s(=,]/u.test(cps[i] as string)) { rel += cps[i]; i++; }
  const relEnd = i;
  if (i < cps.length && cps[i] === "=") return { rel, args: splitTail(cps.slice(i)), tail: "", unclosed: true };
  while (i < cps.length && cps[i] !== "(") i++;
  if (i >= cps.length) {
    // No parenthesis at all: only a `role=` after the relation has one reading (`said what="x"` is
    // `said(what="x")`). A loose sentence — "this is not a frame" — is not a frame missing its `)`,
    // and closing it would invent a relation out of the first word and drop the rest.
    if (rel === "") return null;
    if (!/(^|[\s,(])[?]?\p{L}[\p{L}\p{N}_]*\s*=(?!=)/u.test(cps.slice(relEnd).join(""))) return null;
    return { rel, args: splitTail(cps.slice(relEnd)), tail: "", unclosed: true };
  }
  let depth = 1;                     // o `(` da relação já está aberto
  let quoted = false;
  const args: Raw[] = [];
  let cur = "";
  let tail = "";
  let closed = false;
  for (let k = i + 1; k < cps.length; k++) {   // the `(` that opens the relation belongs to no argument
    const c = cps[k] as string;
    if (c === '"') quoted = !quoted;
    if (!quoted) {
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") {
        if (depth === 1 && c === ")") { tail = cps.slice(k + 1).join(""); closed = true; break; }
        depth = Math.max(0, depth - 1);
      } else if (c === "," && depth === 1) { args.push({ role: null, raw: cur }); cur = ""; continue; }
    }
    if (depth >= 1) cur += c;
  }
  if (cur.trim() !== "") args.push({ role: null, raw: cur });
  if (!closed) return { rel, args, tail: "", unclosed: true };
  return { rel, args, tail, unclosed: false };
}

/** the text after the `)` splits where each `role=` begins. Outside a frame a comma is not
 * written this way, and no value here may cross a `role=`: outside a frame, a new `role=` is a
 * new role, always. */
function splitRoles(cps: string[]): Raw[] {
  const out: string[] = [];
  let depth = 0, quoted = false, cur = "";
  for (let k = 0; k < cps.length; k++) {
    const c = cps[k] as string;
    if (c === '"') quoted = !quoted;
    if (!quoted) {
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      else if (c === "," && depth === 0) { out.push(cur); cur = ""; continue; }
      else if (depth === 0 && cur.endsWith(" ") && /[\p{L}?_]/u.test(c)) {
        const rest = cps.slice(k).join("");
        if (/^[?\p{L}][\p{L}\p{N}_]*\s*=(?!=)/u.test(rest) && !/=$/.test(cur.trim())) {
          out.push(cur); cur = c; continue;
        }
      }
    }
    cur += c;
  }
  if (cur.trim() !== "") out.push(cur);
  return out.map((x) => ({ role: null, raw: x }));
}

/** `role=value, role=value` read by hand, at one level. */
function splitTail(cps: string[]): Raw[] {
  const out: Raw[] = [];
  let depth = 0;
  let quoted = false;
  let cur = "";
  for (const c of cps) {
    if (c === '"') quoted = !quoted;
    if (!quoted) {
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      else if (c === "," && depth === 0) { out.push({ role: null, raw: cur }); cur = ""; continue; }
    }
    cur += c;
  }
  if (cur.trim() !== "") out.push({ role: null, raw: cur });
  return out;
}

/** splits `role=value` out of raw text; a value with no `=` is positional. */
function argOf(raw: string): Raw {
  const t = raw.trim();
  // the scanner walks code points, so the cut comes from the same array: `t.slice(k)` counts UTF-16
  // units, and a role that begins with a character outside the BMP came back a character short,
  // with `=` left at the start of its value — `note(𠀀name=a(b))` was saved as `note(𠀀nam="=a(b)")`
  // and the reply said `𠀀nam was quoted`, in the one module whose promise is that it only repairs
  // what has a single reading. One array, cut from it; the loop stops rebuilding it every turn.
  const cps = [...t];
  let depth = 0;
  let quoted = false;
  for (let k = 0; k < cps.length; k++) {
    const c = cps[k] as string;
    if (c === '"') quoted = !quoted;
    if (!quoted) {
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      else if (c === "=" && depth === 0) {
        const role = cps.slice(0, k).join("").trim();
        if (/^[?]?\p{L}[\p{L}\p{N}_]*$/u.test(role)) return { role, raw: cps.slice(k + 1).join("").trim() };
      }
    }
  }
  return { role: null, raw: t };
}

/**
 * the text with everything that had a single reading repaired, and what was repaired. `null`
 * when there is no single reading — then the strict parser is called with the original text, and
 * the refusal is the one the model already knows.
 */
export function relax(text: string): { text: string; fixes: string[] } | null {
  const t = text.trim();
  const head = /^#([1-9][0-9]*)[ \t\n]*:[ \t\n]*/u.exec(t);
  const prefix = head ? head[0] : "";
  const body = head ? t.slice(prefix.length) : t;
  const sc = scan(body);
  if (sc === null || sc.rel === "" || !/^\p{L}[\p{L}\p{N}_]*$/u.test(sc.rel)) return null;
  const fixes: string[] = [];

  // 1. the missing `)`, or a frame that never closes: there is one way to close it
  if (sc.unclosed) fixes.push("the closing ) was missing");
  // 1b. a quote that opens and never closes: the value is everything that comes after it
  const dq = (body.match(/"/g) ?? []).length;
  if (dq % 2 === 1) return null;                 // two readings of where the value ends: refused

  // 2. text after the frame: closing litter, or roles written outside the brackets. A loose
  //    sentence after the frame has no single reading — it stays refused.
  const tail = sc.tail.trim();
  let inside = sc.args;
  if (tail !== "") {
    const junk = [...tail].every((c) => "]),;:.".includes(c) || c === " ");
    if (junk) {
      fixes.push(`the trailing ${JSON.stringify(tail)} after the frame was dropped`);
    } else if (tail.split(",").every((x) => argOf(x).role !== null) && tail.includes("=")) {
      inside = [...inside, ...splitRoles([...tail])];
      fixes.push("the roles written after the frame moved inside it");
    } else return null;
  }

  // 3. an unquoted value holding notation characters: quoting it changes no value
  const fixed: Raw[] = [];
  for (const a of inside) {
    const one = argOf(a.raw);
    if (one.role !== null && one.raw !== "" && one.raw[0] !== '"' && one.raw[0] !== "[") {
      const has = FORBIDDEN.some((c) => one.raw.includes(c));
      // a single quote inside the value stops nothing: the value goes in double quotes. A double
      // quote does: there are then two readings of where the value ends, and the frame stays refused.
      if (has && !one.raw.includes('"')) {
        fixed.push({ role: one.role, raw: `"${one.raw}"` });
        fixes.push(`${one.role} was quoted`);
        continue;
      }
      if (has) return null;                       // quotes inside the value: two readings, refused
    }
    fixed.push({ role: one.role, raw: one.raw });
  }

  // 4. a repeated role: a list. `role=a, role=b` is the same thing as `role=[a, b]`
  const seen = new Map<string, number>();
  const merged: Raw[] = [];
  for (const a of fixed) {
    if (a.role === null) { merged.push(a); continue; }
    const key = norm(a.role);
    if (!seen.has(key)) { seen.set(key, merged.length); merged.push(a); continue; }
    const at = seen.get(key) as number;
    const prev = merged[at] as Raw;
    const asList = (v: string): string => v.startsWith("[") && v.endsWith("]") ? v.slice(1, -1).trim() : v;
    merged[at] = { role: prev.role, raw: `[${asList(prev.raw)}, ${asList(a.raw)}]` };
    fixes.push(`${a.role} was joined into one list`);
  }

  const out = prefix + sc.rel + "(" + merged.map((a) => (a.role === null ? a.raw : `${a.role}=${a.raw}`)).join(", ") + ")";
  return { text: out.replace(/\s+/g, " ").trim(), fixes: [...new Set(fixes)] };
}

/** the lenient text for when the strict parser refuses; `null` when there is still no single reading. */
export function relaxedParse(text: string): { text: string; fixes: string[] } | null {
  const r = relax(text);
  if (r === null) return null;
  try {
    parseItem(r.text);
  } catch {
    return null;
  }
  return r;
}
