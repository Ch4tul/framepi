// LANGUAGE against the reference's exact outputs (§3.3).
// The fixtures are frozen data from ref104.py, the Python in the `reference-1.04` tag; do not
// edit them by hand and do not regenerate them from this code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { endsOf, norm, pieces, tokens, wordsOf } from "../src/core/language.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const read = (f: string) => JSON.parse(gunzipSync(readFileSync(join(here, f))).toString());

const golden = read("language-golden.json.gz");
const frames = read("frames-golden.json.gz");

test(`norm, pieces and words_of match ref104.py on ${golden.cases.length} fuzz cases`, () => {
  const bad: string[] = [];
  for (const c of golden.cases) {
    const gotNorm = norm(c.in);
    const gotPieces = JSON.stringify(pieces(c.in));
    const gotWords = JSON.stringify(wordsOf(c.in));
    if (
      gotNorm !== c.norm ||
      gotPieces !== JSON.stringify(c.pieces) ||
      gotWords !== JSON.stringify(c.words)
    ) {
      bad.push(
        `in=${JSON.stringify(c.in)}\n    norm  py=${JSON.stringify(c.norm)} ts=${JSON.stringify(gotNorm)}\n` +
          `    pieces py=${JSON.stringify(c.pieces)} ts=${gotPieces}\n` +
          `    words  py=${JSON.stringify(c.words)} ts=${gotWords}`
      );
    }
  }
  assert.equal(bad.length, 0, `${bad.length}/${golden.cases.length} differ:\n${bad.slice(0, 5).join("\n")}`);
});

test("the tokenizer of 3000 realistic frames matches the reference's digest", () => {
  const joined = frames.inputs.map((s: string) => tokens(s).join("\n")).join("\n");
  const sha = createHash("sha256").update(joined).digest("hex");
  assert.equal(frames.tokens, frames.inputs.reduce((n: number, s: string) => n + tokens(s).length, 0));
  assert.equal(sha, golden.frames_sha256, "token stream differs from ref104.py");
});

test("ends_of keeps the first and the last 600 characters (endChars, §8)", () => {
  for (let i = 0; i < frames.ends_of.length; i++) {
    assert.equal(endsOf(frames.inputs[i]), frames.ends_of[i]);
  }
  const long = "a".repeat(700) + " " + "b".repeat(700);
  assert.equal(endsOf(long), "a".repeat(600) + " " + "b".repeat(600));
  assert.equal(endsOf(long).length, 1201);
  assert.equal(endsOf("x".repeat(1200)), "x".repeat(1200));
});

// What the runtime gives us instead of Unicode tables of our own has one cost, recorded here
// so it is a known limit and not a surprise: V8 and CPython can ship different Unicode
// versions, and a codepoint unassigned in one may be a letter — with a compatibility
// decomposition — in the other. The reference's corpus builder kept those out; this
// test pins what our side does with one of them.
test("Unicode version drift: one known disagreement with CPython's unicodedata", () => {
  const drift = "\u{a7f1}"; // Cn (unassigned) in CPython 15.0; V8 decomposes it under NFKD
  // the case fold ran before the decomposition, so what V8 yields is an uppercase S
  assert.equal(norm(`A${drift}b`), "aSb");
  assert.equal(golden.unicode, "15.0.0", "the fixture was built against a different Unicode; regenerate it");
});

test("a 2-letter word is a name outside a frame's free text, and `ok` is never a token", () => {
  assert.deepEqual(wordsOf("ok"), []);
  assert.deepEqual(wordsOf("Ana di Porto"), ["ana", "di", "porto"]);
  assert.deepEqual(wordsOf("Ana di Porto", false), ["ana", "porto"]);
});
