// A15 — a porta de entrada, medida fora de linha (docs/BACKLOG.md, A15; docs/GOAL-1.1.1.md, A15).
//
// «entra se aceitar a maioria sem mudar o sentido de nenhum». O pacote é `runs/a15-refused.json`:
// os frames que o parser rígido recusou durante a calibração 1.1.0, com a razão de cada recusa.
// Para cada um: o leniente aceita? e o que aceita tem as mesmas palavras do que foi enviado — nem
// uma palavra do pedido a menos, nenhuma palavra que o modelo não tenha escrito a mais.
//
//   node --experimental-strip-types --no-warnings tools/a15-gate.ts [runs/a15-refused.json]
//
// Não corre nada no modelo. É a mesma coisa que `npm test` prova por classe, mas nos 281 casos
// reais, que é o que decide se o A15 entra na 1.1.1.
import { readFileSync } from "node:fs";
import { parseItem } from "../src/core/frames.ts";
import { relaxedParse } from "../src/core/lenient.ts";

const file = process.argv[2] || "runs/a15-refused.json";
const rows = JSON.parse(readFileSync(file, "utf8")) as { reason: string; frame: string }[];

/** as palavras de um frame: letras e números com . / - _ dentro (versões, caminhos, erros). */
const words = (s: string): string[] => s.match(/[\p{L}\p{N}][\p{L}\p{N}._/-]*/gu) || [];
const bag = (xs: string[]): Map<string, number> => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) || 0) + 1);
  return m;
};
/** as palavras de um texto e as etiquetas de papel (o que aparece antes de um `=`). */
const labels = (s: string): Set<string> => new Set((s.match(/([\p{L}][\p{L}\p{N}_]*)\s*=/gu) || []).map((t) => t.replace(/\s*=$/, "")));

/**
 * O que se perdeu e o que apareceu entre o texto enviado e o que o parser aceitou. As etiquetas de
 * papel contam-se uma vez só quando dois papéis iguais são juntados numa lista (`role=friend,
 * role=doctor` → `role=[friend, doctor]`), por isso a sua contagem não é prova de nada: o que tem
 * de sobreviver são os **valores**, palavra a palavra.
 */
function diff(before: string, after: string): { lost: string[]; added: string[] } {
  const skip = new Set([...labels(before), ...labels(after)]);
  const a = bag(words(before));
  const b = bag(words(after));
  const lost: string[] = [];
  const added: string[] = [];
  for (const [k, n] of a) {
    const left = (skip.has(k) ? 1 : n) - (b.get(k) || 0);
    if (left > 0) lost.push(...Array(skip.has(k) ? 1 : left).fill(k));
    b.delete(k);
  }
  for (const [k, n] of b) if (n > 0 && !skip.has(k)) added.push(...Array(n).fill(k));
  return { lost, added };
}

/** O A15 é sobre sintaxe da nossa notação. Uma recusa com outra razão não é dele. */
const SYNTAX = [
  "must be quoted",
  "repeated role",
  "text after the frame",
  "expected a relation name",
  "missing ')'",
  "over 500 characters",
  "unclosed quotes",
  "roles go inside the parentheses",
];
const isSyntax = (reason: string): boolean => SYNTAX.some((p) => reason.includes(p));

const strictFails = (t: string): boolean => {
  try {
    parseItem(t);
    return false;
  } catch {
    return true;
  }
};

let accepted = 0;
let stillRefused = 0;
let notStrictFirst = 0;
let semantic = 0;
const changed: { frame: string; reason: string; lost: string[]; added: string[] }[] = [];
const byReason = new Map<string, { total: number; ok: number; changed: number; syntax: boolean }>();

for (const r of rows) {
  const syntax = isSyntax(r.reason);
  const rec = byReason.get(r.reason) || { total: 0, ok: 0, changed: 0, syntax };
  rec.total++;
  if (!syntax) semantic++;
  if (!strictFails(r.frame)) notStrictFirst++;
  const relaxed = relaxedParse(r.frame);
  if (relaxed === null) {
    stillRefused++;
    byReason.set(r.reason, rec);
    continue;
  }
  accepted++;
  rec.ok++;
  const d = diff(r.frame, relaxed.text);
  if (d.lost.length > 0 || d.added.length > 0) {
    rec.changed++;
    changed.push({ frame: r.frame, reason: r.reason, ...d });
  }
  byReason.set(r.reason, rec);
}

const syn = rows.filter((r) => isSyntax(r.reason));
const synOk = syn.filter((r) => relaxedParse(r.frame) !== null).length;
const synChanged = changed.filter((c) => isSyntax(c.reason)).length;

console.log(`ficheiro: ${file}`);
console.log(`recusados lidos: ${rows.length}  (sintaxe ${syn.length}, outras razões ${semantic})`);
console.log(`  aceites pelo leniente: ${accepted} (${((accepted / rows.length) * 100).toFixed(0)}%)`);
console.log(`  continuam recusado:    ${stillRefused}`);
console.log(`  sentido mudado:        ${changed.length}`);
if (notStrictFirst > 0)
  console.log(`  nota: ${notStrictFirst} passavam no rígido a sós — são recusas do contexto (nome, #n, já existe), não da sintaxe`);
console.log(`\nSÓ A SINTAXE (a porta do A15): aceites ${synOk} de ${syn.length} (${((synOk / syn.length) * 100).toFixed(0)}%), sentido mudado ${synChanged}`);
console.log("\npor classe de recusa:");
const by = [...byReason.entries()].sort((x, y) => y[1].total - x[1].total);
for (const [reason, c] of by) {
  console.log(
    `  ${c.syntax ? "sintaxe" : "contexto"}  ${String(c.total).padStart(3)} aceites ${String(c.ok).padStart(3)}  sentido mudado ${String(c.changed).padStart(2)}  — ${reason}`,
  );
}
if (changed.length > 0) {
  console.log("\no que mudou de sentido (até 6):");
  for (const c of changed.slice(0, 6)) {
    console.log(`  perdido: ${c.lost.slice(0, 6).join(" ")}  acrescentado: ${c.added.slice(0, 6).join(" ")}`);
    console.log(`    ${c.frame.slice(0, 160)}`);
  }
}
const gate = synOk * 2 > syn.length && synChanged === 0;
console.log(
  `\nporta do A15: ${gate ? "PASSA" : "NÃO PASSA"} — ${synOk}/${syn.length} da sintaxe aceite (tem de ser a maioria) e ${synChanged} com o sentido mudado (têm de ser zero)`,
);
