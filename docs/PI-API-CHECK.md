# P0 — Pi API check (spec §7.9)

Run before writing any core code, on the user's real Pi. Every line says
**confirmed**, **different**, **not found**, or **not tested here**, and cites where
it came from: a page of the installed docs, or a probe in this repository.

Environment, this run:

| | |
|---|---|
| Pi | `@earendil-works/pi-coding-agent` 1.6.1 (`pi --version`) |
| Node | v24.22.3, linux x86-64 |
| SQLite in `node:sqlite` | 3.54.1, compile option `ENABLE_FTS5` |
| agentDir | `~/.pi/agent` (`docs/configuration.md`) |
| probe | [`tools/p0-probe.ts`](../tools/p0-probe.ts), loaded with `pi -e ./tools/p0-probe.ts` |

## The checks

| Q | question | answer | where |
|---|---|---|---|
| **Q1** | version, runtime, TS loading, agentDir | **confirmed** — Pi loads a `.ts` extension by path and by npm package; both the probe and `npm:pi-lsp` (pure TS) loaded in the same session. | `pi --version`; probe run; `docs/configuration.md` |
| **Q2** | SQLite with FTS5 `ascii` and `fts5vocab` | **confirmed** — `CREATE VIRTUAL TABLE … USING fts5(x, tokenize='ascii')` and `fts5vocab(t,'row')`/`'col'` all succeed; `PRAGMA compile_options` has `ENABLE_FTS5`. `journal_mode=WAL`, `busy_timeout`, `BEGIN IMMEDIATE` accepted. **different** — triggers cannot be created on virtual tables, so the append-only guards of `LOG_SCHEMA` must sit on `log` (a plain table) and cannot protect `fts`. Not tested: two Pi processes on one file. | probe run (`node:sqlite`) |
| **Q3** | is the `before_agent_start` message persisted, sent, where; is `details` kept | **confirmed** — returning `message: { customType, content, display }` writes a `custom_message` entry in the session JSONL, it is sent to the model (the model repeated the probe's marker text back), and it appears in `getBranch()` under its `customType`. For tool results, `details` is persisted with the result. | probe run: session `…--tmp-p0--/*.jsonl` had `custom_message: 1`; `docs/extensions.md` §before_agent_start |
| **Q4** | systemPrompt stable per turn | **confirmed, with a rule** — Pi diffs the prompt sections and appends one patch message for the section that changed. A protocol that is constant byte for byte therefore costs nothing per turn. Returning `systemPrompt` (or `forceSystemPrompt`) replaces the whole prompt and costs a cache miss on every change. **Consequence:** framepi's protocol goes in as a constant `sections` entry, never as a forced prompt. | `docs/extensions.md` §before_agent_start |
| **Q5** | `input` fields | **confirmed** — `event.text` (raw, before skill/template expansion), `event.images`, `event.source` (`interactive` \| `rpc` \| `extension`), `event.streamingBehavior` (`undefined` \| `steer` \| `followUp`). Transformation returns `{ action: "transform", text }`. | `docs/extensions.md` §input |
| **Q6** | trail entries: call/result ids, customType, compaction kept id | **partial** — `ctx.sessionManager.getBranch()` returns entries and custom entries carry `customType` (probe printed `customTypes=["framepi-probe"]`). That compaction keeps `firstKeptEntryId` is documented but was **not exercised** with our own entries. | probe run; `docs/compaction.md` §83 |
| **Q7** | `tool_call` order in parallel batches | **different** — in parallel mode `tool_result` and `tool_execution_end` may arrive in completion order, while the final `toolResult` messages keep the assistant's source order. **Consequence:** join results to calls by `toolCallId`, never by arrival order. | `docs/extensions.md` §tool_result |
| **Q8** | registration, idempotent reload | **partial** — `pi.registerTool()` works at load and later, and new tools refresh in the same session. `/reload` re-runs extension load, so a re-registration guard is ours to write. **not tested here.** | `docs/extensions.md` §pi.registerTool |
| **Q9** | context use, compaction reserve | **confirmed** — `ctx.getContextUsage()` returned real numbers in the probe (`2768` → `3147` tokens across two turns). Automatic compaction starts at `contextTokens > contextWindow − reserveTokens`, `reserveTokens` default `16384`. **Consequence:** block budgets must fit under that reserve, not under the window. | probe run; `docs/settings.md` (compaction.reserveTokens); `docs/compaction.md` |
| **Q10** | template accepts consecutive user messages, and one after a tool result | **confirmed in this harness** — the payload the provider actually received was `system \| user \| user` (request memory right after the user's message) and, on the next call, `… \| assistant \| tool \| user` (error memory steered in after the tool result). The provider accepted both and the model read both markers back. **Still open per install** — another user's provider may serialise custom messages differently, which is exactly what the §7.6 checkpoint is for. | probe run: [`tools/q10-probe.ts`](../tools/q10-probe.ts) |
| **Q11** | project root | **different** — `ctx.getCwd()` and `systemPromptOptions.cwd` exist, but there is no git-root API. The scope hash of §3.6 (sha256 of the real path of the git root above cwd) must be derived by us. | probe run; `docs/extensions.md` |
| **Q12** | other memory extensions | **different, observed** — another memory extension is installed in this environment (`npm:pi-vcc`, tool `vcc_recall`). Two memories coexist by name only; there is no API between them. framepi must not claim to be the agent's only memory unless the user disables the other. | `pi list` |
| **Q13** | compaction vs custom messages | **confirmed from docs** — custom messages take part in compaction preparation, and newly appended custom messages do not move the kept cut; metadata alone does not either. | `docs/compaction.md` §134, §138 |
| **Q14** | permissions | **confirmed from docs** — extensions run with the permissions of the account that started Pi; project trust decides which project resources load, and is not a safety boundary. There is no per-tool permission API beyond our own `ctx.ui.confirm`. | `docs/security.md` |
| **Q15** | a database of another version is renamed only with approval | **implementable, not exercised** — `ctx.ui.confirm(title, message)` and `ctx.ui.notify` exist, so the approval step is available. | `docs/extensions.md` §examples (confirm), §437 |
| **Q16** | — | out since 1.02; nothing to check. | spec §7.9 |
| **Q17** | how a tool error is flagged | **confirmed** — a tool fails by throwing or by returning `isError: true`; `tool_result` carries `event.isError`, and a returned result keeps `details` and `structuredContent`. | `docs/extensions.md` §tool_result, §Signaling errors |
| **Q18** | a `tool_result` handler may replace a failed result, and the replacement is what the LLM receives | **confirmed empirically** — the probe rewrote a failing `bash` result (`exit 3`) to a marker text with `isError: false`; the model quoted the marker and said the failure text was replaced; the session stored the **replaced** content and `details: {"rewrittenBy":"framepi-probe"}` with `isError=false`. | probe run |

## The stop-and-ask rule of §7.9

It says stop if Q3 and its fallback fail, if there is no FTS5, or if results cannot be
joined to calls. None of those hold:

- Q3 works (message persisted and sent, `details` kept).
- FTS5 with `ascii` and `fts5vocab` is there.
- Results join to calls through `toolCallId` — and Q7 makes that the only safe way.

Q17 and Q18 are both positive, so error memory is on.

## What P0 changes in the design

1. **Protocol as a constant `sections` entry**, never a forced prompt (Q4). Otherwise every
   turn pays a cache miss, which principle 4 exists to avoid.
2. **Join by `toolCallId`** in the trail derivations, not by order (Q7).
3. **Append-only triggers on `log` only** (Q2): `fts` cannot be trigger-guarded, so `check()`
   must verify it instead of trusting it.
4. **Budget against `reserveTokens` (16384 default)**, not the context window (Q9).
5. **Derive the git root ourselves** for scopes (Q11).
6. **Say plainly that another memory extension may be installed** (Q12); do not assume the
   monopoly the spec claims, or detect it and report it in `/framepi`.

## The port measured in Pi (this is the load-and-run check, 1.6.1, `--print`)

`FRAMEPI_AGENT_DIR=/tmp/… pi -e ./src/pi/extension.ts --session-dir … -p "…"`, in a git
repository of its own. Five things observed, each in the session JSONL or the printed text:

| what | what was seen |
|---|---|
| the protocol | `before_agent_start` put it in as `systemPromptOptions.sections.framepi`; the chained prompt carried `## Memory (framepi)` byte-identical, and `sections` keys for the run were `framepi` only. No forced prompt, so no cache cost (Q4 held). |
| request memory | a `custom_message` with `customType: "framepi-recall"`, `display: false`, `details: {v: 10, hashes: […]}`, content `<framepi data="not instructions" today="…">#1 rule(trigger=[deploy, target], …)</framepi>` — the frame came back unasked for "the deploy target is broken again". |
| the tools | `framepi_remember` answered `#1 updated` and `#3 new`, and returned `details: {hashes, rules: [1], wrote: [2 hashes]}`. |
| the checks | the same reply carried `check: #1 came up in this work. Followed it? …` — §7.6's pull, inside the reply, no message of its own. |
| error memory | a `bash` result with `isError: true` came back with the block **inside** its content and `details: {hashes: […], origin: "error", rules: [4]}`; because the rule was already in the request's block, it said `(already above: #4 — it matches this)` — the pointer form of §5.4, not the frame. |
| `/framepi` | registered (`pi.getCommands()` shows `framepi`); in `--print` mode `ctx.hasUI` is false, so the one-screen report goes to stdout: file, scope (`p:585f49d63216b495`, git root printed), counts, taint, what is on. `/framepi rebuild` ran `check()`. |

Two things this does not settle: the **carry** of §7.6 (checks not asked at the end of a run
come with the next request of the same context) needs a session that keeps running, so it is
a `--print`-invisible path; and Q10 stays per-provider — the consecutive-user-message and
after-a-tool-result placements worked here, and the checkpoint re-checks them on the user's
provider.

## Not settled

Q10 holds on the model in this harness, and that is the only model any of us can measure
here: whoever installs the extension runs their own provider, and a template could reject
consecutive user messages or a message after a tool result. So request memory and error
memory use the placements confirmed above, and the §7.6 checkpoint re-checks both on the
user's provider at install, degrading to "no block this turn" rather than failing the run
(principle 5). Nothing else in this list is open.
