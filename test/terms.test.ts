// What a frame means, against the reference's exact answers (§3.2–§3.4, §5.2, §2.3, §2.4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseItem } from "../src/core/frames.ts";
import {
  citations, conditionWords, decodeConditions, diff, encodeConditions, exampleRoles,
  frameTokens, frameWords, hasTrigger, isDoubling, kindOf, leafTokens, leaves, outcomeOf,
  parentId, parseWhen, pathName, periodOf, references, roles, sentenceLike, triggerConditions,
  triggerWords, valueAt, valueFits, vtext, whenWords, withoutParent, withParent,
} from "../src/core/terms.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const golden = JSON.parse(gunzipSync(readFileSync(join(here, "language-golden.json.gz"))).toString());

test(`roles, words, kind, trigger and dates match ref104.py on ${golden.terms.length} frames`, () => {
  const bad: string[] = [];
  for (const c of golden.terms as any[]) {
    const fr = parseItem(c.in).frame;
    const conds = hasTrigger(fr) ? triggerConditions(fr) : [];
    const got: Record<string, unknown> = {
      roles: [...roles(fr).keys()],
      vtext: vtext(fr),
      words: frameWords(fr),
      wordsNoNames: frameWords(fr, false),
      tokens: frameTokens(fr),
      valueTokens: [...new Set(frameWords(fr, false))],
      references: references(fr),
      citations: citations(fr),
      leaves: leaves(fr),
      kind: kindOf(fr),
      outcome: outcomeOf(fr),
      parent: parentId(fr),
      hasTrigger: hasTrigger(fr),
      conds,
      encoded: encodeConditions(conds),
      trigWords: hasTrigger(fr) ? triggerWords(fr) : [],
      condWords: conditionWords(conds),
      whenWords: whenWords(fr),
      period: periodOf(fr),
      sentenceLike: sentenceLike(fr),
      withoutParent: withoutParent(c.in),
      withParent: withParent(c.in, 5),
    };
    for (const k of Object.keys(c)) {
      if (k === "in") continue;
      if (JSON.stringify(got[k]) !== JSON.stringify(c[k])) {
        bad.push(`${c.in}\n    ${k}  py=${JSON.stringify(c[k]).slice(0, 180)}\n         ts=${JSON.stringify(got[k]).slice(0, 180)}`);
      }
    }
    // the conditions survive their own encoding, which is how the ledger stores them (§5.2)
    assert.deepEqual(decodeConditions(encodeConditions(conds)), conds, `conditions do not round-trip for ${c.in}`);
  }
  assert.equal(bad.length, 0, `${bad.length} fields differ:\n${bad.slice(0, 8).join("\n")}`);
});

test("parse_when reads every date form the protocol allows", () => {
  const bad = (golden.when as any[]).map((want, i) => [golden.whenInputs[i], want, parseWhen(golden.whenInputs[i])])
    .filter(([, want, got]) => JSON.stringify(want) !== JSON.stringify(got));
  assert.equal(bad.length, 0, JSON.stringify(bad));
  assert.deepEqual(parseWhen("2026-03"), ["2026-03-01", "2026-03-31"], "a month is the whole month");
  assert.equal(parseWhen("Tuesdays"), null, "a repeating time is kept as words, not a date");
});

test("a hole is met by ?, by a range, or by the same value in any case or accent", () => {
  const bad = (golden.fits as any[]).filter((f) => valueFits(f.have, f.want) !== f.ok);
  assert.equal(bad.length, 0, JSON.stringify(bad));
});

test("example_roles splits on commas that are not inside quotes or brackets", () => {
  const bad = (golden.examples as any[]).filter((e) => JSON.stringify(exampleRoles(e.in)) !== JSON.stringify(e.roles));
  assert.equal(bad.length, 0, JSON.stringify(bad));
});

test("a note is repeated on a doubling: 3, 6, 12, 24 — and not at 5 or 9", () => {
  const bad = (golden.doublings as any[]).filter((d) => isDoubling(d.n) !== d.ok);
  assert.equal(bad.length, 0, JSON.stringify(bad));
});

test("diff finds the path that changed between two versions of a frame (§2.2)", () => {
  const a = parseItem("lives_in(who=Ana, where=Porto)").frame;
  const b = parseItem("lives_in(who=Ana, where=Lisboa)").frame;
  assert.deepEqual(diff(a, b), ["where"]);
  assert.deepEqual(diff(a, a), []);
  const named = parseItem("x(a=1, rel=rel2(y=2, z=3))").frame;
  assert.deepEqual(Object.keys(leaves(named)).sort(), ["a", "rel", "rel.y", "rel.z"]);
  // a nested frame with no role is positional: its path is #n, not its relation name
  const positional = parseItem("x(a=1, rel(y=2, z=3))").frame;
  assert.deepEqual(Object.keys(leaves(positional)).sort(), ["#1", "#1.y", "#1.z", "a"]);
  assert.equal(valueAt(positional, "#1")![1], "rel");
  assert.equal(pathName("rel.#2"), "rel.value 2");
  assert.deepEqual(leafTokens(named, "rel"), ["rel2"]);
});
