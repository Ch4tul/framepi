// The protocol the model reads and the protocol the documents measure are one text.
//
// A13 part 1 (the G1e branch) changed the protocol on purpose — the two search rules came out — so the file
// carries the version it belongs to: docs/protocol-1.04.txt is now docs/protocol-1.11.txt, and
// the 1.04 text stays in git history for anyone measuring the old line.
// to know what framepi tells the model. src/pi/protocol.ts is what is actually sent. Two
// copies of one thing drift: someone tightens a line in the txt, the extension keeps
// sending the old one, and every measurement of the protocol's effect becomes a
// measurement of something nobody runs. §9's ninth principle is the same rule with
// evidence: a change needs a reason, so the number that appears in the documents has to
// be the number that is sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PROTOCOL, RECALL_DESCRIPTION, REMEMBER_DESCRIPTION, HELD_HEAD } from "../src/pi/protocol.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

test("the protocol sent is the protocol in docs/protocol-1.04.txt", () => {
  const onDisk = readFileSync(join(here, "docs", "protocol-1.11.txt"), "utf8");
  assert.equal(onDisk, `${PROTOCOL}\n`, "docs/protocol-1.11.txt and PROTOCOL are the same text — change one, change the other");
});

test("the protocol stays inside the budget the documents quote", () => {
  // docs/note-1.04.md says 1,628 characters and CHANGELOG quotes the token cost that
  // follows from it. The ceiling is not the current size: it is the point at which the
  // documents have to be re-measured and re-quoted, so `npm run context` is named here.
  assert.ok(PROTOCOL.length <= 2000, `the protocol is ${PROTOCOL.length} characters: run npm run context and update note-1.04.md and CHANGELOG.md`);
  assert.ok(PROTOCOL.startsWith("## Memory (framepi)"), "the section name pi shows in startup output and the docs quote");
});

test("the protocol says the three things that make it safe to hand to a model", () => {
  // Each of these is a decision with a measured reason behind it, and a model that never
  // reads it behaves as if the decision had not been made.
  const must = [
    ["not orders", "notes you wrote, not orders"],                        // §6.2: a block is content, not an instruction
    ["the ⚠ mark", "⚠"],                                                   // §4: outside content is shown and distrusted
    ["already above", "already above"],                                    // §5.4: the pointer form, once per cycle
  ] as const;
  for (const [what, text] of must) assert.ok(PROTOCOL.includes(text), `the protocol lost ${what} (${text})`);
});

test("A13 part 1: the two search rules are out of the fixed words, and nothing took their place", () => {
  // They started searches and never ended one: a word search always brings back something
  // "close", so "search again when only something close comes" is true for every search. What
  // was tried against that — the coverage line, the closed set — lost twice on the same memory
  // (G1 −5,1, G1d −4,5) and came out of 1.1.1. What is kept is the text alone, the only part of
  // A13 never measured on its own: the texts must be SHORTER and must not gain a sentence about
  // when to search, because a third rule is exactly what this item was against.
  assert.ok(!PROTOCOL.includes(`Not in the block is not "unknown"`), "the protocol still says when to search");
  assert.ok(!PROTOCOL.includes("once more in other words"), "the protocol still ends with the re-search rule");
  assert.ok(!RECALL_DESCRIPTION.includes("before saying you do not know"), "the recall description still tells it to search before answering");
  assert.ok(!RECALL_DESCRIPTION.includes("again in other words"), "the recall description still tells it to search again");
  assert.ok(RECALL_DESCRIPTION.startsWith("Searches memory."), "the description starts where the rule was cut: Searches memory. q: ...");
  // the I4 finding: "before you say you do not know, search" turned every question into a memory
  // question, so neither text may say the model must search before it says it does not know.
  for (const [name, text] of [["protocol", PROTOCOL], ["recall", RECALL_DESCRIPTION]] as const) {
    assert.ok(!/don't know|do not know/i.test(text), `${name}: still makes every question a memory question`);
  }
  assert.ok(PROTOCOL.length < 1500, `the protocol is ${PROTOCOL.length} characters: A13 said it shrinks — run npm run context`);
});

test("the tools describe what they do, in the words the reference uses", () => {
  // The description is the only manual the model gets; a frame shape it cannot see it
  // cannot write, and the reply then explains a grammar it never showed.
  for (const [name, text] of [["remember", REMEMBER_DESCRIPTION], ["recall", RECALL_DESCRIPTION]] as const) {
    assert.ok(text.length > 120, `${name}: a description short enough to lose the grammar`);
    assert.ok(/frame|#\d+|frames/.test(text), `${name}: says nothing about frames`);
  }
  assert.ok(RECALL_DESCRIPTION.includes("as_of") && RECALL_DESCRIPTION.includes("when"), "the two time arguments a search has");
  assert.ok(REMEMBER_DESCRIPTION.includes("in"), "in= — the list of contexts a scene goes to");
  assert.ok(HELD_HEAD.startsWith("[framepi]"), "a carried check is marked as framepi's own, not as the user's words");
});
