// The lenient save: the classes of refusal the calibration actually produced.
//
// The cases below are the real ones from that package (`a15-refused.json`, cut from the
// calibration's `framepi-calls.jsonl`, in `bench/results/1.1.1/calib-1.1.0/`). What has ONE
// reading is accepted, saying what was adjusted; what has two stays refused. The grammar in
// `frames.ts` does not change — the repair is in the text that arrives, and the strict parser
// is what decides.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FrameError, frameOf, parseItem } from "../src/core/frames.ts";
import { roles, vtext } from "../src/core/terms.ts";
import { relax, relaxedParse } from "../src/core/lenient.ts";

/** the strict parser gives its usual error; the lenient one gives the text and what it did. */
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
  assert.ok(err !== null, "this case has to be refused by the strict parser first");
  const r = relaxedParse(text);
  assert.ok(r !== null, `the lenient pass accepted nothing: ${err}`);
  assert.ok(r!.fixes.length > 0, `accepted without saying what it adjusted: ${text}`);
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

test("a value holding ( [ = goes inside quotes, and the value does not change", () => {
  const r = accepts('note(says=the price was 5 = five euros, who=Bob)');
  assert.ok(r.fixes.some((f) => f.includes("says")), `does not say it was the says: ${r.fixes}`);
  const got = roles(frameOf(r.text));
  assert.equal(vtext(got.get("says") as never), "the price was 5 = five euros");
  assert.equal(vtext(got.get("who") as never), "Bob");
});

test("a repeated role becomes a list — `role=a, role=b` is `role=[a, b]`", () => {
  const r = accepts("person(name=Drimeth Nololan, role=friend, role=doctor, city=Lyon, when=2026-03-07)");
  const got = roles(frameOf(r.text));
  assert.deepEqual([...(got.get("role") as ["list", unknown[]])[1]!].length, 2, "the role did not become a two-item list");
  assert.equal(vtext(got.get("name") as never), "Drimeth Nololan");
  assert.equal(vtext(got.get("city") as never), "Lyon");
  assert.ok(r.fixes.some((f) => f.includes("role")), `does not say it was the role: ${r.fixes}`);
});

test("the missing `)` is closed, and a `]` left after the frame is thrown away", () => {
  const a = accepts("result(action=recorded bus late, outcome=ok, signal=bus pattern continues");
  assert.deepEqual([...roles(frameOf(a.text)).keys()], ["action", "outcome", "signal"]);
  assert.ok(a.fixes.some((f) => f.includes("closing )")), `did not say what was missing: ${a.fixes}`);
  const b = accepts("person(name=Mumex, when=2026-05-19)]");
  assert.equal(vtext(roles(frameOf(b.text)).get("name") as never), "Mumex");
  assert.ok(b.fixes.some((f) => f.includes("trailing")), `did not say it dropped the ]: ${b.fixes}`);
});

test("roles written outside the brackets are moved inside", () => {
  const r = accepts("went(who=Ana, to=concert) where=Recife when=2026-03-07");
  const got = roles(frameOf(r.text));
  assert.equal(vtext(got.get("where") as never), "Recife");
  assert.equal(vtext(got.get("when") as never), "2026-03-07");
  assert.ok(r.fixes.some((f) => f.includes("moved inside")), `did not say it moved them inside: ${r.fixes}`);
});

test("what has two readings stays refused, with the usual message", () => {
  const cases: [string, string][] = [
    // the model wrote `?name=` as if a placeholder were a role: there is no single reading
    // (is it the `name` role? a loose value?), and the reference's grammar has no `?` roles.
    // That is the protocol saying something else, not the parser being quiet.
    ['rule(a=b, ?name=no-web)', "a value with ( [ = or quotes must be quoted"],
    // a loose sentence after the frame: it may be the rest of the value, or another note.
    ["went(who=Ana, to=concert) and then she went to the fair and said it was nice", "text after the frame"],
    // aspas dentro do valor: duas formas de acabar o valor.
    ['note(says=the sign said "close at 5" loudly)', "a value with ( [ = or quotes must be quoted"],
    // 500 characters is the limit of a note, not of a bracket
    [`note(says=${"x".repeat(600)})`, "frame over 500 characters"],
    // a relation that does not exist: that is not a repair, it is a fragment
    [")] : ", "expected a relation name"],
  ];
  for (const [text, why] of cases) {
    const err = strictError(text);
    assert.ok(err !== null && err.startsWith(why), `the strict parser should refuse with "${why}", it said "${err}"`);
    assert.equal(relaxedParse(text), null, `the lenient pass took what has two readings: ${text}`);
  }
});

test("no role the text names is lost in the repair", () => {
  // é o teste do "sem mudar o sentido de nenhum" que se pode fazer sem modelo: os papéis fora de
    // every quote of the original text has to appear in the frame the strict parser accepts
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

test("a loose sentence is not a frame missing its )", () => {
    // closing a sentence into a relation invents a relation out of the first word and throws
    // the rest away — the worst kind of repair, because it saves something and nobody notices
  for (const t of ["this is not a frame", "remember that Ana liked the sea", "Ana went to Lisbon"])
    assert.equal(relaxedParse(t), null, `the lenient pass closed a sentence into a relation: ${t}`);
    // what does carry roles has a single reading, and that one is still accepted
  const r = relaxedParse('said what="the door is locked"');
  assert.ok(r !== null && /the door is locked/.test(r.text), "said what=… tem leitura única");
});

test("a repair cuts by characters, not by code units — text outside the BMP keeps its name", () => {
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
