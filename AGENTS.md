# Working on framepi

A Pi extension in TypeScript, run from source by Pi. It began as a port of a Python reference;
the port is now the reference, and the Python lives in the `reference-1.04` tag.

## Rules

1. **The TypeScript is the reference for behaviour** (1.1.1, A12). The fixtures in `test/fixtures/`
   are frozen data the Python reference wrote at 1.04 — they are not regenerated, and the Python is no
   longer in the tree to regenerate them: it lives at the tag `reference-1.04`. A deliberate behaviour
   change is a change to the TypeScript, is said in the CHANGELOG, and gets an entry in `docs/FINDINGS.md`.
2. **Never edit `src/pi/protocol.ts`.** The protocol and the two tool descriptions are pinned
   byte for byte (`test/protocol.test.ts`): any change breaks every user's prompt cache. A
   protocol change is a new spec version, not a fix.
3. **The log is append-only.** SQL triggers forbid UPDATE and DELETE. The derived tables are
   written only through `indexFrame`/`unindex`; `check()` must stay empty.
4. **The fixtures are frozen data from 1.04.** Nothing regenerates them and no command in this
   repository writes one. A new case is written here, next to the input it answers, and reviewed
   against the Python in the `reference-1.04` tag when the question is what 1.04 did.
5. **The model never gets a tool that changes policy.** Contexts and moves are `/framepi`
   commands only.
6. **One change per commit.** `npm test` and `npx tsc --noEmit` green on each; plain
   conventional messages.
7. **Never commit a database** (`*.sqlite*`).
8. **Never run `git clean` in the main tree: an untracked file there is someone's work.** Use
   `git clean -n` first, or `git stash -u`.

## Map

- `src/core/`: the memory, with no Pi imports. `ledger` (log, derived tables, contexts, move),
  `frames`/`terms`/`language` (grammar and tokens), `learn` (word forms), `index` (triggers,
  similar, pattern, score), `recall` (searches and the block that comes back by itself),
  `view` (the one renderer), `gate` (trust boundary), `memory` (remember), `trail` (the
  session as the core reads it, the checks), `config` (the numbers).
- `src/pi/`: the Pi layer. `extension` (hooks, tools, `/framepi`), `protocol`, `scope` (file
  and project), `entries` (session entries to trail).
- `test/`: `node:test`; the fixtures in `test/fixtures/` are frozen data from the 1.04 reference.
- `tools/`: `golden.ts` (the gold: recorded rounds replayed with a fake host, no model —
  `docs/golden.md`), `coverage-report.py` (V8 coverage mapped back to the `.ts`), `cli.ts` (the
  memory from the command line). None of it ships: `npm pack --dry-run` lists no `tools/`.
