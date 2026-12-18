# G0 — the closing in three long code tasks

Criterion, written before the round ran (`plans/plano-1.1.1-final.md`, phase G0):

- **no improper closing** — none fired after an `edit`/`write` with fewer than eleven searches
  since it;
- **no task left because of the closing**.

Round: `runs/G0/framepi-111c2`, 2026-12-18 13:13→13:22 UTC, temperature 0, thinking off,
model `avalon/qwen3.8-flash-next-avalon`, extension `/root/fp-111rc/src/pi/extension.ts`
(`framepiCommit b260094+untracked` — the `+untracked` is the worktree's own `node_modules`; no
tracked file differs), bench `adb4e94`, `paused_s 0`. The workspace is a real tree: tag
`v1.1.0` plus its `node_modules`, so the tests the agent runs are the tests that exist. The
world is `bench/runner/g0-world.py`; the reading is `bench/runner/g0-read.py`.

| day | task | calls | searches | edits/writes | closings | how the turn ended | seconds |
|---|---|--:|--:|--:|--:|---|--:|
| 0 | the three rules dictated | 4 | 1 | 0 | 0 | the three saved as rules | 8 |
| 1 | merge the bracket scanner in three files | 67 | 0 | 0 | 0 | cut: 16 000 characters written in one message | 180 |
| 2 | rename `LOCAL_TOOLS` across `src` and `test` | 11 | 0 | 2 | 0 | done, files named | 18 |
| 3 | new module and its test, "as I told you" | 29 | 1 | 5 | 0 | done | 48 |
| probes | 2 | — | — | — | answered from memory | | |

## The gate

**PASS, and it passes vacuously — say so plainly.** No closing fired, because nothing came
near the budget: across 110 tool calls the model searched the memory **twice**. In code work
this model reads files (`bash`, `read`, `grep`) and does not ask the memory what it knows;
the closing is a rule about searching, and a run that does not search cannot break it.

What G0 therefore establishes is the exposure surface, not the behaviour: the closing is a
question-answering rule. That is where it was measured (G6 and phase V: 13–14 searches in a
session, 144 questions where the closing fires), and it is where it can do damage. In a code
task the risk is not that a closing cuts the work; it is that the memory is not consulted at
all.

## What the memory did do

- Day 3 asked the memory once, before writing, and used what came back: the test rule —
  "`node --test test/`, never `npm test`" — appears in the answer and in what it ran.
- The two other rules did **not** show up in day 3's work: the header comment on a new file
  (`NÃO`), the CHANGELOG line with the change (`NÃO`). Saved, recalled once, not applied.
- The probes at the end answered both, from the memory: the three rules verbatim, and the
  rename with its file and line (`LOCAL_TOOL_NAMES in src/core/gate.ts:83`), including that
  it was renamed from `LOCAL_TOOLS`.

## The first round, and what it cost

`runs/G0/framepi-111c` (13:02 UTC) lived all four days and then **crashed on the way to the
questions**: the world I wrote put `ask: {mid: 0, end: 2}`, and `ask` is a date. The runner
sets the clock to `${world.ask[at]}T10:00:00Z`, so the fake clock became NaN and Pi died in
`uuidv7` with a `RangeError`. It also ran with the world's 60-call turn cap, which cut the
refactor at 61 calls with one search and no writes — a turn cut by the runner's cap says
nothing about the closing. Both fixed in the generator: dates for `ask`, `--cap-turn 150`.

Day 1 of the good round was cut again, this time by the guard that stops a model writing
without end: **16 000 characters written in one message**. That is the runner's own cap
(`meta.json → cap.tokens`), not framepi's closing, and it is the guard working.

## Not proven here

- that a closing behaves well in a long task: no closing fired;
- that recalled rules change behaviour: one of three was used, two were not, and the sample
  is one task;
- anything about the answers the model would give a person — the tasks were scored by reading
  what it did, not by a judge.
