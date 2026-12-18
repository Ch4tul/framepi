// The index and the memory's own morphology against the reference (§5.4, §3.4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger, type Step } from "../src/core/ledger.ts";
import { applyStep } from "./support.ts";
import { conditionWords, decodeConditions } from "../src/core/terms.ts";
import { Index } from "../src/core/index.ts";
import { Affixes, COLD, learnAffixes, sameWord, wordHits, type Known } from "../src/core/learn.ts";
import { endsOf, tokens } from "../src/core/language.ts";
import { frameOf } from "../src/core/frames.ts";

/** the trigger words as the index keeps them, read from the table: the core's accessor existed
 * only for this assertion, and a getter that nothing in the product calls is not an API. */
const triggerOf = (l: Ledger, i: number): string[] =>
  conditionWords(decodeConditions((l.q1("SELECT trigger FROM current WHERE id=?", i) as string | null) ?? ""));

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const g = JSON.parse(gunzipSync(readFileSync(join(here, "index-golden.json.gz"))).toString());

function memory(): { l: Ledger; i: Index } {
  const l = new Ledger(":memory:");
  l.project = "p:aaaa";
  l.session = "S1";
  for (const st of g.script as (Step & { day: number })[]) {
    l.now = st.day * DAY;
    applyStep(l, st);
  }
  l.now = 104 * DAY;
  return { l, i: new Index(l) };
}

const { l, i: ix } = memory();
const kn: Known = new Affixes(l).get();

const sortedE = (m: Map<string, number>): [string[], number][] =>
  [...m.entries()].map(([k, v]) => [k.split("\t"), v] as [string[], number]).sort((a, b) => (a[0][0]! < b[0][0]! ? -1 : a[0][0]! > b[0][0]! ? 1 : a[0][1]! < b[0][1]! ? -1 : a[0][1]! > b[0][1]! ? 1 : a[1] - b[1]));

test("the memory learns its own endings and beginnings from what it wrote (§3.4)", () => {
  const [E, eb, B, bb] = kn;
  assert.equal(eb, g.affixes.eb, "the bar of endings");
  assert.deepEqual(sortedE(E), g.affixes.E, "pairs of endings, counted by stem");
  assert.deepEqual(sortedE(B), g.affixes.B, "pairs of beginnings, counted per alphabet");
  assert.deepEqual([...bb.entries()].sort((a, b) => a[0] - b[0]), g.affixes.bb, "the bar of beginnings per alphabet");
  assert.ok(g.affixes.bb.length > 0, "at least one alphabet was measured");
});

test("the same word in another form: learned, and what a cold memory already links", () => {
  for (const [a, b, withKnown, cold] of g.sameWord as [string, string, boolean, boolean][]) {
    assert.equal(sameWord(a, b, kn), withKnown, `sameWord(${a}, ${b}) learned`);
    assert.equal(sameWord(a, b, COLD), cold, `sameWord(${a}, ${b}) cold`);
  }
  const learnedOnly = (g.sameWord as [string, string, boolean, boolean][]).filter(([, , w, c]) => w && !c);
  assert.ok(learnedOnly.length > 0, "learning has to buy something: closed/closing is not the same word to a cold memory");
});

test("which words of the trigger are the same word as a word of the situation", () => {
  for (const c of g.wordHits as { G: string[]; R: string[]; known: string[]; cold: string[] }[]) {
    assert.deepEqual([...wordHits(c.G, c.R, kn)].sort(), c.known, `wordHits known ${c.G[0]}…`);
    assert.deepEqual([...wordHits(c.G, c.R, COLD)].sort(), c.cold, `wordHits cold ${c.G[0]}…`);
  }
  const unspaced = (g.wordHits as { G: string[]; known: string[] }[]).filter((c) => /[㄰-鿿฀-๿]/.test(c.G[0] as string));
  assert.ok(unspaced.length > 0 && unspaced.some((c) => c.known.length > 0), "a word of an unspaced script is found by its pairs");
});

test("Japanese: the kana a kanji stem conjugates in, learned from what the memory wrote, and the stems found by them (§3.4)", () => {
  const ja = g.kana as { vocab: string; J: [string[], number][]; hits: { G: string; R: string[]; known: string[]; cold: string[] }[] };
  const kj = learnAffixes(tokens(ja.vocab, 500));
  assert.deepEqual(sortedE(kj[4]), ja.J, "pairs of kana, counted by kanji");
  for (const c of ja.hits) {
    assert.deepEqual([...wordHits([c.G], c.R, kj)].sort(), c.known, `wordHits learned ${c.G}`);
    assert.deepEqual([...wordHits([c.G], c.R, COLD)].sort(), c.cold, `wordHits cold ${c.G}`);
  }
  const found = (G: string, R: string, kn: Known): boolean => wordHits([G], tokens(R), kn).size > 0;
  assert.ok(found("食べる", "昨日寿司を食べた", COLD), "a shared first kana needs nothing learned");
  assert.ok(!found("書く", "手紙を書いた", COLD) && found("書く", "手紙を書いた", kj), "く/い is learned, not known in advance");
  assert.ok(!found("生きる", "子供が生まれた", kj), "a kana pair seen after one kanji is chance");
  assert.ok(!found("書く", "書類を出した", kj), "a kanji followed by another kanji is another word");
});

test("the focus the reference tokenized is the focus we tokenize", () => {
  for (const c of g.cases as { focus: string; tokens: string[] }[]) {
    assert.deepEqual(tokens(endsOf(c.focus)), c.tokens, `tokens of ${JSON.stringify(c.focus)}`);
  }
});

