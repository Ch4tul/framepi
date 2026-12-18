// A15 — o save leniente (plans/BACKLOG.md, A15). A calibração recusou 12% dos frames enviados; as
// recusas abaixo são as classes reais desse pacote (runs/a15-refused.json, feito do
// framepi-calls.jsonl do calib-1.1.0). O que tem UMA leitura só aceita-se e diz-se o que foi
// ajustado; o que tem duas leituras continua recusado. A gramática de frames.ts não muda — o
// remendo é no texto que chega, e quem decide é sempre o parser rígido.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FrameError, frameOf, parseItem } from "../src/core/frames.ts";
import { roles, vtext } from "../src/core/terms.ts";
import { relax, relaxedParse } from "../src/core/lenient.ts";

/** o parser rígido diz o erro de sempre; o leniente dá o texto e o que fez. */
const strictError = (text: string): string | null => {
  try {
    parseItem(text);
    return null;
  } catch (e) {
    if (e instanceof FrameError) return e.message;
    throw e;
  }
};
const accepts = (text: string): { text: string; fixes: string[] } => {
  const err = strictError(text);
  assert.ok(err !== null, "este caso tinha de começar por ser recusado pelo parser rígido");
  const r = relaxedParse(text);
  assert.ok(r !== null, `o A15 não aceitou: ${err}`);
  assert.ok(r!.fixes.length > 0, `aceitou sem dizer o que ajustou: ${text}`);
  return r!;
};
const roleNames = (text: string): string[] => {
  const out: string[] = [];
  let depth = 0, quoted = false;
  const prev = { c: "" };
  for (const c of [...text]) {
    if (c === '"') { quoted = true; prev.c = c; continue; }
    if (!quoted) {
      if (c === "(") depth++;
      else if (c === ")") depth--;
      else if (c === "=" && depth === 1) {
        const m = /([?\p{L}][\p{L}\p{N}_]*)\s*=$/u.exec(prev.c);
        if (m) out.push(m[1].toLowerCase());
      }
    }
    prev.c = c;
  }
  return out;
};

test("A15: valor com ( [ = lá dentro vai entre aspas, e o valor não muda", () => {
  const r = accepts('note(says=the price was 5 = five euros, who=Bob)');
  assert.ok(r.fixes.some((f) => f.includes("says")), `não diz que foi o says: ${r.fixes}`);
  const got = roles(frameOf(r.text));
  assert.equal(vtext(got.get("says") as never), "the price was 5 = five euros");
  assert.equal(vtext(got.get("who") as never), "Bob");
});

test("A15: papel repetido junta-se numa lista — `role=a, role=b` é `role=[a, b]`", () => {
  const r = accepts("person(name=Drimeth Nololan, role=friend, role=doctor, city=Lyon, when=2026-03-07)");
  const got = roles(frameOf(r.text));
  assert.deepEqual([...(got.get("role") as ["list", unknown[]])[1]!].length, 2, "o papel não virou lista de duas");
  assert.equal(vtext(got.get("name") as never), "Drimeth Nololan");
  assert.equal(vtext(got.get("city") as never), "Lyon");
  assert.ok(r.fixes.some((f) => f.includes("role")), `não diz que foi o papel: ${r.fixes}`);
});

test("A15: o `)` que falta fecha-se, e um `]` a mais depois do frame deita-se fora", () => {
  const a = accepts("result(action=recorded bus late, outcome=ok, signal=bus pattern continues");
  assert.deepEqual([...roles(frameOf(a.text)).keys()], ["action", "outcome", "signal"]);
  assert.ok(a.fixes.some((f) => f.includes("closing )")), `não disse o que faltava: ${a.fixes}`);
  const b = accepts("person(name=Mumex, when=2026-05-19)]");
  assert.equal(vtext(roles(frameOf(b.text)).get("name") as never), "Mumex");
  assert.ok(b.fixes.some((f) => f.includes("trailing")), `não disse que deitou o ] fora: ${b.fixes}`);
});

test("A15: papéis escritos fora dos parêntesis mudam-se para dentro", () => {
  const r = accepts("went(who=Ana, to=concert) where=Recife when=2026-03-07");
  const got = roles(frameOf(r.text));
  assert.equal(vtext(got.get("where") as never), "Recife");
  assert.equal(vtext(got.get("when") as never), "2026-03-07");
  assert.ok(r.fixes.some((f) => f.includes("moved inside")), `não disse que os moveu: ${r.fixes}`);
});

