# Decisions

One page: the principles that decide arguments, and every deliberate choice made for 1.1.1 with
the evidence that settled it. Prose about behaviour lives in `docs/spec-1.1.1.md`, what shipped in
`CHANGELOG.md`, deliberate differences from the Python reference in `docs/FINDINGS.md`. Dates are
the repository's; the hash is the commit, which is checkable in a way a date is not.

## Principles

1. **The TypeScript is the reference for behaviour.** The fixtures in `test/fixtures/` are frozen
   data from the Python 1.04 reference; they are compared against, not regenerated. (1.1.1, A12.)
2. **`src/pi/protocol.ts` is not edited.** The protocol text and the two tool descriptions are
   pinned by a test against `docs/protocol-1.04.txt`, because changing a sentence changes what the
   model does and no bench here is quiet enough to price that.
3. **The log is append-only.** SQL triggers forbid UPDATE and DELETE; everything else is derived
   and rebuildable. A row nobody can read stays in the log and leaves the derived tables.
4. **The model never gets a tool that changes policy.** Contexts and moves are `/framepi` commands,
   run by the harness or the person, never by the agent.
5. **A number is written with the command that measures it.** In the README, the CHANGELOG and the
   result files. An adjective without a measurement is removed rather than softened.
6. **A behaviour change needs a measurement before it, and the same measurement after it** — the
   bench with a scripted model for the plumbing, a calibration round for the model's behaviour, and
   the gold (`docs/golden.md`) for "nothing else moved".

## 1.1.1

| decision | when | the evidence, in one line | where |
|---|---|---|---|
| **A15 — the save reads what it was given.** A frame with a role misspelled, a value quoted wrong, or a second frame in one string is repaired and saved, not refused. | 10/12 `da13668` | the calibration refused 12% of the frames the model sent; every one of them said something the memory could hold. | `test/lenient.test.ts`, `bench/results/1.1.1/` |
| **B3 — the affixes the memory learned reach the facts, not only the triggers.** A conjugated Japanese verb finds the dictionary form. | 13/12 `8637a70` | Japanese worlds: the recall that missed 書いた found it; the replay fuzz is byte-identical, so nothing that matched before stopped matching. | `npm test`, `bench/results/1.1.1/g4.md` |
| **A18 — a search budget with a closing, counted per act of work.** Ten searches between two acts of work (a user message, an `edit`/`write`); the next call does not search, it hands back what the streak found. | 13/12 `aa27fcb` | 120 questions spent all 24 calls and framepi got **0** right; the same model with **no tool** answered **86** of the same 120. The tool was removing the obligation to answer. | `bench/results/1.1.1/g6-resultado.md` |
| **A9 is out.** `nothing (same search as before)` said "try once more" in the one place that has to end the asking. | 13/12 `aa27fcb` | it fired inside the budget the closing now ends; 44% of the searches in those questions brought nothing new. | `CHANGELOG.md` |
| **A18b — the closing's words are the words that passed, written whole.** `no more searches in this request. What your searches found, most often first:` … `no more searches in this request: answer from what you have, or say you don't know.` | 14/12 `8b14e72`, words fixed 18/12 `4077441` | three texts, the same 144 questions, a memory that already holds the day: `no more searches **for now**` failed in both worlds (cut rounds 19 and 25 against bands of 7/5 and 8/5); the words above pass in both. | `bench/results/1.1.1/v-vereditos-1.1.1.md`, `bench/runner/v-ladder.py` |
| **A7 — labels without case, held checks in their own field, the limit messages say which limit.** | 14/12 `acc3db3` | a model that asked for the same thing in another case was told `unknown`; the count it hit was never named, so it could not stop. | `docs/spec-1.1.1.md` |
| **A12 — the TypeScript is the reference; the fixtures are frozen data.** `tools/oracle.py` and `reference/` stop being the source of truth and become history. | 14/12 `8b53015` | a test that fails because a generator was not run is a test that is not a check; `tools/golden.ts` regenerates behaviour, never expected output. | `docs/REFERENCE-FROZEN.md`, AGENTS rule 1 |
| **FRAMEPI_CONTEXT**, and the memory's own directory moved with `FRAMEPI_AGENT_DIR`. | 17/12 `7a6105c` | a sandbox and a test could not hold two memories at once without a `cd`. | `docs/spec-1.1.1.md`, `test/` |
| **The five bugs the code audit found.** A sentence glued to a colon (`…in this request.: answer from…`), and four others in the closing and the counters. | 17/12 `7a6105c`, 18/12 `4077441` | a model was shown a sentence with a hole in it; the fix is one of the three lines above, and no constant glued to punctuation survives a test that compares whole strings. | `plans/auditoria-codigo.md` |
| **The gold is the net, not the bench.** 22 recorded rounds replayed with a fake host and no model, byte-identical twice, pinned by `golden/manifest.sha256`. | 18/12 `25c9fc1` | the bench needs a GPU and is noisy; the same recordings replay in four minutes and say whether the code's own text changed. | `docs/golden.md` |
| **The cost of the block is measured, and the cause named.** Block: median 839 characters, 0% at the 5 200 cap, 2% smaller than 1.1.0's on the same sessions. | 18/12 (R5) | the +25% per lived turn the G3 found is not in the block per request; it is in the closings, one extra message each. | `docs/golden.md`, `bench/runner/block-compare.py` |

## Structural

- The user's data never enters git (`.gitignore` covers `*.sqlite*`); `files` in `package.json`
  decides what npm delivers: source + protocol text + README + LICENSE + CHANGELOG. `test/` and
  `reference/` are the proof and stay out of the tarball.
- No `exports` field: the path that works is `pi.extensions` pointing at the source file. Adding one
  changes how the package resolves and has to be re-measured against `pi install`
  (npm / git / directory / `pi -e`) before it goes in.
- `check()`/`rebuild()` are the product, not diagnostics: `check()` folds the log in a SAVEPOINT and
  compares it with the derived tables; a non-empty answer is an incident.
- Where each kind of statement lives: behaviour in `docs/spec-1.04.md`, deliberate differences in
  `docs/FINDINGS.md`, what shipped in `CHANGELOG.md`, Pi's API in `docs/PI-API-CHECK.md`, the
  measurements in `bench/results/`, this page for the decisions.
- The gold is generated and 84 MB, so it is not in git: `golden/manifest.sha256` is, and
  `runs/r-golden.sh` regenerates the transcripts and compares them.

## Not decided here

What goes to 1.1.2 is in `plans/BACKLOG.md`: the items the measurements sent there (B21, B22, B1,
B2, B18, B15) and the block's ceiling, if the cost table ever says it needs one.