test("which rule the situation calls — and what a request does to it (§5.4)", () => {
  for (const c of g.cases as { focus: string; request: string; tokens: string[]; ids: number[]; strength: [number, boolean][] }[]) {
    assert.deepEqual(ix.matchTriggers(c.tokens, c.request), c.ids, `matchTriggers(${JSON.stringify(c.focus)}, ${JSON.stringify(c.request)})`);
    assert.deepEqual(ix.matchTriggers(c.tokens, c.request, true), c.strength, `and with strength for ${JSON.stringify(c.focus)}`);
  }
  const almost = (g.near as { request: string; ids: number[] }[]).find((n) => n.ids.length > 0);
  assert.ok(almost, "the fixture has a rule the request almost matches");
  assert.deepEqual(ix.matchTriggers(tokens(endsOf(almost.request)), ""), almost.ids.length === 0 ? [] : [], "the half-matched rule is NOT returned as a match");
});

test("near_triggers names the rule that only half matched, and honours skip_roots", () => {
  for (const n of g.near as { request: string; ids: number[]; skip: number[] }[]) {
    assert.deepEqual(ix.nearTriggers(n.request), n.ids, `nearTriggers(${JSON.stringify(n.request)})`);
    assert.deepEqual(ix.nearTriggers(n.request, [2]), n.skip, `nearTriggers(${JSON.stringify(n.request)}, skipping the root of #2)`);
  }
  const hit = (g.near as { request: string; ids: number[] }[]).find((n) => n.ids.length > 0) as { request: string; ids: number[] };
  assert.deepEqual(ix.nearTriggers(hit.request, hit.ids), [], "skipping the root of the rule that half matched takes it out");
});

test("rarity, bm25 and the relation of a frame (§5.4, §5.8)", () => {
  for (const [t, n] of Object.entries(g.df as Record<string, number>)) assert.equal(ix.df(t), n, `df(${t})`);
  assert.deepEqual(ix.matchSql(["a", "b"]), g.matchSql[0]);
  assert.deepEqual(ix.matchSql(["a", "b"], "AND"), g.matchSql[1]);
  assert.deepEqual(ix.matchSql([]), g.matchSql[2]);
  assert.deepEqual(ix.byKind(["migrate", "schema"], "rule", 5).map((r) => [r.id, r.hash, r.text]), g.byKind, "byKind, best first");
  assert.deepEqual([ix.countSet(["migrate", "schema"], "rule"), ix.countSet(["slow", "lag"], "rule"), ix.countSet(["zzz"], "rule")], g.countSet);
  for (const r of g.relatives as { text: string; same: number[]; any: number[] }[]) {
    const fr = frameOf(r.text);
    assert.deepEqual(ix.relatives(fr), r.same, `relatives of ${JSON.stringify(r.text)}`);
    assert.deepEqual(ix.relatives(fr, false), r.any, `relatives of any relation`);
  }
});

test("what a rule scored since its content version (§4.4)", () => {
  for (const [id, res] of Object.entries(g.resultsSince as Record<string, [number, string][]>)) {
    assert.deepEqual(ix.resultsSinceVersion(Number(id)).map((r) => [r.id, r.outcome]), res, `results of #${id}`);
  }
  for (const [id, sc] of Object.entries(g.score as Record<string, [number, number]>)) {
    assert.deepEqual(ix.score(Number(id)), sc, `score of #${id}`);
  }
  assert.deepEqual(ix.score(2), [2, 1], "two days of ok (three results, one the same day), one day of fail");
  for (const [id, t] of Object.entries(g.triggerOf as Record<string, string[]>))
    assert.deepEqual(triggerOf(l, Number(id)), t, `trigger of #${id}`);
  for (const [id, v] of Object.entries(g.trusted as Record<string, boolean>)) assert.equal(l.trusted(Number(id)), v, `trusted #${id}`);
  for (const [id, v] of Object.entries(g.trustedPath as Record<string, boolean>)) assert.equal(l.trustedPath(Number(id)), v, `trusted path #${id}`);
});

// §3.4, B3: the same affixes, asked of the index instead of only of the rules' triggers.
test("the affixes the memory learned reach the facts, and lose nothing", () => {
  const { l: lf, i: ix2 } = memory();
  const kn2 = new Affixes(lf).get();
  assert.deepEqual(ix2.expandFacts(["migrations"], COLD), ["migrations"], "a memory that learned nothing asks exactly what was asked");
  assert.deepEqual(ix2.expandFacts([], kn2), [], "nothing asked, nothing added");
  const exp = ix2.expandFacts(["migrations"], kn2);
  assert.ok(exp.includes("migrations"), "the word asked stays in");
  assert.ok(exp.some((t) => ["migration", "migrated", "migrating"].includes(t)), "the forms this memory wrote come with it");
  assert.equal(ix2.byKind(["migrations"], "fact", 12).length, 0, "without them the other form finds nothing");
  assert.ok(ix2.byKind(exp, "fact", 50).length > 0, "with them it finds the fact that says `migrated`");
  // the expansion only adds words, so a search that found something cannot come back with less
  for (const q of [["tests"], ["migration"], ["closing"], ["falha"], ["ana"]]) {
    const before = ix2.byKind(q, "fact", 50).map((r) => r.id);
    const after = ix2.byKind(ix2.expandFacts(q, kn2), "fact", 50).map((r) => r.id);
    for (const id of before) assert.ok(after.includes(id), `${q[0]} lost #${id} when the affixes were turned on`);
  }
});