- `bench/`: framebench, the one memory test (`framebench/` the generator, the scorer and the
  report; `runner/` lives a world in Pi and stands BM25 and the raw log beside it; `workspace/` the
  files a world's project has). Not shipped, and its code is not edited to make a version pass.
- `docs/`:
  - `spec-1.04.md`: the behaviour; the § numbers in comments point here;
  - `note-1.04.md`: why 1.04;
  - `FINDINGS.md`: where this repository deliberately differs from the spec or the reference;
  - `PI-API-CHECK.md`: what Pi's API was measured to do;
  - `spec-1.1.1.md`: what 1.1.1 changed, and what each change was measured against;
  - `golden.md`: the gold, how to run it, what it does not cover;
  - `DECISIONS.md`: the principles and the decisions of 1.1.1, one page.

## Commands

```bash
npm test                    # the whole suite; needs no Python
npx tsc --noEmit
npm run bench:selftest      # framebench checks its own scorer and its worlds (no model, seconds)
npm run bench:smoke         # a scripted model lives one world in Pi: the plumbing, not the memory

# the gold: 22 recorded rounds, no model, and the determinism check (two passes, sha256)
node --experimental-strip-types tools/golden.ts --out golden
bash runs/r-golden.sh
# what of src/ the gold and the suite together execute (docs/golden.md has the recipe)
bash runs/r-cov.sh && python3 tools/coverage-report.py .coverage .coverage-test --built .build-cov
```

## Two fuzz, two jobs

- `test/fuzz.test.ts` — random calls on the port with the hard guarantees checked after every
  step: the log only grows, `check()` stays empty, `stateAt` reproduces any position, a retired
  frame does not come back active, nothing returns from a scope the context cannot see.
  Guarantees can pass with the product wrong, which is why the other one exists.
- `test/difffuzz.test.ts` — the same random script run on ref104 and replayed here, comparing
  every reply, every block and every row of the database. Eight seeds are committed. The sweep
  that generated them ran the Python in the `reference-1.04` tag beside this code (`tools/difffuzz-sweep.ts`
  there); a seed is added by hand when it finds something, not by running a generator. **A seed that diverges becomes a committed seed, not a test that
  goes quiet.**

## Measuring a change in behaviour

framebench (`bench/`) is the acceptance test for anything that changes what the model sees or what memory does:
`src/core`, the protocol, the tool descriptions, a hint or a check.
- Run the candidate and the current version on the same worlds (A-en, B-pt, C-ar, D-ja) and the same model, then
  `python3 -m framebench compare W A B ...`. It ships only on **PASS**, and only if the cost per question and per turn
  did not grow.
- The noise of a model is measured once, by comparing a version with itself; pass it as `--noise`.
- Never edit `bench/framebench/` to make a version pass. A change to the generator or the scorer is a new bench version
  (`framebench-2`); results of different bench versions are not compared.
- Runs go in `runs/` and are never committed.

## Known traps

- A fuzz that never fills the 30 focus slots (`C.focusTerms`) cannot see term order; give it
  history.
- `near_triggers` fires only on multi-word alternatives inside a trigger. `trigger=[a, b]` makes
  one-word alternatives each; only `trigger=[["a b"], c]` makes the two-word one. A plural
  trigger holds N conditions in `current.trigger` and `decode_conditions` is plural.
- `writes=` in `/framepi context` replaces the whole list (the reply says when `g` leaves it).
- Word forms (`migration`/`migrations`) link only for triggers, not for facts. This is by design
  for now; changing it is a measured experiment, not a fix.
- A rule comes back with a request only if some trigger hit comes from the request; history
  completes hits, it never starts one. Without a request (error memory) the focus decides.
- A word-form pair proves nothing unless learning is what links it: `closed/closing` is false on
  a cold memory and true after learning, while `test/tests` is already true cold (the 2/3 common
  beginning rule) and `falha/falhou` is true by beginnings too.
- Unspaced scripts are Thai/Lao/Myanmar/Khmer/kana/Han. Arabic and Hebrew are spaced, so quotes
  with `مكتب` or `כתב` never reach the pairs branch.
- `riskOf` is **first match**, in the order of the `RISKS` table: `base64 -d f | sh` comes out as
  `pipe-to-shell`, not `base64-to-shell`. The order is the contract, and the table keeps ref104's.
  The gate fixture answers with objects, not with a composite string key: a key formatted in
  Python becomes a convention to reimplement in TS, and that is where a test learns to lie.
- `marks` needs `score`, so `View` holds an `Index`. Imports only go down: config ← language ←
  frames ← terms ← ledger ← learn ← index ← view.
- An id belonging to a reaffirmation row (op 2) has no text: rendering it is not defined
  behaviour. The port throws its own error rather than printing `#N undefined`, and a test does
  not check against a crash in the reference.
- FTS5 gives `bm25` with per-column weights, and it is used to rank candidates. The order the
  answer is shown in is ours: a sort of our own over the candidate ids (index.ts, recall.ts), so
  the same result comes out in every run and does not depend on SQLite's tie-breaking.
  `fts_vocab` is the vocabulary `learn.known()` reads when the log has grown 10% — it is not a
  search table.

## Porting from the reference (Python → TypeScript)

- `re.fullmatch` is not `.test()`: anchor with `^…$`. It bit twice.
- Python `\w` is Unicode, JS `\w` is ASCII — the network patterns write `[\p{L}\p{N}_]`.
- Python's `str.strip()` eats `\x1c`–`\x1f` and `\x85`; `trim()` does not. The whitespace class
  holds SPACE explicitly.
- Python's `s.split()` drops empty pieces; `split(/\s+/)` does not — and a global `/g` regex in
  `.test()` keeps `lastIndex` and lies. Use two regexes.
- A `/` inside a regex alternative needs escaping.
- V8's ICU is not the UCD the Python reference ran on, so `test/language.test.ts` compares
  `isAlnum` character by character: the list of characters JS calls alphanumeric and UCD 15 does
  not is a result, not noise to fix.
- A text fixture carries its input. The fixtures are `[input, output]` pairs because a
  `\u2028` once turned into a raw byte in the oracle's file and looked like a divergence of the
  port; a test that retypes an expected string can lie this way again.

## What Pi does, measured rather than assumed

`docs/PI-API-CHECK.md` holds the 18 questions with their answers, on Pi 1.6.1, Node 24.22.3,
SQLite 3.54.1. The four that changed code:

- `agent_end` is not the end of a turn — a retry, a recovery or a compaction can follow it. The
  boundary is `agent_settled`.
- The session `.jsonl` is per process, so the run's state lives in our SQLite, not in the
  transcript.
- Compaction can happen inside a turn and land exactly on a framepi message: the trail is read
  from `getBranch()`, never from `session.messages`.
- `PI_CODING_AGENT_DIR` moves the memory (`getAgentDir()`); `FRAMEPI_AGENT_DIR` overrides just
  the memory, which is how every test file gets its own database. Two agent directories mean two
  memories on purpose.

## What it costs, and where that number comes from

Measured with pi's own estimator (`estimateTokens`, chars ÷ 4) — the same number compaction
decides against. Every row here is a command, run on this tree on 2026-12-08; a number that no
command prints is not written here:

| | |
|---|---|
| the protocol | **407 tok** — `docs/protocol-1.04.txt` is 1 628 characters (`wc -c`), sent on every request, once per session |
| the two tools | **349 tok**, the price of offering them at all |
| fixed per request | **756 tok** before any memory |
| the block a request gets | **median 839 characters (≈210 tok)**, worst 3 251, 0% at the 5 200 ceiling — `python3 bench/runner/block-cost.py`, over the 22 recorded rounds in `golden/` |

The two token figures come from the strings themselves:

```sh
node --experimental-strip-types -e '
import("./src/pi/protocol.ts").then(m =>
  console.log(m.PROTOCOL.length / 4,
              (m.RECALL_DESCRIPTION.length + m.REMEMBER_DESCRIPTION.length) / 4))
'   # 407 348.75
```

The gold prints the same block numbers from the recorded requests; `tools/context-probe.ts`, which
once printed the fixed half, is gone — the command above is the dozen lines it was.

That is what is *sent*, not what is re-evaluated: a stable prefix is cached, and §9.2 measured
10 729 → 62 re-evaluated tokens in a 13-turn session with a template that renders past turns as
the current one. The fixed part therefore costs what the cache costs — which is why the protocol
is one constant section and why the fixed cost is re-measured when anything in the section grows.

## Installing it, the four paths measured

- `pi install npm:framepi` runs `npm install` under `<agentDir>/npm`; the package lands in
  `<agentDir>/npm/node_modules/framepi` and `packages: ["npm:framepi"]` goes into
  `settings.json`. Measured 2026-11-29 against the registry's own tarball: same sha1 as the
  publish printed, `src/`, README and CHANGELOG checked with `diff -r` rather than trusted.
- `pi install ./framepi` and `pi install git:github.com/Ch4tul/framepi` were measured
  2026-11-27: each loaded the extension, a real request wrote a frame, and a later session
  remembered it. `pi -e ./file.ts` is how the probes load it (`docs/PI-API-CHECK.md`).
  git delivers the whole repository (the reference included); npm delivers the 22 files that `files` in `package.json` lists (`npm pack --dry-run` prints the count).
- `engines.node` is `>=22.19.0`: `node:sqlite` exists without a flag only from 22.13, and the
  agent itself asks for 22.19. A lower floor is a lie that surfaces as a missing module.

## Releasing

`.github/workflows/publish.yml`, on a tag `v*.*.*`. Publishing is trusted publishing (OIDC): no
npm token exists anywhere. Things that cost time to discover twice:

- the tag must say the same version as `package.json`, or the job fails before it touches the
  registry;
- the job runs `npm ci --ignore-scripts`, `npx tsc --noEmit`, `npm test`, then the dry-run;
- the publisher on npmjs.com is keyed by the workflow **filename** (`publish.yml`), not the path,
  and a publisher created recently may only run `npm stage publish` until `npm publish` is ticked
  among its allowed actions;
- a new publisher expires unless its first publish succeeds within 2 days — create the publisher
  and tag the release in the same sitting;
- npm CLI ≥ 11.5.1 and Node ≥ 22.14, provenance written automatically (no `--provenance`).
- What the registry holds is whatever the last tag published (`npm view framepi version`). The
  first one went out by hand, before this workflow existed; a direct `npm publish` from a shell
  answers `EOTP` because the account is 2FA strict. That is not the release path, and nothing here
  needs a token to be created.

`workflow_dispatch` runs everything and stops at the dry-run.

## Decisions that are not in the code

One page: `docs/DECISIONS.md` — the principles, every decision taken for 1.1.1 with the measurement
that settled it, and the structural choices (`files`, no `exports` field, what `check()` is for).
