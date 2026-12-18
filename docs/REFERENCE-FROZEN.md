# The Python reference is in a tag, not in the tree (A12)

`reference/` was the Python implementation the port was measured against. It stopped receiving new
behaviour the day the port became the thing people run, and in 1.1.1 it left the tree: the whole
Python, with the oracle that read it, is in the **`reference-1.04` tag**.

What stays in the tree are the fixtures: `test/fixtures/*.json.gz`, the recorded answers of 1.04,
which the tests compare the TypeScript against byte for byte. They are the only place where the
port's answers are pinned by something other than the port, and they are **frozen data** — no
command in this repository writes one.

## What that means in practice

- **The TypeScript is the reference for behaviour** (AGENTS rule 1). A new feature has no Python to
  diff against; it is covered by a TypeScript test. The 1.1.1's A18 and A18b are of that kind: the
  search budget and the closing are ours, and `recall.test.ts` holds them.
- **A behaviour that changes on purpose changes its fixture, and the diff is the review.** The
  answer is recomputed by the port, printed, read, and then written — the tool that did it
  (`tools/regen111.ts`) is in the history, and the rule it enforced is the one that matters: rewrite
  only what the change explains, name every other line, and never regenerate a fixture because a
  test went red. The first time this was used was the 1.1.1's A7: `limit per run (24)` became
  `limit per run (24), not saved: <the frames that were dropped>`, and the messages started reading
  `C.perCall` / `C.perRun` instead of the words "8" and "24". 25 recorded answers across 9 fixtures
  moved; 2 recorded `copy` answers in `difffuzz-104` and `difffuzz-60606` were refused, because the
  replay that reaches them drifts for reasons that change does not touch — the tests pass on those,
  so those fixtures stayed as the reference wrote them.
- **A difference that was not decided is a bug in one of the two.** `test/difffuzz.test.ts` replays
  the recorded random scripts and fails loudly. Read the failure before touching data:
  regenerating is how a real divergence gets hidden.
- **When the question is "what did 1.04 do", the answer is in the tag**: `git checkout reference-1.04`
  and read `reference/ref104.py`. That is a read, not a build step, and CI does not run it.

## Why the Python is not kept in the tree

Keeping it costs a rule that has to be repeated — "do not run this, do not extend this, do not let a
test depend on Python" — and a test suite that would otherwise be allowed to drift into
"regenerate and see". A tag says the same thing with fewer ways to be wrong, and the fixtures do not
change either way.
