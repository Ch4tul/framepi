# `reference/` is frozen (A12)

`reference/` is the Python implementation the port was measured against. It stopped receiving new
behaviour on the day the port became the thing people run. It stays for one job: **it generates the
fixtures for what already exists** — the recorded answers of `test/fixtures/*.json.gz`, which the
tests compare against the TypeScript port, byte for byte.

## What that means in practice

- **No new behaviour goes into `reference/`.** A new feature in the port has no reference to diff
  against; it is covered by a TypeScript test instead. (The 1.1.1's A18 and A18b are of that kind:
  the search budget and the closing are ours, and `recall.test.ts` holds them.)
- **A behaviour that changes on purpose regenerates its fixture with the TypeScript port**, and the
  difference is reviewed. `tools/regen111.ts` does it:
  ```
  node --experimental-strip-types tools/regen111.ts --show   # what would change, nothing written
  node --experimental-strip-types tools/regen111.ts          # writes
  ```
  It replays the recorded scripts through the current `Memory.remember` and rewrites only the answers
  it can reproduce. A line that differs for any reason other than the one being changed is left in the
  fixture and named on the screen — so `git diff` shows the decision, not a pile of drift. The `.gz`
  files change bytes because gzip does; the text worth reading is what `--show` printed.
- **A difference that was not decided is a bug in one of the two.** The difffuzz tests are the guard:
  they replay the recorded random scripts and fail loudly. When one fails, read it before regenerating
  anything — regenerating is how a real divergence gets hidden.

## Why it stays rather than being deleted

The fixtures are the only place where the port's answers are pinned by something other than the port.
Regenerating everything from the TypeScript would turn them into a mirror of the code under test,
which proves nothing. So the Python stays exactly as it is, and only the answers we changed on
purpose are rewritten by the new implementation.

The first time this was used was the 1.1.1's A7: `limit per run (24)` became
`limit per run (24), not saved: <the frames that were dropped>` and the limit messages started reading
`C.perCall` / `C.perRun` instead of the words "8" and "24". 25 recorded answers across 9 fixtures were
regenerated; 2 recorded `copy` answers in `difffuzz-104` and `difffuzz-60606` were refused by the
filter, because the replay that reaches them drifts for reasons this change does not touch — the tests
pass on those, so the fixtures stay as the reference wrote them.
