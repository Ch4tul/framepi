/**
 * probe-compaction.ts — Q6 and Q13, exercised with framepi's OWN entries.
 *
 * docs/PI-API-CHECK.md says both are only "partial" / "confirmed from docs":
 * nobody has watched what compaction does to a framepi recall message and to
 * the trail framepi derives from getBranch(). §7.6 (learning checks) and the
 * per-compaction cycle counter both rest on that, so it is worth measuring.
 *
 *   node --experimental-strip-types tools/probe-compaction.ts
 *
 * Uses a mock LLM: turn 1 answers with a framepi_remember call, turn 2 with
 * plain text (so the recall injection is the only thing framepi adds), turn 3
 * runs after a forced compaction.
 */
import http from "node:http";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createAgentSession, DefaultResourceLoader, SessionManager, getAgentDir } from "@earendil-works/pi-coding-agent";

const PORT = 4081;

const evt = (o: { type: string } & Record<string, unknown>): string => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;

/** A script is a list of content blocks; the SSE is built exactly as the Anthropic API streams it. */
type Block = { kind: "text"; text: string } | { kind: "tool"; id: string; name: string; json: string };
function sse(script: Block[], body: unknown): string {
  let out = evt({ type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "mock", usage: { input_tokens: 4000, output_tokens: 4 }, content: [] } });
  script.forEach((b, i) => {
    if (b.kind === "text") {
      out += evt({ type: "content_block_start", index: i, content_block: { type: "text", text: "" } });
      out += evt({ type: "content_block_delta", index: i, delta: { type: "text_delta", text: b.text } });
    } else {
      out += evt({ type: "content_block_start", index: i, content_block: { type: "tool_use", id: b.id, name: b.name, input: {} } });
      out += evt({ type: "content_block_delta", index: i, delta: { type: "input_json_delta", partial_json: b.json } });
    }
    out += evt({ type: "content_block_stop", index: i });
  });
  const stop = script.some((b) => b.kind === "tool") ? "tool_use" : "end_turn";
  out += evt({ type: "message_delta", delta: { stop_reason: stop }, usage: { output_tokens: 4 } });
  out += evt({ type: "message_stop" });
  return out + `data: ${JSON.stringify(body)}\n\n`;
}

let turn = 0;
function startMock(): Promise<void> {
  return new Promise((res) => {
    const s = http.createServer((req, r) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        if (!String(req.url).includes("/v1/messages")) { r.writeHead(404).end(); return; }
        const body = JSON.parse(raw || "{}");
        const sys = typeof body.system === "string" ? body.system : JSON.stringify(body.system ?? "");
        const isSummary = /summar/i.test(sys) || /summar/i.test(JSON.stringify(body.messages ?? []).slice(0, 1500));
        let script: Block[];
        if (isSummary) script = [{ kind: "text", text: "SUMMARY-OF-PROBE: ana was asked to carry the probe." }];
        else if (turn === 0) { turn++; script = [
          { kind: "text", text: "saving" },
          { kind: "tool", id: "call_1", name: "framepi_remember", json: JSON.stringify({ frames: ["task(owner=ana, item=carry the probe, outcome=ok)"] }) },
        ]; }
        else script = [{ kind: "text", text: "noted" }];
        r.writeHead(200, { "content-type": "text/event-stream" });
        r.end(sse(script, { type: "result", subtype: "success", is_error: false, result: "ok", session_id: "s", usage: { input_tokens: 4000, output_tokens: 4 } }));
      });
    });
    s.listen(PORT, "127.0.0.1", () => res());
  });
}

await startMock();
process.env.ANTHROPIC_API_KEY = "MOCK";
const dir = mkdtempSync(join(process.env.TMPDIR ?? "/tmp", "fpcmp-"));
// keepRecentTokens tiny: the default 20000 keeps the whole session, so there is
// nothing to summarize and compact() throws "session too small".
writeFileSync(join(dir, "settings.json"), JSON.stringify({ compaction: { enabled: true, keepRecentTokens: 60 } }));
// pi's own variable: framepi's database has to follow it, or a relocated profile
// writes into the user's real memory. Set here so the probe never touches ~/.pi.
process.env.PI_CODING_AGENT_DIR = dir;

