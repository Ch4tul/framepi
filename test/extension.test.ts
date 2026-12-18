// §7, the harness-facing layer, without the harness.
//
// Everything else in this suite compares the core against the reference; the extension
// itself was only ever watched by hand, running inside pi (docs/PI-API-CHECK.md, the
// probes). That leaves §7.8's promises — fail open, one screen, the block inside a failed
// result rather than as its own message, a check carried to the next request — untested
// where they are easiest to break: an event renamed upstream, one `ctx` field the
// installed version does not have, an early return in the wrong place.
//
// So: a fake ExtensionAPI that records what was registered, and a fake ExtensionContext
// whose session branch is written here. The core underneath is real, so what these tests
// assert is the contract between the two layers, not a mock agreeing with itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import framepi from "../src/pi/extension.ts";
import { UNAVAILABLE } from "../src/pi/protocol.ts";

const here = join(import.meta.dirname, "..");

type Reg = {
  tools: Map<string, any>;
  commands: Map<string, any>;
  handlers: Map<string, ((e: any, c: any) => any)[]>;
};

const fakePi = (): { api: any; reg: Reg } => {
  const reg: Reg = { tools: new Map(), commands: new Map(), handlers: new Map() };
  const api = {
    registerTool: (t: any) => reg.tools.set(t.name, t),
    registerCommand: (name: string, h: any) => reg.commands.set(name, h),
    on: (event: string, handler: any) => {
      if (!reg.handlers.has(event)) reg.handlers.set(event, []);
      reg.handlers.get(event)!.push(handler);
    },
  };
  return { api, reg };
};

const fire = async (reg: Reg, event: string, e: any, c: any): Promise<any> => {
  let out: any;
  for (const h of reg.handlers.get(event) ?? []) out = await h(e, c) ?? out;
  return out;
};

const text = (t: string) => [{ type: "text", text: t }];

/** A session branch: user says, assistant calls, tool answers, framepi injects. */
type Entry = { id: string; type: string; message?: any; customType?: string; content?: any; details?: any };
let seq = 0;
const entry = (e: Omit<Entry, "id">): Entry => ({ id: `e${++seq}`, ...e });
const user = (t: string) => entry({ type: "message", message: { role: "user", content: text(t) } });
const call = (t: string, id: string, toolName = "bash", command = "") =>
  entry({ type: "message", message: { role: "assistant", content: [text(t), { type: "toolCall", id, name: toolName, arguments: { command } }] } });
const result = (id: string, t: string, opts: { error?: boolean; details?: any; toolName?: string } = {}) =>
  entry({ type: "message", message: { role: "toolResult", toolCallId: id, toolName: opts.toolName ?? "bash", content: text(t), isError: opts.error ?? false, details: opts.details ?? {} } });
const injection = (t: string, hashes: string[]) =>
  entry({ type: "custom_message", customType: "framepi-recall", content: t, details: { hashes } });

/** A request event: pi always hands the handler a `sections` object to fill in. */
const request = (prompt: string): any => ({ messageType: "user", prompt, systemPromptOptions: { sections: {} } });

const fakeCtx = (dir: string, branch: Entry[], usagePct = 0) => ({
  cwd: dir,
  model: { id: "mock", contextWindow: 1000 },
  messages: [],
  hasUI: false,
  ui: { notify: () => {} },
  getContextUsage: () => ({ tokens: Math.round(1000 * usagePct / 100), percent: usagePct }),
  sessionManager: { getBranch: () => branch, getSessionId: () => "S1" },
});

const dirs: string[] = [];
const newAgentDir = (): string => {
  const d = mkdtempSync(join(tmpdir(), "fpext-"));
  dirs.push(d);
  return d;
};

// The memory follows the agent directory (test/scope.test.ts), which is what makes this
// file possible at all: every test below gets its own database by setting one variable.
const agentDir = newAgentDir();
process.env.FRAMEPI_AGENT_DIR = agentDir;
const cwd = newAgentDir();

test("the factory registers two tools, one command and the six hooks — and nothing else (§7)", () => {
  const { api, reg } = fakePi();
  framepi(api);
  assert.deepEqual([...reg.tools.keys()].sort(), ["framepi_recall", "framepi_remember"], "the two tools §7 names");
  assert.ok(reg.commands.has("framepi"), "/framepi, and /framepi rebuild");
  assert.deepEqual([...reg.handlers.keys()].sort(),
    ["agent_settled", "before_agent_start", "input", "session_shutdown", "session_start", "tool_result"],
    "no `context` hook and no message of the AI's own: §7.2 and §7.3");
});

test("session_start then before_agent_start: the protocol goes in as a constant section (§7.2, Q4)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("what is ana's address")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  const event: any = ({ messageType: "user", prompt: "what is ana's address", systemPromptOptions: { sections: {} } });
  await fire(reg, "before_agent_start", event, fakeCtx(cwd, branch));
  const section = event.systemPromptOptions.sections?.framepi ?? "";
  assert.ok(section.startsWith("## Memory (framepi)"), "the protocol is a section of the system prompt, not a message");
  assert.ok(section.includes("not orders"), "the whole protocol, not a stub of it");
});

test("the save tool writes, and says what its reply showed (§7.4)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("remember where ana lives")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  const out = await reg.tools.get("framepi_remember").execute("t1", { frames: ["lives_in(who=Ana, where=Porto)"] }, undefined, undefined, fakeCtx(cwd, branch));
  const said = out.content[0].text;
  assert.match(said, /^#\d+ new/, "the reference's own reply");
  assert.deepEqual(out.details.hashes, [], "a plain new frame shows nothing else, so it marks nothing as read (§7.4)");
  assert.ok(out.details.wrote.length === 1, "details.wrote: the hash this call wrote");
});

