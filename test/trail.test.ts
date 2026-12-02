// The trail layer against the reference: what the session read, the focus, the checks (§7.2-7.6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY } from "../src/core/ledger.ts";
import { builtMemory, golden } from "./support.ts";
import {
  CHECK, checkText, contextsLine, derive, errorFocus, inCtx, learningChecks, missedByRequest, requestFocus,
  type TrailEntry,
} from "../src/core/trail.ts";

const g = golden("trail-golden.json.gz");
const T = g.trail as TrailEntry[];

test("the trail says what the session read, what is in front of it, and whether outside content touched it", () => {
  for (const key of ["derive:None", "derive:p:other", "derive:p:viewer"]) {
    const ctx = key === "derive:None" ? null : key.slice(7);
    const [seen, inContext, tainted] = derive(T, ctx);
    assert.deepEqual([...seen].sort(), g[key][0], `seen for ${key}`);
    assert.deepEqual([...inContext].sort(), g[key][1], `in context for ${key}`);
    assert.equal(tainted, g[key][2], `tainted for ${key}`);
  }
  assert.equal(derive(T)[2], true, "a curl among the last messages taints the run");
  assert.equal(new Set(g["derive:p:viewer"][0]).size, g["derive:p:viewer"][0].length, "hashes, not ids: no duplicates");
  assert.ok(g["derive:p:viewer"][0].length < g["derive:None"][0].length, "a context that is not this one's does not count here");
  assert.equal(inCtx(T, "p:other").length, T.filter((e) => !e.ctx || e.ctx === "p:other").length, "an entry without ctx belongs to every context");
});

test("the focus of a request is its own words, then the newest messages, tool results by their start and end", () => {
  for (const user of ["the deploy failed on the staging box", "what did the api say", ""]) {
    for (const ctx of [null, "p:other"]) {
      const key = `focus:${ctx === null ? "None" : ctx}:${user.slice(0, 14)}`;
      assert.equal(requestFocus(user, T, ctx), g[key] as string, `focus ${key}`);
    }
  }
  assert.equal(requestFocus("deploy", []).length > 0, true, "the request's own words are always there");
  assert.equal(errorFocus(T.filter((e) => e.error)), g.errorFocus as string, "the start and end of each result with an error");
  assert.equal(errorFocus([]), "", "no error, no focus");
  assert.equal(errorFocus(T.filter((e) => e.error)).includes("build"), true, "the failed tool's own words");
});

test("the end-of-run checks ask what the run owes a lesson, once each, and only at the right moment", () => {
  const w = builtMemory();
  w.l.project = "g";
  w.l.session = "S1";
  w.l.now = 112 * DAY;
  w.gate.user = "bring the containers back online";
  assert.deepEqual(missedByRequest(w.mem, "docker compose up -d"), g.missed as number[], "the rules the run's actions match but its request missed");
  w.gate.user = "";
  assert.deepEqual(missedByRequest(w.mem, "docker compose up -d"), g.missedNoRun as number[], "no request, nothing missed");
  w.gate.user = "bring the containers back online";
  assert.deepEqual(missedByRequest(w.mem, ""), [], "an empty run says nothing");
  let kinds = 0;
  for (const key of Object.keys(g).filter((k) => k.startsWith("checks:"))) {
    const opts = JSON.parse(key.slice(7)) as Record<string, unknown>;
    const got = learningChecks(w.mem, (opts.rules as number[]) ?? [], {
      done: (opts.done as string) ?? "",
      failedThenOk: (opts.failed_then_ok as boolean) ?? false,
      learned: (opts.learned as boolean) ?? false,
      calls: (opts.calls as number) ?? 0,
      saved: (opts.saved as boolean) ?? false,
      usagePct: (opts.usage_pct as number) ?? 0,
      requestsSince: (opts.requests_since as number) ?? 99,
      inCycle: (opts.in_cycle as boolean) ?? false,
      asked: (opts.asked as string[]) ?? [],
      end: (opts.end as boolean) ?? false,
    });
    assert.deepEqual(got, g[key], `learning_checks ${key}`);
    for (const [k] of got) if (k.startsWith("use:")) kinds++;
  }
  assert.ok(kinds >= 1, "a rule in use is always asked about");
  const askedKey = Object.keys(g).find((k) => k.startsWith("checks:") && k.includes('"asked"')) as string;
  assert.equal((g[askedKey] as unknown[]).length, 1, "what was already asked does not come back");
  assert.ok(CHECK.use([1]).startsWith("check: #1"), "the checks are lines the AI can act on");
});

test("the check lines ride with the rules their own words call (§6.5), and the protocol names the other contexts", () => {
  const w = builtMemory();
  w.l.project = "g";
  w.l.session = "S1";
  w.l.now = 112 * DAY;
  w.gate.user = "";
  w.l.setContext("p:reader", "leitor", [], ["p:reader"], ["p:test"]);
  w.l.setContext("p:many", "muitos", ["g", "p:test", "p:viewer"], ["p:many"]);
  const lines = ["check: #30 came up in this work. Followed it?", "check: the context is nearly full: save now what must outlast it."];
  assert.deepEqual(checkText(w.mem, lines), g.checkText, "the plain checks");
  assert.deepEqual(checkText(w.mem, []), g.checkTextEmpty, "nothing to ask, nothing said");
  const [ruleText, ruleHashes] = checkText(w.mem, ["check: #34 came up in this work. Followed it?", "the containers are up: compose up again"]);
  assert.deepEqual([ruleText, ruleHashes], g.checkTextRule, "a check whose words call a rule bring the rule along");
  assert.ok(ruleText.includes("<framepi"), "the block comes with it");
  assert.ok(ruleHashes.length >= 1, "and its hashes are what the session has now read");
  for (const proj of ["g", "p:test", "p:viewer", "p:reader", "p:many"]) {
    w.l.project = proj;
    assert.equal(contextsLine(w.mem), g[`contexts:${proj}`] as string, `contexts line for ${proj}`);
  }
  const one = contextsLine(w.mem);
  assert.ok(one === "" || one.includes("unmarked = yours"), "it either says nothing or names the others");
});