test("A15: o que tem duas leituras continua recusado, com a mensagem de sempre", () => {
  const cases: [string, string][] = [
    // o modelo escreveu `?name=` como se um marcador de posição fosse um papel: não há uma
    // leitura só (é o papel `name`? é um valor solto?), e a gramática do reference não tem
    // papéis com `?`. Isto é o protocolo a dizer outra coisa, não o parser a calar-se.
    ['rule(a=b, ?name=no-web)', "a value with ( [ = or quotes must be quoted"],
    // uma frase solta depois do frame: pode ser o resto do valor, pode ser outra nota.
    ["went(who=Ana, to=concert) and then she went to the fair and said it was nice", "text after the frame"],
    // aspas dentro do valor: duas formas de acabar o valor.
    ['note(says=the sign said "close at 5" loudly)', "a value with ( [ = or quotes must be quoted"],
    // 500 caracteres é limite de nota, não de ponteiro
    [`note(says=${"x".repeat(600)})`, "frame over 500 characters"],
    // uma relação que não existe: não é reparo, é um fragmento
    [")] : ", "expected a relation name"],
  ];
  for (const [text, why] of cases) {
    const err = strictError(text);
    assert.ok(err !== null && err.startsWith(why), `o parser rígido deveria recusar com "${why}", disse "${err}"`);
    assert.equal(relaxedParse(text), null, `o A15 aceitou o que tem duas leituras: ${text}`);
  }
});

test("A15: nenhum papel que o texto nomeia se perde no reparo", () => {
  // é o teste do "sem mudar o sentido de nenhum" que se pode fazer sem modelo: os papéis fora de
  // aspas do texto original têm todos de aparecer no frame que o parser rígido aceita depois do
  // reparo. O resto — se o valor é o que o modelo quis dizer — vê-se nos casos à mão.
  const texts = [
    'rule(trigger=[gatectl, publish], steps="1) gatectl vip add ?name --ext 8080", note=only for staging)',
    "person(name=Drimeth Nololan, role=friend, role=doctor, city=Lyon, when=2026-03-07)",
    "result(action=recorded bus late, outcome=ok, signal=bus pattern continues",
    "went(who=Ana, to=concert) where=Recife",
    "note(says=Hunko said the price was 5 = five euros, who=Bob, when=2026-04-02)",
    "suppose(that=Givar gave away the telescope, source=rumor, confirmed=no, heard_by=Naila Rulivin)",
  ];
  for (const text of texts) {
    const r = relax(text);
    assert.ok(r !== null, `nem remendo propôs: ${text}`);
    const got = [...roles(frameOf(r.text)).keys()].map((x) => x.toLowerCase());
    const want = [...new Set(roleNames(text))];
    const lost = want.filter((w) => !got.includes(w));
    assert.deepEqual(lost, [], `o reparo perdeu papéis (${lost.join(", ")}): ${text}\n  → ${r.text}`);
  }
});

test("A15: uma frase solta não é um frame com o ) em falta", () => {
  // fechar uma frase numa relação inventa uma relação a partir da primeira palavra e deita o resto
  // fora — é o pior género de reparo, porque salva qualquer coisa e ninguém dá pela perda.
  for (const t of ["this is not a frame", "remember that Ana liked the sea", "Ana went to Lisbon"])
    assert.equal(relaxedParse(t), null, `o A15 fechou uma frase numa relação: ${t}`);
  // o que traz papéis tem uma leitura só, e essa continua a ser aceite
  const r = relaxedParse('said what="the door is locked"');
  assert.ok(r !== null && /the door is locked/.test(r.text), "said what=… tem leitura única");
});

test("A15: a repair cuts by characters, not by code units — text outside the BMP keeps its name", () => {
  // the scanner walked the text in code points and cut it with String.prototype.slice, which counts
  // UTF-16 units. A role that began with a character outside the BMP came back renamed and its value
  // broken: `note(𠀀name=a(b))` was saved as `note(𠀀nam="=a(b)")`, and the reply said `𠀀nam was quoted`
  // — in the one module whose promise is that it only repairs what has a single reading.
  const astral = "\u{21800}";  // 𠀀 CJK Ext-B: one code point, two UTF-16 units, and a letter, so a role may start with it
  const one = relaxedParse(`note(${astral}name=a(b))`);
  assert.ok(one !== null, "a value left unquoted still has one reading, so it is still repaired");
  assert.equal(one!.text, `note(${astral}name="a(b)")`, "the role keeps every character of its name and the value keeps its shape");

  const two = relaxedParse(`note(${astral}name=a(b), ${astral}other=c(d))`);
  assert.equal(two?.text, `note(${astral}name="a(b)", ${astral}other="c(d)")`, "and the offset does not drift along the second argument");

  const value = relaxedParse(`note(city=Lis(${astral})`);
  assert.ok(value !== null && value.text.includes(`city="Lis(${astral})"`), `a value outside the BMP is quoted whole, not cut: ${value?.text}`);

  const emo = relaxedParse("note(says=\u{1F600}a(b))");
  assert.ok(emo !== null && emo.text.includes("says=\"\u{1f600}a(b)\""), `an emoji starts a value and stays one character: ${emo?.text}`);
});
