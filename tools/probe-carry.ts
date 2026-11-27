/**
 * probe-carry.ts — §7.6's carry, measured on a session that keeps running.
 *
 * docs/PI-API-CHECK.md leaves this open: "the carry of §7.6 (checks not asked at the end
 * of a run come with the next request of the same context) needs a session that keeps
 * running, so it is a --print-invisible path". It is invisible to `--print`, not to the
 * SDK: a session driven turn by turn in one process is exactly that session.
 *
 * Three turns, one mock model, no network:
 *   1. the model saves a rule with a trigger
 *   2. the model says something whose words match that rule's trigger → the rule is in
 *      use, so at agent_settled a `use:#n` check is worth asking and is held
 *   3. the next request of the same context must carry that held line, once
 *
 *   node --experimental-strip-types tools/probe-carry.ts
 */
import http from "node:http";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createAgentSession, DefaultResourceLoader, SessionManager } from "@earendil-works/pi-coding-agent";
import { HELD_HEAD, RECALL_MESSAGE } from "../src/pi/protocol.ts";
import { DAY, Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { agentDir, dbPath, prepareFile } from "../src/pi/scope.ts";

const PORT = 4082;

const evt = (o: { type: string } & Record<string, unknown>): string => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
type Block = { kind: "text"; text: string } | { kind: "tool"; id: string; name: string; json: string };
function sse(script: Block[]): string {
  let out = evt({ type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "mock", usage: { input_tokens: 900, output_tokens: 4 }, content: [] } });
  script.forEach((b, i) => {
    out += evt({ type: "content_block_start", index: i, content_block: b.kind === "text" ? { type: "text", text: "" } : { type: "tool_use", id: b.id, name: b.name, input: {} } });
    out += evt({ type: "content_block_delta", index: i, delta: b.kind === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: b.json } });
    out += evt({ type: "content_block_stop", index: i });
  });
  out += evt({ type: "message_delta", delta: { stop_reason: script.some((b) => b.kind === "tool") ? "tool_use" : "end_turn" }, usage: { output_tokens: 4 } });
  return out + evt({ type: "message_stop" }) + `data: ${JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "ok", session_id: "s" })}\n\n`;
}

const SCRIPT: Block[][] = [
  [{ kind: "text", text: "restarting the staging box" }],
  [{ kind: "text", text: "carried on" }],
  [{ kind: "text", text: "and again" }],
];
let turn = 0;

function startMock(): Promise<void> {
  return new Promise((res) => {
    const s = http.createServer((req, r) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        if (!String(req.url).includes("/v1/messages")) { r.writeHead(404).end(); return; }
        const body = JSON.parse(raw || "{}");
        const isSummary = /summar/i.test(typeof body.system === "string" ? body.system : "");
        const askedForTool = (body.messages ?? []).some((m: any) => Array.isArray(m.content) && m.content.some((c: any) => c.type === "tool_result"));
        r.writeHead(200, { "content-type": "text/event-stream" });
        r.end(sse(isSummary ? [{ kind: "text", text: "SUMMARY: a rule about staging deploys." }]
          : askedForTool ? [{ kind: "text", text: "done" }]
          : SCRIPT[Math.min(turn++, SCRIPT.length - 1)]));
      });
    });
    s.listen(PORT, "127.0.0.1", () => res());
  });
}

await startMock();
process.env.ANTHROPIC_API_KEY = "MOCK";
const dir = mkdtempSync(join(process.env.TMPDIR ?? "/tmp", "fpcarry-"));
writeFileSync(join(dir, "settings.json"), JSON.stringify({ compaction: { enabled: false } }));
process.env.PI_CODING_AGENT_DIR = dir;          // never the user's memory

const model = {
  id: "mock", name: "mock", api: "anthropic-messages", provider: "anthropic",
  baseUrl: `http://127.0.0.1:${PORT}`, apiKey: "MOCK",
  contextWindow: 30000, maxTokens: 64, reasoning: false, input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

// The rule is put there before the session starts: a rule the model just saved itself is
// "already above" and is not in use, so §7.6's `use:` check would not be asked — which is
// correct, and would measure nothing here.
{
  prepareFile(dbPath(agentDir()));
  const l = new Ledger(dbPath(agentDir()));
  const mem = new Memory(l, new Gate(l), new Index(l));
  l.project = "g"; l.session = "seed"; l.now = 100 * DAY;
  mem.remember(['rule(trigger=[deploy, staging], then="restart the box")'], [], "global");
  l.close();
}

const loader = new DefaultResourceLoader({ cwd: dir, agentDir: dir, additionalExtensionPaths: ["/root/framepi/src/pi/extension.ts"] });
await loader.reload();
const { session } = await createAgentSession({
  cwd: dir, agentDir: dir,
  sessionManager: SessionManager.create(dir, join(dir, "sessions")),
  resourceLoader: loader, model,
} as any);

const framepiBlocks = (): { turn: number; text: string }[] => {
  const branch = (session as any).sessionManager.getBranch();
  return branch.filter((e: any) => e.type === "custom_message" && e.customType === RECALL_MESSAGE)
    .map((e: any, i: number) => ({ turn: i, text: typeof e.content === "string" ? e.content : JSON.stringify(e.content) }));
};

const REQUESTS = ["the deploy on staging broke", "carry on with the release", "and again"];
for (let i = 0; i < REQUESTS.length; i++) {
  console.log(`\n### turn ${i + 1}: ${JSON.stringify(REQUESTS[i])}`);
  await session.prompt(REQUESTS[i]);
  await session.waitForIdle();
  for (const b of framepiBlocks()) console.log(`  [${b.turn}] ${JSON.stringify(b.text).slice(0, 150)}`);
}

const all = framepiBlocks().map((b) => b.text);
const heldSeen = all.filter((t) => t.includes(HELD_HEAD));
const checkSeen = all.filter((t) => /check: #\d+ came up in this work/.test(t));
console.log(`\n=== o carry de §7.6 ===`);
console.log(`blocos framepi na trilha: ${all.length}`);
console.log(`trazendo "${HELD_HEAD}": ${heldSeen.length}`);
console.log(`com uma linha check: de uso: ${checkSeen.length}`);
if (heldSeen.length > 0) console.log(`\no que foi carregado:\n${heldSeen.join("\n---\n")}`);

const file = readdirSync(join(dir, "sessions")).map((x) => join(dir, "sessions", x)).find((f) => f.endsWith(".jsonl"));
if (file) {
  const lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const customs = lines.filter((l) => l.type === "custom_message");
  console.log(`\n### ${customs.length} custom_message persistidas; ${customs.filter((c) => String(c.content).includes(HELD_HEAD)).length} com o carry`);
}
session.dispose();
process.exit(0);
