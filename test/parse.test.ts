// The grammar, the canonical form and the hash against the reference's exact verdicts (§3.1, §3.2).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { canon, cleanItem, contentOf, hashOf, parseItem, FrameError } from "../src/core/frames.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const golden = JSON.parse(gunzipSync(readFileSync(join(here, "language-golden.json.gz"))).toString());

test(`parse_item, canon, hash_of and content_of match ref104.py on ${golden.parse.length} cases`, () => {
  const bad: string[] = [];
  for (const c of golden.parse as any[]) {
    let got: Record<string, unknown>;
    try {
      const item = parseItem(c.in);
      got = { target: item.target, body: item.body, canon: canon(item.frame), hash: hashOf("g", item.frame), content: contentOf(item.frame) };
    } catch (e) {
      if (!(e instanceof FrameError)) throw e;
      got = { error: e.message };
    }
    const want = c.error !== undefined ? { error: c.error } : { target: c.target, body: c.body, canon: c.canon, hash: c.hash, content: c.content };
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      bad.push(`in=${JSON.stringify(c.in)}\n    py=${JSON.stringify(want).slice(0, 300)}\n    ts=${JSON.stringify(got).slice(0, 300)}`);
    }
  }
  assert.equal(bad.length, 0, `${bad.length}/${golden.parse.length} differ:\n${bad.slice(0, 6).join("\n")}`);
});

// The reason of a failure is the product: it is what teaches the model the fix (§2.2).
test("a failure says the reason, not that something went wrong", () => {
  const say = (s: string) => {
    try {
      parseItem(s);
      return "(no error)";
    } catch (e) {
      return (e as Error).message;
    }
  };
  assert.equal(say("#12 lives_in(who=Ana)"), 'a view line: to edit #n write "#n: frame"; to save a new frame, leave the id out');
  assert.equal(say("went(who=Ana"), "missing ')'");
  assert.equal(say("a(b(c(d(e(f(g(x=1)))))))"), "nesting deeper than 6");
  assert.match(say("x(a=" + "y".repeat(500) + ")"), /^frame over 500 characters/);
});

test("clean_item takes off what a view line carries, and nothing else", () => {
  assert.equal(cleanItem("  ```python\nlives_in(who=Ana)\n```  "), "lives_in(who=Ana)");
  assert.equal(cleanItem("lives_in(who=Ana) ×3 [global]"), "lives_in(who=Ana)");
  assert.equal(cleanItem("“lives_in(who=Ana)”"), "lives_in(who=Ana)");
  assert.equal(cleanItem("lives_in(who=Ana)."), "lives_in(who=Ana)");
  assert.equal(cleanItem("went(a=b) ×3"), "went(a=b)");
  // the marks only come off when they are the harness's own, at the end of the line
  assert.equal(cleanItem("went(note=×3)"), "went(note=×3)");
});

test("canon sorts named args and keeps values exact; content_of drops the top-level trigger", () => {
  const fr = parseItem('rule(when=2026-03, trigger=[slow, lag], who=Ana)').frame;
  assert.equal(canon(fr), "rule(trigger=[slow,lag],when=2026-03,who=Ana)");
  assert.equal(contentOf(fr), "rule(when=2026-03,who=Ana)");
  assert.equal(canon(parseItem("went(who=Åna)").frame), "went(who=Åna)", "values stay exact, NFC");
});

test("the same frame in another case or accent hashes the same; another scope does not", () => {
  const a = hashOf("g", parseItem("LÍVES_IN(Who=Ana)").frame);
  const b = hashOf("g", parseItem("lives_in(who=Ana)").frame);
  assert.equal(a, b);
  assert.notEqual(a, hashOf("p:0123456789abcdef", parseItem("lives_in(who=Ana)").frame));
});
