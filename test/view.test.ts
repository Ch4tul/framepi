// The view against the reference: what is shown, where it hangs, what the marks say (§5.6, §5.7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger, type Step } from "../src/core/ledger.ts";
import { applyStep } from "./support.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const g = JSON.parse(gunzipSync(readFileSync(join(here, "view-golden.json.gz"))).toString());

function memory(): View {
  const l = new Ledger(":memory:");
  l.project = "p:aaaa";
  l.session = "S1";
  for (const st of g.script as (Step & { day: number })[]) {
    l.now = st.day * DAY;
    applyStep(l, st);
  }
  l.now = 104 * DAY;
  return new View(l, new Index(l));
}

test("the marks say what can be trusted, what is stale, what is gone and what it scored", () => {
  const v = memory();
  for (const [id, m] of Object.entries(g.marks as Record<string, string>)) assert.equal(v.marks(Number(id)), m, `marks of #${id}`);
  assert.equal(v.marks(1), " [global] ×3", "met on three days: ×3");
  assert.equal(v.marks(13), " [global] ⚠", "an outside word is not evidence");
  assert.match(v.marks(6), /\[seen \d{4}-\d{2}\]/, "not seen for staleDays");
  assert.equal(v.marks(11), " [global] [retired: #9]", "it cites a frame that is gone");
  assert.equal(v.marks(2), " [global] [ok 1 · fail 0]", "what the rule scored since its version");
});

test("the bracket of a scope is its label, and a reader inside it does not need one", () => {
  const v = memory();
  const l = v.ledger;
  assert.equal(v.marks(12), " [p:test]", "no context row: the name itself");
  l.viewer = "p:test";
  assert.equal(v.marks(12), "", "reading as that context: no bracket");
  assert.equal(v.marks(1), g.marksAsTest["1"], "a global frame keeps its bracket");
  l.viewer = null;
  l.setContext("p:test", "teste");
  assert.equal(v.marks(12), g.marksAfterContext["12"], "and with a label, the label");
  assert.equal(l.label("p:test"), g.labelTest);
});

test("below: pre-order, levels, and the character budget that stops the walk (§5.6)", () => {
  const v = memory();
  for (const b of g.below as { i: number; chars: number; levels: number; auto: boolean; ids: number[] }[]) {
    assert.deepEqual(v.below(b.i, b.chars, b.levels, b.auto), b.ids, `below(#${b.i}, ${b.chars}, ${b.levels}, auto=${b.auto})`);
  }
  const wide = (g.below as { i: number; chars: number; auto: boolean; ids: number[] }[]).find((b) => b.i === 2 && !b.auto && b.chars > 1000)!;
  const auto = (g.below as { i: number; chars: number; auto: boolean; ids: number[] }[]).find((b) => b.i === 2 && b.auto)!;
  assert.ok(wide.ids.length > auto.ids.length, "the automatic view stops at the rule and skips the untrusted note");
  assert.ok(!auto.ids.includes(15) && !auto.ids.includes(16), "neither #15 (a rule) nor #16 (external) comes back unasked");
  const cut = (g.below as { chars: number; ids: number[] }[]).find((b) => b.chars === 60)!;
  assert.deepEqual(cut.ids, [], "a budget too small for the first line shows nothing below");
});

test("one renderer: a frame inside its tree, a result as ↳, the count of what is not shown", () => {
  const v = memory();
  for (const r of g.render as { sel: number[]; res: number[]; order: number[]; lines: string[]; printed: number[] }[]) {
    assert.deepEqual(v.render(r.sel, r.res, r.order), r.lines, `render(${JSON.stringify(r.sel)}, ${JSON.stringify(r.res)}, ${JSON.stringify(r.order)})`);
    assert.deepEqual(v.ledger.printed, r.printed, "printed is what the model was shown (§5.7)");
  }
  const withResult = (g.render as { res: number[]; lines: string[] }[]).find((r) => r.res.length > 0)!;
  assert.ok(withResult.lines.some((l) => l.includes("↳ #4")), "a result hangs under the frame it was tried on");
});

test("sanitize: no control characters, no angle brackets, one line (§5.7)", () => {
  for (const [t, out] of g.sanitize as [string, string][]) assert.equal(View.sanitize(t), out, `sanitize U+${(t.codePointAt(0) as number).toString(16)}`);
  assert.equal(View.sanitize("<script>alert(1)</script>"), "‹script›alert(1)‹/script›", "nothing in a frame starts a tag");
  assert.ok(!/[\u0000-\u001f\u007f]/.test(View.sanitize("a\u0001b\u007fc\u200bd")), "control and format characters are gone");
  assert.equal(View.sanitize("a\u0001b"), "ab", "and they leave nothing behind, not even a space");
});
