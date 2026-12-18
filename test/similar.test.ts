// What a new frame would duplicate — against the reference, over a whole memory (§6.1, §6.3, §6.4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger } from "../src/core/ledger.ts";
import { applyStep } from "./support.ts";
import { Index } from "../src/core/index.ts";
import { frameOf } from "../src/core/frames.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const g = JSON.parse(gunzipSync(readFileSync(join(here, "similar-golden.json.gz"))).toString());

function memory(): { l: Ledger; i: Index } {
  const l = new Ledger(":memory:");
  l.project = "g";
  l.session = "S1";
  for (const ins of g.inserts as { scope: string; text: string; target: number; day: number }[]) {
    l.now = ins.day * DAY;
    applyStep(l, { op: 0, target: ins.target, scope: ins.scope, external: 0, text: ins.text });
  }
  l.p0 = Number(l.q1("SELECT max(pos) FROM log") ?? 0);
  return { l, i: new Index(l) };
}

const { l, i: ix } = memory();

test("the replay builds the same memory the reference built", () => {
  assert.equal(l.p0, g.p0, "the position the call started at (§6.1)");
  assert.equal(Number(l.q1("SELECT count(*) FROM current")), (g.inserts as unknown[]).length - 3, "three of the inserts are new versions, not new frames");
  assert.deepEqual([...l.editedPaths("went")], (g.editedPaths as Record<string, number[]>).went, "the path the AI already edited in `went`");
  assert.deepEqual([...l.editedPaths("note")], (g.editedPaths as Record<string, number[]>).note, "and in `note`");
});

test("a frame that is already there comes back with what differs about it", () => {
  const seen = new Map<string, number>();
  for (const [t, want] of g.similar as [string, [number, string | null, number[]] | null][]) {
    const got = ix.similar(frameOf(t));
    assert.deepEqual(got, want, `similar(${JSON.stringify(t.slice(0, 40))})`);
    if (want) seen.set(want[1] ?? "the trigger", (seen.get(want[1] ?? "the trigger") ?? 0) + 1);
  }
  for (const kind of ["the scope", "the spelling", "the relation"]) {
    assert.ok((seen.get(kind) ?? 0) > 0, `the sweep has to reach ${kind}`);
  }
  assert.ok((seen.get("the trigger") ?? 0) > 0, "and the same rule said with other words");
  assert.ok(seen.size >= 4, `the sweep covers the branches of the reference, not one path: ${[...seen.keys()]}`);
});

test("a frame this call wrote is not evidence that the thing already exists", () => {
  const saved = l.p0;
  l.p0 = 0; // nothing was there before this call
  for (const [t, want] of g.similarCold as [string, [number, string | null, number[]] | null][]) {
    assert.deepEqual(ix.similar(frameOf(t)), want, `similar with p0=0: ${JSON.stringify(t.slice(0, 34))}`);
  }
  l.p0 = saved;
  const coldHits = (g.similarCold as [string, unknown][]).filter(([, v]) => v !== null).length;
  const warmHits = (g.similar as [string, unknown][]).filter(([, v]) => v !== null).length;
  assert.ok(coldHits < warmHits, "with nothing before the call, most of the duplication disappears");
});

test("a family of experiences is shown once, with the rule that covers it (§6.3)", () => {
  const withFamily = (g.pattern as [string, [number[], number] | null][])
    .filter(([, v]) => v !== null) as [string, [number[], number]][];
  for (const [t, want] of g.pattern as [string, [number[], number] | null][]) {
    assert.deepEqual(ix.pattern(frameOf(t)), want, `pattern(${JSON.stringify(t.slice(0, 34))})`);
  }
  assert.ok(withFamily.length > 0, "the sweep found families");
  assert.ok(withFamily.every(([, [family]]) => family.length >= 2), "a family is a doubling, not a pair of one");
});

test("when a rule's failures double, there is something to look at (§6.4)", () => {
  const score = ix.score(1);
  assert.deepEqual(score, g.score, "ok and fail since the content version");
  for (const [before, want] of g.review as [[number, number], (number | number[])[]][]) {
    const got = ix.review(1, before as [number, number]);
    assert.deepEqual(got === null ? [] : got, want, `review(#1, before=[${before}])`);
  }
  const hits = g.review.filter(([, w]: [unknown, unknown[]]) => w.length > 0).length;
  assert.ok(hits > 0 && hits < g.review.length, "the doubling is what opens it, not the mere existence of a failure");
});
