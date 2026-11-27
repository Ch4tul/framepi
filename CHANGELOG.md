# Changelog

The package version is the number the registry accepts, not the number of the reference:
`1.04.x` is not valid semver (a leading zero is not allowed), and npm rewrites it to
`1.4.0` without asking. So this package is 1.4.0 and it ports framepi 1.04, with the
reference's number kept where nothing can rewrite it — `x-spec-version` in `package.json`.
The heading below carries the package number on purpose: the agent matches changelog
headings against `package.json`'s `version` when it shows an update notice, and a heading
of `1.04.0` would never be found.

Numbers that appear here were measured on the machine they were written on; the command
that measures them is named, so they can be checked rather than believed.

## 1.4.0 — the port of framepi 1.04

The port of framepi 1.04 to TypeScript, as a Pi extension. The reference is a Python
implementation of the same specification (`reference/ref104.py` in the repository, not in
the installed package); every output the tests assert is taken from it, not written by
hand.

### What is here

- **The ledger** — an append-only log with three operations (a version, a retirement, a
  reaffirmation), the derived tables built from it, `check()` comparing derived against the
  log's own folding, and `rebuild()` replacing what diverged. A non-empty `check()` is an
  incident, not a warning.
- **Frames** — every script tokenizes, named roles, canonical form, hash of (scope,
  canonical text), the grammar's errors worded to say which gesture was wrong.
- **The trust boundary** — a frame from an external source is kept, shown and searchable,
  but carries ⚠ and does not come back on its own; `bash_external` decides what of a
  command talks to the network, so reading, building and testing stay clean.
- **The write path** — `remember`, `retire`, `move`, with the replies the reference gives
  (`new`, `already existed ×N`, `updated`, `back`, `hint: similar`, `pattern:`, `review:`,
  `now known to:`, the limits per call and per run).
- **The read path** — `recall` (with `when`, `as_of`, `as=`), `evoke` (what comes back
  unasked), `moment` (§6.5: a reply that asks the model to learn is a situation like any
  other).
- **The trail and the checks** (§7.6) — what a run did, derived from the session's entries
  and joined by `toolCallId`; the checks worth asking now, asked once, carried to the next
  request when they were not asked at the end.
- **The extension** — two tools, the protocol as one constant system-prompt section,
  request memory as a `custom_message`, error memory inside the failed tool result,
  `/framepi` and `/framepi rebuild`. Every hook fails open: Pi goes on.

### Measured, not assumed

- **P0** (`docs/PI-API-CHECK.md`) — fifteen questions about the Pi API answered against pi
  1.6.1, each citing a page of the installed docs or a probe in this repository. Compaction
  and §7.6's carry were measured with this extension's own entries
  (`tools/probe-compaction.ts`, `tools/probe-carry.ts`): a compaction cut can land exactly
  on a `custom_message` this extension wrote, a block appended in the same run stays on the
  kept side, and a held check arrives with the next request under `[framepi] From the last
  task:`, once.
- **Cost** (`npm run context`) — 407 tokens of protocol plus 473 tokens of both tools:
  880 tokens fixed per request, sent every request and cached when the prefix stays stable.
  A request block measures 58–132 tokens when it says anything.
- **Agreement** — the golden fixtures replay the reference's script and compare rows; a
  differential fuzz (`test/difffuzz.test.ts`) replays random scripts against the
  reference's recorded answers and compares every reply, every search block and every row,
  including `move`. Seeds 1–420 were swept with no divergence (the eight committed ones
  among them)
  (`python3 tools/oracle.py difffuzz 1 421 /tmp/df && node --experimental-strip-types
  tools/difffuzz-sweep.ts /tmp/df`).
- **The extension's own contract** (`test/extension.test.ts`) — §7 watched without pi: a
  fake `ExtensionAPI` records what is registered (two tools, `/framepi`, six hooks and no
  `context` hook), and a fake context whose session branch is written by hand. It asserts
  the protocol goes in as a constant section, a save reports what its reply showed, a later
  request gets the frame back as a persisted `custom_message` with `display: false`, a
  failed tool result carries the block *inside itself* and keeps its own text, a check not
  asked at the end of a run is carried by the next request once, `/framepi` answers one
  screen and an unknown word is refused rather than guessed, `input` never transforms, and
  a memory that will not open fails open — the hooks return nothing and both tools answer
  the unavailable text.
- **The protocol itself** (`test/protocol.test.ts`) — the text sent is the text in
  `docs/protocol-1.04.txt`, byte for byte; it stays inside the budget the documents quote;
  and the four lines that make it safe to hand to a model (not orders, absence is not
  ignorance, the ⚠ mark, `already above`) are still there.
- **Guarantees** (`test/fuzz.test.ts`) — random calls with fixed seeds, checked after every
  one: the log only grows, `check()` stays empty, the state at any position reproduces, a
  retired frame does not come back active, nothing returns from a scope the context cannot
  see.

### Open, and said plainly

- Whether a chat template accepts consecutive user messages and a message after a tool
  result is per provider (Q10). The §7.6 checkpoint re-checks both on the user's provider
  at install and degrades to "no block this turn" rather than failing the run.
- What a real model's summary keeps of a frame that falls out of the kept tail after
  compaction cannot be measured with a mock model. The code answers it by reading the trail
  from `getBranch()`, never from the model's messages.
- The evaluation line (LoCoMo and the learning tasks) lives separately as `framepi-eval`;
  `docs/note-1.04.md` records what it showed and what it did not settle.
