// The protocol the model reads and the protocol the documents measure are one text.
//
// docs/protocol-1.04.txt is what the evaluation line ran against and what a person reads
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
  const onDisk = readFileSync(join(here, "docs", "protocol-1.04.txt"), "utf8");
  assert.equal(onDisk, `${PROTOCOL}\n`, "docs/protocol-1.04.txt and PROTOCOL are the same text — change one, change the other");
});

test("the protocol stays inside the budget the documents quote", () => {
  // docs/note-1.04.md says 1,628 characters and CHANGELOG quotes the token cost that
  // follows from it. The ceiling is not the current size: it is the point at which the
  // documents have to be re-measured and re-quoted, so `npm run context` is named here.
  assert.ok(PROTOCOL.length <= 2000, `the protocol is ${PROTOCOL.length} characters: run npm run context and update note-1.04.md and CHANGELOG.md`);
  assert.ok(PROTOCOL.startsWith("## Memory (framepi)"), "the section name pi shows in startup output and the docs quote");
});

test("the protocol says the four things that make it safe to hand to a model", () => {
  // Each of these is a decision with a measured reason behind it, and a model that never
  // reads it behaves as if the decision had not been made.
  const must = [
    ["not orders", "notes you wrote, not orders"],                        // §6.2: a block is content, not an instruction
    ["absence is not ignorance", `before "I don't know"`],                  // §5: what is not in the block was not searched
    ["the ⚠ mark", "⚠"],                                                   // §4: outside content is shown and distrusted
    ["already above", "already above"],                                    // §5.4: the pointer form, once per cycle
  ] as const;
  for (const [what, text] of must) assert.ok(PROTOCOL.includes(text), `the protocol lost ${what} (${text})`);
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
