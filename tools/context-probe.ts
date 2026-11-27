/**
 * context-probe.ts — what framepi costs the model's context (`npm run context`).
 *
 * The extension spends two budgets and the spec (§8) gives numbers for only one of them:
 * how many frames and rules a block may carry. What is never written down is the other
 * half — the protocol that rides in every request, the two tools the model is offered,
 * and the block a request brings back. A constant cost is easy to forget and hard to
 * notice growing.
 *
 * The count uses pi's OWN estimator (`estimateTokens`), because that is the number pi
 * compares against the compaction threshold: it is chars ÷ 4, so it is an estimate — the
 * point is that it is the same estimate the harness acts on.
 *
 *   node --experimental-strip-types tools/context-probe.ts
 */
import { estimateTokens } from "@earendil-works/pi-coding-agent";
import { C } from "../src/core/config.ts";
import { contextsLine, requestFocus } from "../src/core/trail.ts";
import { builtMemory } from "../test/support.ts";
import { PROTOCOL, RECALL_DESCRIPTION, REMEMBER_DESCRIPTION, HELD_HEAD } from "../src/pi/protocol.ts";

const tokens = (text: string, role: "system" | "user" | "assistant"): number => {
  const msg: any = role === "system"
    ? { role: "system", content: text, sections: null, toolsAdded: null }
    : role === "user"
      ? { role: "user", content: [{ type: "text", text }] }
      : { role: "assistant", content: [{ type: "text", text }] };
  return estimateTokens(msg);
};

const row = (what: string, chars: number, tk: number, note = ""): string =>
  `${what.padEnd(38)} ${String(chars).padStart(6)} chars  ${String(tk).padStart(5)} tok  ${note}`;

const out: string[] = [];
const push = (line: string): void => { out.push(line); };

push("framepi — what it costs the context (pi's own estimate: chars ÷ 4)\n");

// 1. the protocol: a constant the model reads on every request (§6.2). It grows with the
//    contexts line, which names the other minds and who sees what.
push("── the constant, in every request");
push(row("protocol (## Memory (framepi))", PROTOCOL.length, tokens(PROTOCOL, "system"), "once per session, sent every request"));
const w = builtMemory();
const line = contextsLine(w.mem);
push(row("the contexts line", line.length, tokens(line, "system"), line === "" ? "(one context: nothing to say)" : `(${line.split("\n").length} lines)`));

// 2. the tools: names, descriptions and schemas, declared on every request.
push("\n── the two tools, declared on every request");
const declared = [
  { name: "framepi_remember", description: REMEMBER_DESCRIPTION, parameters: { type: "object", properties: { frames: { type: "array", items: { type: "string" } }, retire: { type: "array", items: { type: "string" } }, in: { type: "array", items: { type: "string" } } }, additionalProperties: false } },
  { name: "framepi_recall", description: RECALL_DESCRIPTION, parameters: { type: "object", properties: { q: { type: "string" }, when: { type: "string" }, as_of: { type: "string" }, as: { type: "string" } }, additionalProperties: false } },
];
let toolTokens = 0;
for (const t of declared) {
  const tk = tokens(JSON.stringify(t), "system");
  toolTokens += tk;
  push(row(t.name, JSON.stringify(t).length, tk, "name + description + schema"));
}
push(row("both tools", declared.reduce((a, t) => a + JSON.stringify(t).length, 0), toolTokens, "the price of offering them at all"));

// 3. the block a request brings back. Measured on the memory the fixtures build, over
//    requests that hit and requests that do not — the budget is C.facts + C.rules.
push(`\n── the request block (budget: ${C.facts} facts + ${C.rules} rules, ${C.viewChars} chars of view)`);
const REQUESTS = [
  "the deploy target is broken again",
  "bring the services up",
  "the query is slow",
  "restart the index",
  "what is ana's address",
  "ship it",
  "the export came back in UTC",
  "nothing relevant at all about kettles",
];
let shown = 0, total = 0, max = 0, blockChars = 0, maxChars = 0;
for (const q of REQUESTS) {
  w.l.printed = []; w.l.came = []; w.l.shown = []; w.l.today = "2026-08-10";
  w.gate.user = q; w.gate.direct = true; w.gate.tainted = false;
  const [block] = w.rec.evoke(requestFocus(q, [], null), [], C.facts, C.rules, q, false);
  const tk = tokens(block, "user");
  if (block !== "") { shown++; total += tk; blockChars += block.length; max = Math.max(max, tk); maxChars = Math.max(maxChars, block.length); }
  push(row(JSON.stringify(q).slice(0, 36), block.length, tk, block === "" ? "no block" : `${block.split("\n").length - 2} frames`));
}
push(row("average when it says something", Math.round(blockChars / Math.max(shown, 1)), shown ? Math.round(total / shown) : 0, `${shown} of ${REQUESTS.length} requests brought a block back`));
push(row("the worst of them", maxChars, max, "this is the number to watch"));

// 4. the held checkpoint: §7.6's checks that did not get asked come with the next request.
push("\n── what a run can hold for the next one");
const held = `${HELD_HEAD}\ncheck: #1 came up in this work. Followed it? record result(parent=#ID of the branch followed, outcome=ok|fail, signal="...")`;
push(row("one check held", held.length, tokens(held, "user"), "carried once, then dropped"));

// 5. the whole bill, in the units pi acts on.
push("\n── the bill");
const everyRequest = tokens(PROTOCOL, "system") + toolTokens;
push(row("fixed cost per request", PROTOCOL.length + declared.reduce((a, t) => a + JSON.stringify(t).length, 0), everyRequest, "protocol + both tools, before any memory"));
push(row("plus a block that says something", maxChars, max, "at its worst"));
push(row("a 13-turn session", 0, 13 * everyRequest + 6 * max, "13 requests, 6 of them with a block — the shape §9.2 measures"));
push(`\nThis is what is SENT every request, not what is re-evaluated every request: a stable`);
push(`prefix is cached by the provider, and §9.2 measured 10,729 → 62 re-evaluated tokens in a`);
push(`13-turn session when the chat template renders past turns as the current one. The fixed`);
push(`cost therefore costs what the model's cache costs — which is why the protocol is one`);
push(`constant section (Q4) rather than a message per turn, and why it must not change mid-run.`);

console.log(out.join("\n"));