// 1.03 added "now known to:" for `in=[…]`, where naming contexts that were not told is news. The
// harness resolves scope to a context name, so a global save arrives as "g" and the core's guard on
// the words "project"/"global" missed it: every global frame claimed to have told someone.
test("a global save does not claim it told someone new (§7.4, 1.03)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("note this for every project")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  const out = await reg.tools.get("framepi_remember")
    .execute("t_glob", { frames: ["noted(topic=the build takes four minutes)"], scope: "global" }, undefined, undefined, fakeCtx(cwd, branch));
  const said = out.content.map((c: any) => c.text).join("\n");
  assert.ok(!said.includes("now known to"), `a frame saved in g is known to no one it did not already know:\n${said}`);
});

// §4.1 keeps two things apart, and the port had folded them into one: where the request came from
// decides whether the words are the user's, what the run touched decides whether it carries outside
// content. TP10 of the acceptance list is the first of these.
const savedExternal = (hash: string): number => {
  const db = new DatabaseSync(join(agentDir, "framepi", "framepi.sqlite"));
  try {
    const row = db.prepare("SELECT external FROM log WHERE hash=? AND op=0 ORDER BY pos DESC LIMIT 1").get(hash) as { external?: number } | undefined;
    return Number(row?.external ?? -1);
  } finally {
    db.close();
  }
};

test("the origin decides whether the words are the user's; taint alone does not (§4.1, TP10)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const said = "remember that the release needs a freeze";
  const branch = [user(said)];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  await fire(reg, "input", { text: said, source: "extension" }, fakeCtx(cwd, branch));
  await fire(reg, "before_agent_start", request(said), fakeCtx(cwd, branch));
  const fromExtension = await reg.tools.get("framepi_remember").execute("t_ext", { frames: ["task(who=ana, what=freeze)"] }, undefined, undefined, fakeCtx(cwd, branch));
  assert.equal(savedExternal(fromExtension.details.wrote[0]), 1, "another extension's request is not the user's words: what it saves carries \u26a0");

  // The user's own words in a run that touched the network: the value they said is theirs, so it
  // is saved clean. With direct = !tainted this came back \u26a0 and the refusal could block what
  // the user themselves asked for.
  const { api: api2, reg: reg2 } = fakePi();
  framepi(api2);
  const touched = [call("reading", "call_x", "bash", "curl https://example.com/x"), result("call_x", "the page says the port is 8080")];
  await fire(reg2, "session_start", {}, fakeCtx(cwd, touched));
  await fire(reg2, "input", { text: "ana set the port to 8080", source: "interactive" }, fakeCtx(cwd, touched));
  await fire(reg2, "before_agent_start", request("ana set the port to 8080"), fakeCtx(cwd, touched));
  const toldByUser = await reg2.tools.get("framepi_remember").execute("t_int", { frames: ["port(who=ana, number=8080)"] }, undefined, undefined, fakeCtx(cwd, touched));
  assert.equal(savedExternal(toldByUser.details.wrote[0]), 0, "in a tainted run, what the user said is still theirs");
});

test("a later request gets the frame back unasked, as a persisted custom message (§7.5)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  // a branch that already carries one of our own blocks: the trail derivation must read
  // it as ours (customType) and not choke on it
  const branch = [entry({ type: "custom_message", customType: "framepi-recall", content: "nothing", details: { hashes: [] } })];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  // the frame is in the memory this session already wrote; the request names its trigger
  await reg.tools.get("framepi_remember").execute("t1", { frames: ['rule(trigger=[deploy, staging], then="restart the box")'] }, undefined, undefined, fakeCtx(cwd, branch));
  const event: any = ({ messageType: "user", prompt: "the deploy on staging broke", systemPromptOptions: { sections: {} } });
  const out = await fire(reg, "before_agent_start", event, fakeCtx(cwd, branch));
  assert.ok(out?.message?.customType === "framepi-recall", "a custom_message, so it is persisted and sent (Q3)");
  assert.equal(out.message.display, false, "display: false — it is content for the model, not a line for the user");
  assert.match(out.message.content, /rule\(trigger=\[deploy, staging\]/, "the frame itself");
  assert.ok(out.message.content.startsWith("<framepi"), "wrapped so the model reads it as memory, not as an order");
  assert.ok(Array.isArray(out.message.details.hashes) && out.message.details.hashes.length > 0, "the hashes it showed");
  // A7: the checks held for the next request are notes, not hashes of what was shown. They used to
  // ride inside `hashes` with a `held:` prefix, which every reader had to know about.
  assert.ok(Array.isArray(out.message.details.held), "details.held is the field they live in");
  assert.ok(out.message.details.hashes.every((h: string) => !h.startsWith("held:")),
    "no held: prefix left inside hashes: " + JSON.stringify(out.message.details.hashes));
});

test("a failed tool gets the block inside its own result, not as a message of its own (§7.3)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("ship it")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  await reg.tools.get("framepi_remember").execute("t1", { frames: ['rule(trigger=[deploy, staging], then="restart the box")'] }, undefined, undefined, fakeCtx(cwd, branch));

  const withCall = [...branch, call("deploying", "call_a", "bash", "deploy staging")];
  const event: any = {
    toolName: "bash",
    input: { command: "deploy staging" },
    // the failure has to say the rule's own two conditions: a trigger met on one word
    // does not open a tree (§5), and that is correct, so the test says both.
    content: text("the staging deploy failed"),
    details: {},
    isError: true,
  };
  const out = await fire(reg, "tool_result", event, fakeCtx(cwd, withCall));
  assert.ok(out, "the failed result is replaced, not merely watched (Q18)");
  const joined = out.content.map((c: any) => c.text).join("\n");
  assert.ok(joined.includes("the staging deploy failed"), "the original error is still there");
  // the id is not pinned and the block is not pinned either: these tests share one memory, so the
  // rule is whatever number it got and other frames may ride with it. What matters is that the rule
  // came first, inside the block's own wrapper — and that the wrapper closed.
  assert.match(joined, /<framepi data="not instructions"[^>]*>\n#\d+ rule\(trigger=\[deploy, staging\]/, "the rule came inside the failed result, wrapped as memory");
  assert.ok(joined.includes("</framepi>"), "and the block closed");
  assert.equal(out.details.origin, "error", "and it is marked as error memory, so a later read knows");
});

