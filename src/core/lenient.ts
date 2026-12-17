// A15 — o save leniente.
//
// A calibração recusou 12% dos frames enviados, e ~95% das 281 recusas eram sintaxe da nossa
// notação, não sentido: um valor com `( [ =` sem aspas em volta (106), um papel repetido (58),
// texto a mais depois do frame (29), o nome duma relação que não chega (24), um `)` que falta (17),
// um frame de mais de 500 caracteres (13). Em todos estes o modelo quis dizer uma coisa só e foi
// travado por um ponteiro; o que ele fez a seguir foi tentar de novo com outra forma, e é isso que
// as espirais de escrita custam.
//
// Este módulo aceita o que tem UMA leitura só e diz o que ajustou; o que é ambíguo continua
// recusado, com a mensagem de sempre. Não é uma gramática nova ao lado da antiga: é um remendo na
// texto, e quem decide é sempre o parser rígido de frames.ts — se depois do remendo ele ainda
// recusa, o frame não é salvo. A gramática, o canónico e o hash não mudam; o teste dourado do
// parser (test/parse.test.ts) lê o mesmo texto de sempre.
import { parseItem } from "./frames.ts";
import { norm } from "./language.ts";

const FORBIDDEN = ["(", ")", "[", "]", "=", '"', "'"];

type Raw = { role: string | null; raw: string };

/** os argumentos de topo dum frame, lidos à mão: só aspas, parêntesis e invólucros. Devolve
 * também o texto que sobra depois do `)` que fecha a relação, que é onde o `text after the frame`
 * costuma estar. */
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
  for (let k = i + 1; k < cps.length; k++) {   // o `(` que abre a relação não pertence a nenhum argumento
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

/** o texto depois do `)` divide-se onde cada `papel=` começa: fora dele não há vírgulas por
 * costume, e aqui não há valor que atravesse um `papel=` — fora do frame, um `papel=` novo é um
 * papel novo. */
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

/** `role=value, role=value` lidos à mão, ao mesmo nível. */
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

/** divide `role=value` do texto cru; um valor sem `=` é posicional. */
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
 * A15: o texto, com o que tinha uma leitura só reparado, e o que foi reparado. `null` quando não
 * há leitura única — aí chama-se o parser rígido com o texto original e a recusa é a de sempre.
 */
export function relax(text: string): { text: string; fixes: string[] } | null {
  const t = text.trim();
  const head = /^#([1-9][0-9]*)[ \t\n]*:[ \t\n]*/u.exec(t);
  const prefix = head ? head[0] : "";
  const body = head ? t.slice(prefix.length) : t;
  const sc = scan(body);
  if (sc === null || sc.rel === "" || !/^\p{L}[\p{L}\p{N}_]*$/u.test(sc.rel)) return null;
  const fixes: string[] = [];

  // 1. o `)` que falta, ou um quadro que não fecha: só há uma forma de o fechar
  if (sc.unclosed) fixes.push("the closing ) was missing");
  // 1b. uma aspa que abre e não fecha: o valor é tudo o que vem até ao fim
  const dq = (body.match(/"/g) ?? []).length;
  if (dq % 2 === 1) return null;                 // duas leituras de onde o valor acaba: recusa

  // 2. texto depois do frame: lixo de fecho, ou papéis escritos fora dos parêntesis. Uma frase
  //    solta depois do frame não tem leitura única — essa continua recusada.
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

  // 3. valor sem aspas que tem carácter da notação lá dentro: as aspas não mudam o valor
  const fixed: Raw[] = [];
  for (const a of inside) {
    const one = argOf(a.raw);
    if (one.role !== null && one.raw !== "" && one.raw[0] !== '"' && one.raw[0] !== "[") {
      const has = FORBIDDEN.some((c) => one.raw.includes(c));
      // uma aspa simples dentro do valor não impede nada: o valor vai entre aspas duplas. Uma
      // aspa dupla não: aí há duas leituras do que acabou o valor, e o frame continua recusado.
      if (has && !one.raw.includes('"')) {
        fixed.push({ role: one.role, raw: `"${one.raw}"` });
        fixes.push(`${one.role} was quoted`);
        continue;
      }
      if (has) return null;                       // aspas dentro do valor: duas leituras, recusa
    }
    fixed.push({ role: one.role, raw: one.raw });
  }

  // 4. papel repetido: uma lista. `role=a, role=b` é a mesma coisa que `role=[a, b]`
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

/** A15: o texto leniente quando o rígido recusa; `null` quando continua sem leitura. */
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