const model = {
  id: "mock", name: "mock", api: "anthropic-messages", provider: "anthropic",
  baseUrl: `http://127.0.0.1:${PORT}`, apiKey: "MOCK",
  contextWindow: 2600, maxTokens: 64, reasoning: false,
  input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

const loader = new DefaultResourceLoader({
  cwd: dir,
  agentDir: dir,
  additionalExtensionPaths: ["/root/framepi/src/pi/extension.ts"],
  extensionFactories: [
    (pi: any) => {
      pi.on("compaction_end", (e: any, ctx: any) => {
        console.log(`\n### compaction_end: firstKeptEntryId=${e.result?.firstKeptEntryId ?? "?"}`);
        report("after compaction", ctx);
      });
    },
  ],
});
await loader.reload();

function report(tag: string, ctx: any) {
  const branch = ctx.sessionManager.getBranch();
  const cut = ctx.sessionManager.getCompactionCut?.() ?? null;
  console.log(`\n### ${tag}: ${branch.length} entries`);
  for (const e of branch) {
    const extra = e.type === "custom_message" ? ` customType=${e.customType}` :
      e.type === "compaction" ? ` firstKeptEntryId=${e.firstKeptEntryId} tokens=${e.tokensBefore}` : "";
    console.log(`  ${e.id.slice(0, 8)} ${e.type}${extra}`);
  }
  if (cut) console.log(`  getCompactionCut -> ${cut.slice(0, 8)}`);
}

const { session } = await createAgentSession({
  cwd: dir,
  agentDir: dir,
  sessionManager: SessionManager.create(dir, join(dir, "sessions")),
  resourceLoader: loader,
  model,
} as any);

session.subscribe((e: any) => {
  if (e.type === "tool_execution_end" || e.type === "compaction_start" || e.type === "agent_settled")
    console.log(`event ${e.type}`);
});

console.log("### turn 1 — save a frame");
await session.prompt("save this please");
await session.waitForIdle();

console.log("\n### turn 2 — a plain turn (framepi should inject recall)");
await session.prompt("what do we know about ana?");
await session.waitForIdle();

import { trailOf } from "../src/pi/entries.ts";
const trail = trailOf((session as any).sessionManager.getBranch());
console.log(`\n### trailOf(getBranch()) -> ${trail.length} entries`);
for (const t of trail) console.log(`  ${t.type}${t.call ? ` call=${String(t.call).slice(0, 8)}` : ""} ${JSON.stringify(String(t.text ?? t.custom ?? "").slice(0, 70))}`);
const orphan = trail.filter((t) => t.type === "tool_result" && !trail.some((o) => o.type === "tool_call" && o.id === t.call));
console.log(`### tool_results with no matching call: ${orphan.length}`);

// what the model actually sees, before compaction
const dump = (tag: string) => {
  console.log(`\n### ${tag}: session.messages = ${session.messages.length}`);
  for (const m of session.messages) {
    const c = Array.isArray((m as any).content)
      ? (m as any).content.flatMap((x: any) => x.type === "text" ? [x.text] : x.type === "tool_use" ? [`<tool_use ${x.name}>`] : x.type === "tool_result" ? ["<tool_result>"] : [])
          .join(" ")
      : String((m as any).content);
    console.log(`  ${(m as any).role} [customType=${(m as any).customType ?? "-"}] ${JSON.stringify(c.slice(0, 90))}`);
  }
};
dump("before compaction");

const sm = (session as any).sessionManager;
const branchBefore = sm.getBranch();
const cutBefore = branchBefore.filter((e: any) => e.type === "compaction").at(-1);
console.log(`\n### branch has ${branchBefore.length} entries; compaction entries: ${branchBefore.filter((e: any) => e.type === "compaction").length}`);
console.log(`### framepi entries before compaction: ${JSON.stringify(branchBefore.filter((e: any) => e.type === "custom_message").map((e: any) => ({ id: e.id.slice(0, 8), type: e.customType, afterCut: cutBefore ? e.id > cutBefore.firstKeptEntryId : true })))}`);

console.log("\n### turn 3 — after an automatic compaction, does framepi still inject?");
turn = 99;
await session.prompt("and now?");
await session.waitForIdle();

const branchAfter = sm.getBranch();
console.log(`\n### branch after turn 3: ${branchAfter.length} entries`);
for (const e of branchAfter) {
  const extra = e.type === "custom_message" ? ` customType=${e.customType}` :
    e.type === "compaction" ? ` firstKeptEntryId=${String(e.firstKeptEntryId).slice(0, 8)} tokensBefore=${e.tokensBefore}` : "";
  console.log(`  ${e.id.slice(0, 8)} ${e.type}${extra}`);
}
dump("after compaction");

const sessionFiles = readdirSync(join(dir, "sessions")).map((x) => join(dir, "sessions", x))
  .flatMap((x) => x.endsWith(".jsonl") ? [x] : (() => { try { return readdirSync(x).map((y) => join(x, y)); } catch { return []; } })())
  .filter((f) => f.endsWith(".jsonl"));
for (const f of sessionFiles) {
  const lines = readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const byId = new Map(lines.map((l) => [l.id, l]));
  const cmp = lines.filter((l) => l.type === "compaction");
  console.log(`\n### ${f.split("/").pop()}: ${lines.length} entries, ${cmp.length} compaction`);
  for (const l of cmp) {
    const kept = byId.get(l.firstKeptEntryId);
    console.log(`  tokensBefore=${l.tokensBefore} firstKeptEntryId=${String(l.firstKeptEntryId).slice(0, 8)} (-> ${kept?.type ?? "MISSING"})`);
    console.log(`  summary=${JSON.stringify(String(l.summary ?? "").slice(0, 80))}`);
    const customs = lines.filter((x) => x.type === "custom_message");
    for (const c of customs) console.log(`  custom_message ${String(c.id).slice(0, 8)} customType=${c.customType} kept=${c.id >= l.firstKeptEntryId} display=${c.display}`);
  }
}
console.log(`\nagentDir: ${dir}`);
session.dispose();
process.exit(0);