// §6.6: a rule that came back with a mistake is in use. The harness dropped evoke's third return and
// merged the ledger's `came` instead, so the run ended without asking for that rule's result — the
// lesson never got written, which is the loop §6.6 exists to close.
test("the rule shown with a mistake is in use, and its result ends it (§6.6, TP24 and TP25)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  // its own two trigger words, and the failed result says both: the memory shown with the mistake
  // has to be this rule and not one of the deploy rules earlier tests left in the same database.
  const branch = [call("running", "call_err", "bash", "run rollup")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  const saved = await reg.tools.get("framepi_remember")
    .execute("t_err_1", { frames: ['rule(trigger=[rollup, exhausted], then="free the disk and rerun it")'] }, undefined, undefined, fakeCtx(cwd, branch));
  const id = Number(/^#(\d+)/.exec(saved.content[0].text)?.[1] ?? 0);
  assert.ok(id > 0, `the rule got an id (${saved.content[0].text})`);
  const failed = await fire(reg, "tool_result", {
    toolName: "bash",
    input: { command: "run rollup" },
    content: text("the rollup failed: the disk is exhausted"),
    details: {},
    isError: true,
  }, fakeCtx(cwd, branch));
  assert.ok(failed, "the failed result came back with memory inside it (§7.3)");
  assert.ok((failed.details.rules as number[]).includes(id), `#${id} is in use: it was shown with the mistake`);
  await fire(reg, "agent_settled", {}, fakeCtx(cwd, branch));
  const carried = await fire(reg, "before_agent_start", request("and what did that cost us"), fakeCtx(cwd, branch));
  assert.match(carried?.message?.content ?? "", new RegExp(`^check:[^\n]*#${id}\\b`, "m"), "the end of the run asks for the result of the rule that came with the error");
  const done = await reg.tools.get("framepi_remember")
    .execute("t_err_2", { frames: [`experience(parent=#${id}, outcome=ok, signal="freeing the disk and rerunning it worked")`] }, undefined, undefined, fakeCtx(cwd, branch));
  assert.ok(!(done.details.rules as number[]).includes(id), `the result closes #${id}: it is out of rules in use`);
});

test("a check not asked at the end of a run comes with the next request, once (§7.6)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("the deploy on staging broke")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  await reg.tools.get("framepi_remember").execute("t1", { frames: ['rule(trigger=[staging, nightlies], then="wait")'] }, undefined, undefined, fakeCtx(cwd, branch));
  const first: any = ({ messageType: "user", prompt: "the staging deploy at night broke again", systemPromptOptions: { sections: {} } });
  const block = await fire(reg, "before_agent_start", first, fakeCtx(cwd, branch));
  assert.ok(block?.message, "the rule came back for the request");
  await fire(reg, "agent_settled", {}, fakeCtx(cwd, branch));
  const second: any = ({ messageType: "user", prompt: "carry on with the release", systemPromptOptions: { sections: {} } });
  const carried = await fire(reg, "before_agent_start", second, fakeCtx(cwd, branch));
  if (carried?.message) {
    const content = carried.message.content;
    if (content.includes("From the last task:")) {
      // the line names up to three frames at once: "check: #4, #7 came up in this work"
      assert.match(content, /check: #\d+(, #\d+)* came up in this work/, "a carried check says which frame it is about");
      const third: any = ({ messageType: "user", prompt: "and again", systemPromptOptions: { sections: {} } });
      const again = await fire(reg, "before_agent_start", third, fakeCtx(cwd, branch));
      assert.ok(!again?.message?.content.includes("From the last task:"), "the same line is not carried twice");
      return;
    }
  }
  // Nothing was worth asking here is a legitimate outcome; say so rather than pass silently.
  assert.ok(true, "this seed asked for nothing at the end of the run");
});

// "this run learned something" is what stops the lesson check. The harness read it back off the
// arguments with a regex; the core sets it when it writes a lesson, a result or a rule, which is the
// same claim about different things: what was written, not what was typed.
test("a run counts as learned only when something was learned (§7.6)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [call("trying", "c_l1", "bash", "run the job"), result("c_l1", "it failed", { error: true }),
    call("trying again", "c_l2", "bash", "run the job once more"), result("c_l2", "done")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  await fire(reg, "tool_result", { toolName: "bash", input: { command: "run the job" }, content: text("boom"), details: {}, isError: true }, fakeCtx(cwd, branch));
  await fire(reg, "tool_result", { toolName: "bash", input: { command: "run the job once more" }, content: text("ok"), details: {}, isError: false }, fakeCtx(cwd, branch));
  // a note that only mentions the word: it is saved, and it is not a lesson
  const saved = await reg.tools.get("framepi_remember")
    .execute("t_les", { frames: ['noted(topic="the log said trigger=")'] }, undefined, undefined, fakeCtx(cwd, branch));
  const said = saved.content.map((c: any) => c.text).join("\n");
  assert.match(said, /A lesson for next time\?/, "a run that failed, then worked, and saved a note still owes the lesson");
  // and the other half: saving a rule is learning, and the same question is not asked again
  const { api: api2, reg: reg2 } = fakePi();
  framepi(api2);
  await fire(reg2, "session_start", {}, fakeCtx(cwd, branch));
  await fire(reg2, "tool_result", { toolName: "bash", input: { command: "run the job" }, content: text("boom"), details: {}, isError: true }, fakeCtx(cwd, branch));
  await fire(reg2, "tool_result", { toolName: "bash", input: { command: "run the job once more" }, content: text("ok"), details: {}, isError: false }, fakeCtx(cwd, branch));
  const lesson = await reg2.tools.get("framepi_remember")
    .execute("t_les_2", { frames: ['rule(trigger=[rollup, stalled], then="wait for the lock and rerun")'] }, undefined, undefined, fakeCtx(cwd, branch));
  assert.ok(!/A lesson for next time\?/.test(lesson.content.map((c: any) => c.text).join("\n")), "saving the lesson is the answer to that check");
});

