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
| probes | [`tools/p0-probe.ts`](../tools/p0-probe.ts), loaded with `pi -e ./tools/p0-probe.ts`; [`tools/probe-compaction.ts`](../tools/probe-compaction.ts) and [`tools/probe-carry.ts`](../tools/probe-carry.ts), which drive the real extension in-process through the SDK against a mock model — repeatable, no network, and they write only to a temp `PI_CODING_AGENT_DIR` |

## The checks

| Q | question | answer | where |
|---|---|---|---|
| **Q1** | version, runtime, TS loading, agentDir | **confirmed, and the agentDir half was wrong in our own code** — Pi loads a `.ts` extension by path and by npm package. `getAgentDir()` is what `PI_CODING_AGENT_DIR` moves (documented override; it also expands a leading `~`). framepi resolved `homedir()/.pi/agent` by hand, so with that variable set Pi read its extensions and settings from one place while framepi kept writing to the default one: every relocated profile shared a single database, and the contexts §3.6 keeps apart landed in one log. Measured — the compaction probe answered `#1 already existed` in a run that should have started empty, and `#1 new` after the fix. Now `scope.ts` asks `getAgentDir()`, with `FRAMEPI_AGENT_DIR` still winning for tests | — Pi loads a `.ts` extension by path and by npm package; both probes and `npm:pi-lsp` (pure TS) loaded in the same session. | `pi --version`; probe runs; `docs/configuration.md`; `docs/environment-variables.md`; `test/scope.test.ts` |
| **Q2** | SQLite with FTS5 `ascii` and `fts5vocab` | **confirmed** — `CREATE VIRTUAL TABLE … USING fts5(x, tokenize='ascii')` and `fts5vocab(t,'row')`/`'col'` all succeed; `PRAGMA compile_options` has `ENABLE_FTS5`. `journal_mode=WAL`, `busy_timeout`, `BEGIN IMMEDIATE` accepted. **different** — triggers cannot be created on virtual tables, so the append-only guards of `LOG_SCHEMA` must sit on `log` (a plain table) and cannot protect `fts`. Not tested: two Pi processes on one file. | probe run (`node:sqlite`) |
| **Q3** | is the `before_agent_start` message persisted, sent, where; is `details` kept | **confirmed** — returning `message: { customType, content, display }` writes a `custom_message` entry in the session JSONL, it is sent to the model (the model repeated the probe's marker text back), and it appears in `getBranch()` under its `customType`. For tool results, `details` is persisted with the result. | probe run: session `…--tmp-p0--/*.jsonl` had `custom_message: 1`; `docs/extensions.md` §before_agent_start |
| **Q4** | systemPrompt stable per turn | **confirmed, with a rule** — Pi diffs the prompt sections and appends one patch message for the section that changed. A protocol that is constant byte for byte therefore costs nothing per turn. Returning `systemPrompt` (or `forceSystemPrompt`) replaces the whole prompt and costs a cache miss on every change. **Consequence:** framepi's protocol goes in as a constant `sections` entry, never as a forced prompt. | `docs/extensions.md` §before_agent_start |
| **Q5** | `input` fields | **confirmed** — `event.text` (raw, before skill/template expansion), `event.images`, `event.source` (`interactive` \| `rpc` \| `extension`), `event.streamingBehavior` (`undefined` \| `steer` \| `followUp`). Transformation returns `{ action: "transform", text }`. | `docs/extensions.md` §input |
| **Q6** | trail entries: call/result ids, customType, compaction kept id | **confirmed, with framepi's own entries** — after a compaction that fired inside a run, `getBranch()` still returned every entry (15 of the 16 in the JSONL), framepi's block was there as `custom_message customType=framepi-recall`, and the `compaction` entry carried `firstKeptEntryId` and `tokensBefore=4004`. The kept cut landed **on a framepi entry**: `firstKeptEntryId` resolved to an entry of type `custom_message`. `trailOf(getBranch())` returned 8 entries with the `tool_result` joined to its `tool_call` and **0 orphans**, so §7.6's trail survives a compaction; joining by `toolCallId` (Q7) is what makes that true. | `tools/probe-compaction.ts`; `docs/compaction.md` §83 |
| **Q7** | `tool_call` order in parallel batches | **different** — in parallel mode `tool_result` and `tool_execution_end` may arrive in completion order, while the final `toolResult` messages keep the assistant's source order. **Consequence:** join results to calls by `toolCallId`, never by arrival order. | `docs/extensions.md` §tool_result |
| **Q8** | registration, idempotent reload | **partial** — `pi.registerTool()` works at load and later, and new tools refresh in the same session. `/reload` re-runs extension load, so a re-registration guard is ours to write. **not tested here.** | `docs/extensions.md` §pi.registerTool |
| **Q9** | context use, compaction reserve | **confirmed** — `ctx.getContextUsage()` returned real numbers in the probe (`2768` → `3147` tokens across two turns). Automatic compaction starts at `contextTokens > contextWindow − reserveTokens`, `reserveTokens` default `16384`. **Consequence:** block budgets must fit under that reserve, not under the window. | probe run; `docs/settings.md` (compaction.reserveTokens); `docs/compaction.md` |
| **Q10** | template accepts consecutive user messages, and one after a tool result | **confirmed in this harness** — the payload the provider actually received was `system \| user \| user` (request memory right after the user's message) and, on the next call, `… \| assistant \| tool \| user` (error memory steered in after the tool result). The provider accepted both and the model read both markers back. **Still open per install** — another user's provider may serialise custom messages differently, which is exactly what the §7.6 checkpoint is for. | probe run: [`tools/q10-probe.ts`](../tools/q10-probe.ts) |
| **Q11** | project root | **different** — `ctx.getCwd()` and `systemPromptOptions.cwd` exist, but there is no git-root API. The scope hash of §3.6 (sha256 of the real path of the git root above cwd) must be derived by us. | probe run; `docs/extensions.md` |
| **Q12** | other memory extensions | **different, observed** — another memory extension is installed in this environment (`npm:pi-vcc`, tool `vcc_recall`). Two memories coexist by name only; there is no API between them. framepi must not claim to be the agent's only memory unless the user disables the other. | `pi list` |
| **Q13** | compaction vs custom messages | **measured** — both framepi `custom_message` entries were on the kept side of the cut and were still in `session.messages` after compaction, carrying the frame text (`#1 task(owner=ana, item=carry the probe, …)`). What the model saw next was framepi's own `(already above: #1)`, which is only possible if the block survived: the once-per-cycle logic works across a compaction boundary. A block older than the cut leaves the context and only the summary remains, which is why the trail is read from `getBranch()`, not from the model's messages. `session.compact()` throws `Already compacted` on a second call, and `Nothing to compact (session too small)` when `keepRecentTokens` leaves nothing to summarize — the probe sets it to 60 to get a compaction at all. | `tools/probe-compaction.ts`; `docs/compaction.md` §134, §138 |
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

What `--print` could not settle is settled above; what stays out of reach is Q10, which is
per-provider: the consecutive-user-message and after-a-tool-result placements worked here,
and the checkpoint re-checks them on the user's provider.

## Compaction, with framepi's own entries (`tools/probe-compaction.ts`)

Q6 and Q13 sat at "partial" and "from docs" for one reason: nothing had compacted a
session that framepi had written into. This probe drives the real extension in-process
through the SDK (`createAgentSession` + `DefaultResourceLoader` + `SessionManager`)
against a mock Anthropic SSE server, so it is repeatable and needs no network:

| | |
|---|---|
| the setup | turn 1 answers with a `framepi_remember` call, turn 2 with plain text, turn 3 runs after compaction; `PI_CODING_AGENT_DIR` points at a temp directory so the probe never writes the user's memory — which is exactly what Q1's `agentDir` line caught it doing |
| forcing it | `keepRecentTokens: 60` in the temp `settings.json`: with the default 20000 nothing is ever over the bar, and `compact()` answers `Nothing to compact (session too small)` |
| what fired | compaction started **inside** turn 2, before `agent_settled` — so a run can end with a context that is not the one it started, and the cycle counter (`getBranch().filter(e => e.type === "compaction").at(-1)?.id`) changes mid-product |
| the entries | `custom_message customType=framepi-recall`, `display=false`, persisted in the JSONL, present in `session.messages`; both on the kept side of the cut; in one compaction `firstKeptEntryId` resolved to one of them |
| the trail | `trailOf(getBranch())`: 8 entries, results joined to calls by `toolCallId`, 0 orphans |
| the product | the post-compaction block said `(already above: #1)` — the frame was still in front of the model, so §7.2's "say the pointer, not the frame" held across the boundary |

What the mock does and does not prove: the entry mechanics are pi's own, unmodified — the
summary *text* is synthetic, and `keepRecentTokens: 60` is artificial. So the shape of
compaction around framepi's entries is measured; whether a real model's summary preserves
the substance of a frame that fell out of the kept tail is not, and cannot be measured here.
That is the honest residual of Q13, and it argues for what the code already does: the trail
comes from `getBranch()`, never from the model's messages.

## The carry of §7.6 (`tools/probe-carry.ts`)

This was the last open behaviour, and it was open only because of the tool used to look:
`--print` gives one run and exits, and §7.6's carry is a check that was not asked at the end
of a run arriving with the *next* request of the same context. A session driven turn by turn
in one process is the same context, so the SDK can watch it.

The rule is put in the database before the session starts on purpose: a rule the model just
saved itself is `already above` and is not in use, so `use:#n` would not be asked — which is
correct, and would measure nothing.

| turn | what happened |
|---|---|
| 1 "the deploy on staging broke" | `before_agent_start` evoked `#1 rule(trigger=[deploy, staging], …)`; it was new to the context, so it was shown and the rule joined rules in use |
| end of turn 1 | at `agent_settled`, the check worth asking was `use:#1`, and it was held rather than sent: `check: #1 came up in this work. Followed it? record result(parent=#ID of the branch followed, outcome=ok|fail, signal="…")` |
| 2 "carry on with the release" | the held line came with the request, under `[framepi] From the last task:`, inside the same `custom_message` — persisted, `display: false`, and counted in `details.hashes` |
| 3 "and again" | nothing new: the same line is not asked twice, and the held buffer was empty, so the turn carried only what the request evoked |

Two things this confirms about the design rather than about pi: the held checks live in the
extension's own state, not in the transcript (they are written into the next request only
when that request goes out); and `agent_settled` is where a run's business ends — the check
was produced there, after `agent_end`, which is exactly why `agent_end` could not have been
used (Q: a retry or a queued message can still follow it).

## Not settled

Q10 holds on the model in this harness, and that is the only model any of us can measure
here: whoever installs the extension runs their own provider, and a template could reject
consecutive user messages or a message after a tool result. So request memory and error
memory use the placements confirmed above, and the §7.6 checkpoint re-checks both on the
user's provider at install, degrading to "no block this turn" rather than failing the run
(principle 5). One thing measured here cannot be measured here: what a real model's summary
keeps of a frame that fell out of the kept tail after compaction — the mock answers with a
fixed line. It is the honest residual of Q13, and the code already answers it by reading the
trail from `getBranch()` rather than from the model's messages. Nothing else in the list is
open.
