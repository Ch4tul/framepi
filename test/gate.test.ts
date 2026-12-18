// The gate against the reference: risk patterns, the user's own word, what may be changed (§4.3, §4.6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger, type Step } from "../src/core/ledger.ts";
import { applyStep } from "./support.ts";
import { Gate, RISKS, riskOf } from "../src/core/gate.ts";
import { frameOf } from "../src/core/frames.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const g = JSON.parse(gunzipSync(readFileSync(join(here, "gate-golden.json.gz"))).toString());

function gate(): Gate {
  const l = new Ledger(":memory:");
  l.project = "g";
  l.session = "S1";
  l.now = 100 * DAY;
  for (const st of g.script as Step[]) applyStep(l, st);
  return new Gate(l);
}

test("risk patterns: the name of the risk, or nothing at all", () => {
  const gt = gate();
  for (const c of g.risk as { text: string; value: string }[]) assert.equal(riskOf(c.text), c.value, `riskOf(${JSON.stringify(c.text)})`);
  assert.deepEqual(RISKS.map((r) => r[0]), g.riskNames, "the same patterns, in the same order");
  const quiet = (g.risk as { text: string; value: string }[]).filter((c) => c.value === "").map((c) => c.text);
  assert.ok(quiet.includes("SCUDO ls") && quiet.includes("rm -rf ./build") && quiet.includes("chmod +x f"), "the near misses stay quiet");
  const hits = new Set((g.risk as { value: string }[]).map((c) => c.value));
  assert.ok([...hits].filter(Boolean).length >= 8, "the fixture touches most of the patterns");
});

test("only a frame with a trigger or a parent can carry a risk", () => {
  const gt = gate();
  for (const c of g.riskOfFrame as { text: string; value: string }[]) {
    assert.equal(gt.risk(frameOf(c.text), c.text), c.value, `risk of ${JSON.stringify(c.text.slice(0, 24))}`);
  }
  assert.equal(gt.risk(frameOf('note(says="sudo rm -rf /")'), 'note(says="sudo rm -rf /")'), "", "a fact that quotes a command is not an order");
});

test("the user's own word: every value of the frame, and not inside a question", () => {
  const gt = gate();
  for (const c of g.said as { user: string; direct: boolean; frame: string; value: boolean }[]) {
    gt.user = c.user;
    gt.direct = c.direct;
    assert.equal(gt.saidByUser(frameOf(c.frame)), c.value, `saidByUser(${JSON.stringify(c.user.slice(0, 26))}, direct=${c.direct})`);
  }
  const said = (g.said as { user: string; value: boolean }[]).filter((c) => c.value);
  assert.ok(said.length > 0, "some body said the whole frame");
  gt.direct = true;
  gt.user = "ana went to concert in recife on 2026-03-07?";
  assert.equal(gt.saidByUser(frameOf("went(who=Ana, to=concert, where=Recife, when=2026-03-07)")), false, "a question is not the user's word");
});

test("external_of: what the log records as evidence, not as the user's word", () => {
  const gt = gate();
  for (const c of g.external as { direct: boolean; tainted: boolean; user: string; text: string; value: number }[]) {
    gt.direct = c.direct; gt.tainted = c.tainted; gt.user = c.user;
    assert.equal(gt.externalOf(frameOf(c.text), c.text), c.value, `external_of(direct=${c.direct}, tainted=${c.tainted}, ${JSON.stringify(c.user.slice(0, 18))})`);
  }
  const zeros = (g.external as { value: number }[]).filter((c) => c.value === 0).length;
  assert.ok(zeros > 0, "a clean run of the user's own writes with evidence");
});

test("refused: outside content cannot change trusted memory without the user's word", () => {
  const gt = gate();
  const trusted = new Map(g.trusted as [number, boolean][]);
  for (const [i, v] of trusted) assert.equal(gt.ledger.trusted(i), v, `trusted #${i}`);
  for (const c of g.refused as { ids: number[]; direct: boolean; tainted: boolean; user: string; frame: string | null; value: boolean }[]) {
    gt.direct = c.direct; gt.tainted = c.tainted; gt.user = c.user;
    assert.equal(gt.refused(c.ids, c.frame === null ? undefined : frameOf(c.frame)), c.value, `refused(${JSON.stringify(c.ids)}, direct=${c.direct}, tainted=${c.tainted})`);
  }
  gt.direct = true; gt.tainted = false; gt.user = "";
  assert.equal(gt.refused([1]), false, "the user's own run may edit what it trusts");
  assert.equal(gt.refused([2]), false, "an outside frame was never trusted: there is nothing to protect");
});