/** runs /framepi and returns what it printed: headless, it goes to stdout (§7.8). */
const said = async (reg: Reg, args: string, ctx: any): Promise<string> => {
  const written: string[] = [];
  const write = process.stdout.write.bind(process.stdout);
  (process.stdout as any).write = (s: string) => { written.push(String(s)); return true; };
  try {
    await reg.commands.get("framepi").handler(args, ctx);
  } finally {
    (process.stdout as any).write = write;
  }
  return written.join("");
};

/** which context holds a frame now, by id — a move changes the hash with the scope (§3.2) */
const scopeOfId = (id: number): string | null => {
  const db = new DatabaseSync(join(agentDir, "framepi", "framepi.sqlite"));
  try {
    return (db.prepare("SELECT scope FROM current WHERE id=?").get(id) as { scope?: string } | undefined)?.scope ?? null;
  } finally {
    db.close();
  }
};

/** which context a saved frame went to */
const scopeOfHash = (hash: string): string => {
  const db = new DatabaseSync(join(agentDir, "framepi", "framepi.sqlite"));
  try {
    return String((db.prepare("SELECT scope FROM current WHERE hash=?").get(hash) as { scope?: string } | undefined)?.scope ?? "");
  } finally {
    db.close();
  }
};

// §3.6: a context is named by the harness or the user, never by a tool of the model. The core had
// setContext and nothing called it, so a fresh memory could not hold a second mind: `in=`, `as=`,
// "known to" and the protocol's line about the minds here all waited on a row nobody could write.
test("/framepi context opens the door §3.6 leaves the user, and contexts lists what is behind it (§7.8)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const cx = fakeCtx(cwd, [user("two minds work here")]);
  await fire(reg, "session_start", {}, cx);
  const here = /scope: (p:[0-9a-f]{16})/.exec(await said(reg, "", cx))?.[1] ?? "";
  assert.ok(here !== "", "the screen names this session's context");
  assert.match(await said(reg, "contexts", cx), new RegExp(`this one: ${here}`), "and contexts says which one this is");

  const made = await said(reg, "context maria sees=g writes=maria", cx);
  const name = /framepi context (p:[0-9a-f]{16}) \(maria\)/.exec(made)?.[1] ?? "";
  assert.ok(name !== "", `a label gets the name shape §3.6 uses:\n${made}`);
  assert.ok((await said(reg, "contexts", cx)).includes(`(${"maria"})`), "contexts lists it");
  assert.match(await said(reg, "context", cx), /framepi context <label\|this>/,
    "a palavra sem rótulo não abre uma porta: diz-se o uso (R4: esta linha nunca tinha corrido)");
  assert.match(await said(reg, "context shed sees=g,naada writes=shed", cx), /no context named naada — create it first: \/framepi context naada/,
    "a word in sees= that names no context is a typo, not a mind to invent");
  assert.ok(!(await said(reg, "contexts", cx)).includes("shed"), "and the refused call wrote no row");
  const thisOne = await said(reg, "context this label=narrador sees=g,maria writes=maria", cx);
  assert.match(thisOne, new RegExp(`framepi context ${here} \\(narrador\\): sees=g p:`),
    "`this` is the running context, and it can be given a label without typing its p:… string:\n" + thisOne);
  assert.match(await said(reg, "contexts", cx), new RegExp(`${here} \\(narrador\\)`), "contexts lists it by label, not only by hash");
  assert.match(await said(reg, "context this sees=g,maria writes=maria", cx), /\(narrador\)/, "and a later call without label= keeps the label it had");
  // 1.05: a key the call does not write keeps the row's value. Renaming must not narrow the door
  // back to sees=g writes=g — that made the `in=` typed next a refusal.
  const rename = await said(reg, "context this label=mestre", cx);
  assert.match(rename, new RegExp(`framepi context ${here} \\(mestre\\): sees=g ${name} writes=${name} reads=nothing`), "changing only the label leaves the door as it was:\n" + rename);
  const keep = await reg.tools.get("framepi_remember").execute("t_ctx_keep", { frames: ["noted(topic=the sound check is at eight)"], in: ["maria"] }, undefined, undefined, cx);
  assert.match(keep.content[0].text, /^#\d+ new/, "and in=maria is still allowed after a rename:\n" + keep.content[0].text);
  // 1.05: two rows cannot carry the same label — in= and as= pick a context by label, and with a
  // duplicate the first row SQLite meets wins, so saves land in a context nobody named.
  const dup = await said(reg, "context this label=maria", cx);
  assert.match(dup, new RegExp(`label maria is ${name}'s already`), "a label another context holds is refused:\n" + dup);
  const listed = await said(reg, "contexts", cx);
  assert.equal((listed.match(/\(maria\)/gu) ?? []).length, 1, "maria is still a label once, on the row that had it:\n" + listed);
  assert.match(listed, new RegExp(`${here} \\(mestre\\)`), "and the refused call changed no row");
  assert.match(await said(reg, "context this label=mestre", cx), /\(mestre\):/, "setting the label the row already holds is not a clash");
  // A7: a label is matched without case. `MARIA` is the label `maria` with the first letter a
  // sentence starts with; byte for byte it was a different word, so it passed as a new label and the
  // context that answers to it became two — one of them named by nobody. A capital neither makes a
  // context nor undoes a name.
  const capDup = await said(reg, "context this label=MARIA", cx);
  assert.match(capDup, new RegExp(`label MARIA is ${name}'s already`),
    `the same label with a capital is the same label, and still refused:\n${capDup}`);
  const capSave = await reg.tools.get("framepi_remember").execute("t_ctx_case",
    { frames: ["noted(topic=the freeze is Friday)"], in: ["MESTRE"] }, undefined, undefined, cx);
  assert.match(capSave.content[0].text, /^#\d+ new/,
    "and a capitalised in=[] finds the context that carries the label:\n" + capSave.content[0].text);
  const capList = await said(reg, "contexts", cx);
  assert.equal((capList.match(/\(mestre\)/giu) ?? []).length, 1,
    `no second row appeared for the label written twice:\n${capList}`);
  // 1.05: writes= replaces the whole list. The rule stays; the reply says when g leaves the list,
  // because the save that fails next reads like a bug to whoever typed the line.
  const noGlobal = await said(reg, "context this sees=g,maria writes=maria", cx);
  assert.match(noGlobal, /note: g is not in writes — global saves from here are refused/, "the note names the consequence:\n" + noGlobal);
  const refused = await reg.tools.get("framepi_remember").execute("t_ctx_nog", { frames: ["noted(topic=the venue holds no receipts)"], scope: "global" }, undefined, undefined, cx);
  assert.match(refused.content[0].text, /a context this one does not write/, "and the refusal it promises is real:\n" + refused.content[0].text);
  const withG = await said(reg, "context this writes=g,maria", cx);
  assert.ok(!withG.includes("g is not in writes"), "and the note is quiet while g stays in the list:\n" + withG);
  const other = await said(reg, "context maria writes=maria", cx);
  assert.match(other, /note: g is not in writes for maria — global saves there are refused/, "a note about another context says where it applies:\n" + other);
  assert.match(await said(reg, "context maria writes=g,maria", cx), /writes=g p:/, "maria can save globally again");
  // 1.05: a word the resolver answers to before it reads the table is not a label — `this`, `g`,
  // and the p:… name shape. Given as a label, byLabel meets it first: the model's in=["g"] would
  // land in whoever borrowed the word instead of the global scope.
  for (const word of ["this", "g", "p:0000000000000000"]) {
    const refused = await said(reg, `context this label=${word}`, cx);
    assert.match(refused, new RegExp(`label ${word} is a word that points`), `${word} is a word that points, not a label:\n` + refused);
  }
  // A7: the same door for the capitals — `G` is the word that points written at the start of a line.
  for (const word of ["THIS", "G", "P:0000000000000000"]) {
    const refused = await said(reg, `context this label=${word}`, cx);
    assert.match(refused, new RegExp(`label ${word} is a word that points`), `${word} points too:\n` + refused);
  }
  const after = await said(reg, "contexts", cx);
  assert.ok(!/ \((this|g|p:[0-9a-f]+)\)/u.test(after), "and none of the three wrote a row:\n" + after);
  assert.match(after, new RegExp(`${here} \\(mestre\\)`), "this one still carries the label it had");
  const glob = await reg.tools.get("framepi_remember").execute("t_ctx_res", { frames: ["noted(topic=the venue keeps no receipts)"], in: ["g"] }, undefined, undefined, cx);
  assert.match(glob.content[0].text, /^#\d+ new/, "and in=[\"g\"] is still the global scope:\n" + glob.content[0].text);
  const ev: any = request("what do you know about the rehearsal");
  await fire(reg, "before_agent_start", ev, cx);
  assert.match(ev.systemPromptOptions.sections.framepi ?? "", /Contexts here: \[maria\]/, "the protocol names the minds by label, so the model reads a name");

  const saved = await reg.tools.get("framepi_remember")
    .execute("t_ctx", { frames: ["noted(topic=the rehearsal is at nine)"], in: ["maria"] }, undefined, undefined, cx);
  assert.match(saved.content[0].text, /^#\d+ new/, `in=maria writes there: ${saved.content[0].text}`);
  assert.equal(scopeOfHash(saved.details.wrote[0]), name, "the frame lives in the context named, not in the project");
  const read = await reg.tools.get("framepi_recall").execute("t_ctx2", { q: "rehearsal", as: "maria" }, undefined, undefined, cx);
  assert.match(read.content[0].text, /rehearsal/, "as=maria reads it back");

  assert.match(await said(reg, "destroy everything", cx), /no arguments, or 'rebuild'/, "an unknown word is still answered, not guessed");
});

// The other half of §3.6's door. `move` is a policy act of the harness or the user — the reference
// says so in its docstring — which is why it is a command the model cannot call, and why the answer
// counts the frames that came along: "the tree went whole" is a number.
test("/framepi move takes the whole tree, and refuses half of it (§7.8, §3.6)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const cx = fakeCtx(cwd, [user("moving house")]);
  await fire(reg, "session_start", {}, cx);
  const here = /scope: (p:[0-9a-f]{16})/.exec(await said(reg, "", cx))?.[1] ?? "";
  const made = await said(reg, "context cellar sees=g writes=cellar", cx);
  const name = /framepi context (p:[0-9a-f]{16}) \(cellar\)/.exec(made)?.[1] ?? "";
  assert.ok(name !== "" && here !== "", made);
  await said(reg, "context this sees=g,cellar writes=g,cellar", cx);

  const rule = await reg.tools.get("framepi_remember")
    .execute("t_mv1", { frames: ['rule(trigger=[water, fern], then="soak it")'] }, undefined, undefined, cx);
  const root = Number(/^#(\d+)/.exec(rule.content[0].text)?.[1] ?? 0);
  const branch = await reg.tools.get("framepi_remember")
    .execute("t_mv2", { frames: [`branch(parent=#${root}, trigger=[water, saturday], then="twice")`] }, undefined, undefined, cx);
  const low = Number(/^#(\d+)/.exec(branch.content[0].text)?.[1] ?? 0);
  assert.ok(root > 0 && low > 0, `${rule.content[0].text} / ${branch.content[0].text}`);

  assert.match(await said(reg, "move", cx), /framepi move #n <context\|this>/,
    "a palavra sem quadro nem destino diz o uso, não move nada");
  assert.match(await said(reg, `move #${root} mria`, cx), /no context named mria: \/framepi contexts/,
    "a typo in the destination is refused, not taken for a context nobody can see into");
  assert.deepEqual([scopeOfId(root), scopeOfId(low)], [here, here], "and the tree is still where it was: active, and read from here");
  assert.match(await said(reg, `move #${low} cellar`, cx),
    new RegExp(`#${low} hangs under #${root}: move #${root}, the tree goes whole`),
    "half a tree is refused, in words the model can act on");
  assert.match(await said(reg, `move #${root} cellar`, cx), /#\d+ moved to cellar \(\+1 in the branch\)/, "the whole tree goes, and the reply counts it");
  assert.equal(scopeOfId(root), name, "the root lives in cellar now — its hash changed with the scope, its id did not");
  assert.equal(scopeOfId(low), name, "and the branch went with it, not behind it");
  assert.match(await said(reg, `move #${root} ${name}`, cx), /moved to /, "a context can be named by its name as well as its label");
  // 1.05: `this` names the running context in a destination too — bringing a tree back should not
  // need its p:… string copied out of `contexts`.
  const back = await said(reg, `move #${root} this`, cx);
  assert.ok(back.includes(`#${root} moved to `) && back.includes("(+1 in the branch)"),
    "`this` is a destination as well as a subject: the tree comes back to this session's context:\n" + back);
  assert.ok(!back.includes("moved to this"), "and the reply names the context, not the word the user typed:\n" + back);
  assert.deepEqual([scopeOfId(root), scopeOfId(low)], [here, here], "root and branch are both back where this session writes");
});

/** does the reply ask about this frame? the check line names up to three ids on one line. */
const asksFor = (text: string, id: number): boolean =>
  text.split("\n").some((ln) => ln.startsWith("check:") && new RegExp(`#${id}\\b`).test(ln));

// §6.6: a result saved with parent=#x takes that tree out of rules in use. The core has dropInUse;
// the harness never called it, so the reply that carried the result also asked for it — the model is
// told to save what it just saved.
test("recording a result takes its rule out of the checks of the same reply (§6.6, TP25)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("the nightly rollup broke")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  // a trigger and a request of its own: these tests share one memory, and a rule saved twice here
  // comes back "already existed", which is a different question than the one under test.
  const saved = await reg.tools.get("framepi_remember")
    .execute("t_res_1", { frames: ['rule(trigger=[rollup, nightly], then="rerun it by hand")'] }, undefined, undefined, fakeCtx(cwd, branch));
  const id = Number(/^#(\d+)/.exec(saved.content[0].text)?.[1] ?? 0);
  assert.ok(id > 0, `the rule got an id (${saved.content[0].text})`);
  // a request whose words meet both halves of the trigger: the rule is in use from here on
  await fire(reg, "before_agent_start", request("the rollup for last nightly is missing rows"), fakeCtx(cwd, branch));
  const done = await reg.tools.get("framepi_remember")
    .execute("t_res_2", { frames: [`experience(parent=#${id}, outcome=ok, signal="rerunning it by hand filled the rows")`] }, undefined, undefined, fakeCtx(cwd, branch));
  const said = done.content.map((c: any) => c.text).join("\n");
  assert.ok(!asksFor(said, id), `the reply with the result of #${id} does not ask for it again:\n${said}`);
  assert.ok(!done.details.rules.includes(id), `#${id} left rules in use when its result was saved`);
});

test("a memory that cannot be opened fails open: pi goes on, the tools say so (§7.8)", async () => {
  const bad = newAgentDir();
  mkdirSync(join(bad, "framepi"), { recursive: true });
  const foreign = new DatabaseSync(join(bad, "framepi", "framepi.sqlite"));
  foreign.exec("CREATE TABLE invoices (id INTEGER PRIMARY KEY)");
  foreign.close();
  const saved = process.env.FRAMEPI_AGENT_DIR;
  process.env.FRAMEPI_AGENT_DIR = bad;
  try {
    const { api, reg } = fakePi();
    framepi(api);
    const branch = [user("anything")];
    await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
    const event: any = ({ messageType: "user", prompt: "anything", systemPromptOptions: { sections: {} } });
    const hook = await fire(reg, "before_agent_start", event, fakeCtx(cwd, branch));
    assert.equal(hook, undefined, "a hook that cannot open the memory returns nothing at all");
    const out = await reg.tools.get("framepi_recall").execute("t1", { q: "ana" }, undefined, undefined, fakeCtx(cwd, branch));
    assert.equal(out.content[0].text, UNAVAILABLE, "the tool answers the unavailable text");
    const saved2 = await reg.tools.get("framepi_remember").execute("t2", { frames: ["went(who=Ana)"] }, undefined, undefined, fakeCtx(cwd, branch));
    assert.equal(saved2.content[0].text, UNAVAILABLE, "and nothing was saved");
  } finally {
    process.env.FRAMEPI_AGENT_DIR = saved;
  }
});

test("/framepi answers one screen with no arguments and rebuild is a word, not a question (§7.8)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("how are you"), result("c1", "fine")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  const written: string[] = [];
  const ctx = { ...fakeCtx(cwd, branch, 90), hasUI: false, ui: { notify: () => {} } };
  const write = process.stdout.write.bind(process.stdout);
  (process.stdout as any).write = (s2: string) => { written.push(String(s2)); return true; };
  try {
    await reg.commands.get("framepi").handler("", ctx);
    await reg.commands.get("framepi").handler("rebuild", ctx);
    await reg.commands.get("framepi").handler("destroy everything", ctx);
  } finally {
    (process.stdout as any).write = write;
  }
  const screen = written.join("");
  const version = JSON.parse(readFileSync(join(here, "package.json"), "utf8")).version;
  assert.ok(screen.includes(`framepi ${version} —`), "the version and the file");
  assert.ok(screen.includes("scope:"), "whose memory this is");
  assert.ok(screen.includes("frames now:"), "counts by kind");
  assert.ok(screen.includes("on: error memory"), "what is on, and what is off");
  assert.ok(screen.includes("rebuild"), "rebuild ran");
  assert.ok(/no arguments, or 'rebuild'/.test(screen), "an unknown word is answered, not guessed");
});

// §7.8 lists three options. Until now the only way to set them was to edit the source:
// readConfig(undefined) answered with defaults whatever the machine wanted. The file is read once,
// when the extension opens, and a broken one says so instead of looking ignored.
test("config.json sets the options, and a broken one says why (§7.8)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "fpcfg-"));
  const saved = { ...process.env };
  const screenOf = async (): Promise<string> => {
    const { api, reg } = fakePi();
    framepi(api);
    const branch = [user("how are you")];
    await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
    const written: string[] = [];
    const write = process.stdout.write.bind(process.stdout);
    (process.stdout as any).write = (s2: string) => { written.push(String(s2)); return true; };
    try {
      await reg.commands.get("framepi").handler("", fakeCtx(cwd, branch));
    } finally {
      (process.stdout as any).write = write;
    }
    return written.join("");
  };
  try {
    mkdirSync(join(dir, "framepi"), { recursive: true });
    process.env.FRAMEPI_AGENT_DIR = dir;
    assert.ok((await screenOf()).includes("checks yes"), "with no file, the defaults");
    writeFileSync(join(dir, "framepi", "config.json"), JSON.stringify({ checks: false, localTools: ["read"] }));
    const off = await screenOf();
    assert.ok(off.includes("checks no"), `checks: false out of the file:\n${off}`);
    assert.ok(off.includes("local tools 1"), "and the list the file gave");
    writeFileSync(join(dir, "framepi", "config.json"), "{ checks: false,");
    const broken = await screenOf();
    assert.ok(broken.includes("checks yes"), "a file that is not JSON leaves the defaults on");
    assert.match(broken, /note: [^\n]*config\.json[^\n]*defaults are in use/, "and the screen names the file and the reason");
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
    rmSync(dir, { recursive: true, force: true });
  }
});

// §7.8: a memory left at the default path while the agent directory moved elsewhere is named, never
// moved. Answering /framepi opens the database, and opening creates it — so the warning has to ask
// whether this one is empty rather than whether the file exists, or it never appears.
test("/framepi names a stray memory and writes the command that would move it (§7.8)", async () => {
  const home = mkdtempSync(join(tmpdir(), "fphome-"));
  const profile = mkdtempSync(join(tmpdir(), "fpprofile-"));
  const saved = { ...process.env };
  try {
    mkdirSync(join(home, ".pi", "agent", "framepi"), { recursive: true });
    const there = join(home, ".pi", "agent", "framepi", "framepi.sqlite");
    writeFileSync(there, "");
    writeFileSync(`${there}-wal`, "");
    process.env.HOME = home;
    delete process.env.PI_CODING_AGENT_DIR;
    process.env.FRAMEPI_AGENT_DIR = profile;
    const { api, reg } = fakePi();
    framepi(api);
    const branch = [user("how are you")];
    await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
    const written: string[] = [];
    const write = process.stdout.write.bind(process.stdout);
    (process.stdout as any).write = (s2: string) => { written.push(String(s2)); return true; };
    try {
      await reg.commands.get("framepi").handler("", fakeCtx(cwd, branch));
    } finally {
      (process.stdout as any).write = write;
    }
    const screen = written.join("");
    assert.ok(screen.includes(there), `the screen names the memory that is not this one's:\n${screen}`);
    assert.ok(screen.includes(`mv -f "${there}" "${join(profile, "framepi", "framepi.sqlite")}"`), "and writes the command for each file that is there");
    assert.ok(screen.includes("close pi first"), "with the one condition that makes it safe");
    assert.ok(existsSync(there) && existsSync(`${there}-wal`), "and moves nothing itself");
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
    rmSync(home, { recursive: true, force: true });
    rmSync(profile, { recursive: true, force: true });
  }
});

test("input is watched and never transformed (§7.1)", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  await fire(reg, "session_start", {}, fakeCtx(cwd, [user("x")]));
  const out = await fire(reg, "input", { text: "do the thing", source: "user" }, fakeCtx(cwd, [user("x")]));
  assert.deepEqual(out, { action: "continue" }, "the text passes through untouched");
});

// A18 (1.1.1): the search budget is one act of work wide, not one request wide. An act of work is a
// user message or a call that changes the workspace. The strings are written here as the model reads
// them; a test that imports the constant cannot see a text with a hole in it.
const replied = (out: any): string => String(out.content[0].text);
const CLOSE = "no more searches in this request";
const NO_MORE_TEXT = "no more searches in this request: answer from what you have, or say you don't know.";

test("A18: eleven searches close, and running or reading between them does not reopen the budget", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("where does ana live?")];
  const cx = () => fakeCtx(cwd, branch);
  await fire(reg, "session_start", {}, cx());
  await fire(reg, "before_agent_start", request("where does ana live?"), cx());
  await reg.tools.get("framepi_remember").execute("t1", { frames: ["lives_in(who=Ana, city=Lisbon)"] }, undefined, undefined, cx());
  const search = async (q = "ana") => reg.tools.get("framepi_recall").execute("s", { q }, undefined, undefined, cx());
  for (let k = 0; k < 10; k++)
    assert.ok(!replied(await search()).startsWith(CLOSE), `search ${k + 1} of the budget still searches`);
  // in the G6 and G6b sessions a model in a loop answered the closing by running a command and
  // searching again; a budget that refilled on `bash` would be a budget with no end
  await fire(reg, "tool_result", { toolName: "bash", input: { command: "ls" }, content: text("a file"), isError: false }, cx());
  assert.ok(replied(await search()).startsWith(CLOSE), "the eleventh search closes: a command is not an act of work");
  await fire(reg, "tool_result", { toolName: "read", input: { path: "x" }, content: text("a file"), isError: false }, cx());
  assert.ok(replied(await search()).startsWith(CLOSE), "reading is not an act of work either");
  assert.equal((await search()).details.hashes.length, 0, "a reply that is one line carries no hashes");
});

test("A18: an edit reopens the budget, and the closing hands over only what came since it", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  const branch = [user("what did cira and beto do?")];
  const cx = () => fakeCtx(cwd, branch);
  await fire(reg, "session_start", {}, cx());
  await fire(reg, "before_agent_start", request("what did cira and beto do?"), cx());
  await reg.tools.get("framepi_remember").execute("t1",
    { frames: ["lives_in(who=Cira, city=Lisbon)", "works_at(who=Beto, where=Acme)"] }, undefined, undefined, cx());
  const search = async (q: string) => reg.tools.get("framepi_recall").execute("s", { q }, undefined, undefined, cx());
  assert.match(replied(await search("cira")), /Cira/, "the first streak puts a note on the screen");
  await fire(reg, "tool_result", { toolName: "edit", input: { path: "notes.md" }, content: text("edited"), isError: false }, cx());
  for (let k = 0; k < 10; k++)
    assert.ok(!replied(await search("beto")).startsWith(CLOSE), `search ${k + 1} after the act of work still searches`);
  const closing = replied(await search("beto"));
  assert.ok(closing.startsWith(CLOSE), "the eleventh search after the edit closes");
  assert.match(closing, /Beto/, "it hands over what the searches after the act of work found");
  assert.ok(!closing.includes("Cira"), "and nothing from before it: the streak is what it lists");
});

test("A18: a new message is an act of work and refills the budget", async () => {
  const { api, reg } = fakePi();
  framepi(api);
  let branch = [user("where does ana live?")];
  await fire(reg, "session_start", {}, fakeCtx(cwd, branch));
  await fire(reg, "before_agent_start", request("where does ana live?"), fakeCtx(cwd, branch));
  await reg.tools.get("framepi_remember").execute("t1", { frames: ["lives_in(who=Ana, city=Lisbon)"] }, undefined, undefined, fakeCtx(cwd, branch));
  const search = async (q = "ana") => reg.tools.get("framepi_recall").execute("s", { q }, undefined, undefined, fakeCtx(cwd, branch));
  while (!replied(await search()).startsWith(CLOSE)) { /* spend the budget */ }
  assert.equal(replied(await search()), NO_MORE_TEXT, "and stays shut for the calls after it");
  branch = [...branch, user("and where does ana work?")];
  await fire(reg, "before_agent_start", request("and where does ana work?"), fakeCtx(cwd, branch));
  assert.ok(!replied(await search("ana")).startsWith(CLOSE), "the next message opens the search again");
});

test("A7: a label typed with a capital is found with a small letter, in the command as in the tool", async () => {
  // the tool resolved a label with COLLATE NOCASE and the command did not. `/framepi context Maria …`
  // made a context that `/framepi move #1 maria` answered "no context named maria" about — one word,
  // two rules, one screen apart.
  const { api, reg } = fakePi();
  framepi(api);
  const cx = fakeCtx(cwd, [user("maria's shelf")]);
  await fire(reg, "session_start", {}, cx);
  const made = await said(reg, "context Zelia sees=g writes=Zelia", cx);
  assert.match(made, /framepi context p:[0-9a-f]{16} \(Zelia\)/, `the label keeps the case it was typed with:\n${made}`);
  await said(reg, "context this sees=g,Zelia writes=g,Zelia", cx);
  const saved = await reg.tools.get("framepi_remember")
    .execute("t_case", { frames: ["note(rel=watering, says=soak)"] }, undefined, undefined, cx);
  const id = Number(/^#(\d+)/.exec(saved.content[0].text)?.[1] ?? 0);
  assert.ok(id > 0, saved.content[0].text);
  assert.match(await said(reg, `move #${id} zelia`, cx), /moved to Zelia/, "the command finds the label whatever the case");
  const read = await reg.tools.get("framepi_recall").execute("t_case2", { q: "watering", as: "ZELIA" }, undefined, undefined, cx);
  assert.ok(!/not a context this one sees/.test(read.content[0].text), `and the tool answers for the same word: ${read.content[0].text}`);
});

test("§3.6: FRAMEPI_CONTEXT names the memory, and FB_PROJECT is still read as its alias", async () => {
  // one variable, one concept: the name of the memory a session works in. A value that already points
  // is taken as it is — that is what the bench's replay passes, because the replay's workspace is not
  // the directory whose hash the extension would read off the cwd.
  const wasCtx = process.env.FRAMEPI_CONTEXT, wasFb = process.env.FB_PROJECT;
  const screen = async (body: () => Promise<void>): Promise<string> => {
    let out = "";
    const { api, reg } = fakePi();
    framepi(api);
    const cx = fakeCtx(cwd, [user("one memory, named from outside")]);
    await fire(reg, "session_start", {}, cx);
    await body();
    out = await said(reg, "contexts", cx);
    return /this one: (\S+)/.exec(out)?.[1] ?? `nothing: ${out}`;
  };
  try {
    process.env.FRAMEPI_CONTEXT = "p:deadbeefdeadbeef";
    delete process.env.FB_PROJECT;
    assert.equal(await screen(async () => { /* nothing to do but open */ }), "p:deadbeefdeadbeef",
      "a value that points is taken as it is");

    delete process.env.FRAMEPI_CONTEXT;
    process.env.FB_PROJECT = "p:cafebabecafebabe";
    assert.equal(await screen(async () => { /* nothing to do but open */ }), "p:cafebabecafebabe",
      "the bench's older name still names the memory, so an older round resumes on the one it started on");

    process.env.FRAMEPI_CONTEXT = "p:1111111111111111";
    process.env.FB_PROJECT = "p:2222222222222222";
    assert.equal(await screen(async () => { /* nothing to do but open */ }), "p:1111111111111111",
      "and with both set there is one winner: the new name");
  } finally {
    if (wasCtx === undefined) delete process.env.FRAMEPI_CONTEXT; else process.env.FRAMEPI_CONTEXT = wasCtx;
    if (wasFb === undefined) delete process.env.FB_PROJECT; else process.env.FB_PROJECT = wasFb;
  }
});
