# The gold safety net (phase R)

What guarantees that phase **L**'s cleanup did not change behaviour is not the bench: the
bench is noisy, expensive and needs a GPU. It is the gold: recorded sessions run again
**with no model**, against Pi's fake host, with the text the code produces compared byte for
byte.

## R1 — `tools/golden.ts`

```
node --experimental-strip-types tools/golden.ts --out golden [--rounds a,b,c] [--limit N] [--root DIR]
```

For each recorded session, in chronological order (the ISO prefix of the file's name):

- `before_agent_start` with the recorded user message → records the **section** the
  extension adds and that request's **`<framepi>` block**;
- each framepi tool call is repeated **with the recorded arguments** → records the reply
  (`content` + `details`);
- other tools' results (bash, read, …) enter through `tool_result` → they feed the trail
  the block shows;
- `agent_settled` and `session_shutdown` at the end of each entry;
- at the end of each round, `/framepi` runs and its screen is recorded.

The model does not run: its calls are replayed as they were recorded, even if today's
output would differ. What is compared is what **our code** says given the same inputs.

Three things had to be fixed for a run to be equal twice:

- **the clock** comes from the recorded timestamps (`Date`/`Date.now` point at a clock that
  advances with the session), or the block's `today="…"` changes every run;
- **an empty memory per round**: each round opens a temporary `FRAMEPI_AGENT_DIR` — the
  sessions of one round build the memory for each other;
- **paths scraped**: everything that is a `<dir>`/`<uuid>` leaves the text, because the
  temporary directory differs.

framepi's own `custom_message` is not fed in as input: it is output.

## R2 — the inputs (the ones the plan asks for)

22 rounds: the 4 framebench‑1 tasks (`runs/{A-en,B-pt,C-ar,D-ja}/framepi`), the 10
framebench‑2 worlds at `framepi-110` (`runs/fb2/*/framepi-110`), and the replays of the G6
and G6b rounds (`runs/{C-ar,D-ja}/framepi-r111a`, `-r111a2`, `-r111b`, `-r111b2`). The
phase-V rounds (`r111c`, `r111d`, `r111e`) are **not** in: the plan lists the G6 and G6b
replays, and those three were the test of a text, not the text that ships.

## R3 — determinism

`runs/r-golden.sh` runs the 22 rounds twice (`golden/` and `golden2/`) and compares the
`sha256` of the 24 files. **Equal byte for byte** (`golden-diff.txt` empty).

What lives in git is `golden/manifest.sha256` (the 24 hashes), `golden/index.tsv` and
`golden/blocks.tsv`; the `.txt` files are 84 MB of generated text and are gitignored. The
safety net for phase L is: run the tool, compare against the manifest.

**The manifest moves for one reason.** Each transcript's last line prints the version the
extension reports (`framepi 1.1.1 — <dir>/framepi/framepi.sqlite`), so a release re-freezes the
24 hashes and nothing else may. When they move and the printed version did not change,
behaviour changed — which is the finding, not the failure. Ask where: `diff` the old
transcript against the new one. At the 1.1.1 release the 22 transcripts disagreed at byte
3 761 733 of 3 762 105 and nowhere else: the only difference was `framepi 1.1.0` becoming
`framepi 1.1.1`.

`index.tsv` — per round: sessions, requests, blocks, recalls, remembers, closings, `after`,
refused, `tool_results`, bytes. `blocks.tsv` — one row per request:
`world session request chars facts rules results`.

## R4 — coverage

`c8` is not installed, and V8 coverage over `--experimental-strip-types` points at the `.ts`
with offsets from the stripped `.js` (they do not agree: 27 657 vs 27 602). So
(`runs/r-cov.sh`):

1. `npx tsc --outDir .build-cov --sourceMap --rewriteRelativeImportExtensions` — the same
   code, compiled, with maps (running the gold from here gives **identical** text);
2. the gold and `node --test .build-cov/test/*.test.js` with `NODE_V8_COVERAGE` (it needs
   `test/fixtures/` and `package.json` copied into the compiled tree: 132/134, the two
   missing are tests that look at the repository tree from the `cwd`);
3. `tools/coverage-report.py` returns each line to its `.ts` through the source map.

| | executable `src/` lines covered |
|---|---|
| the gold alone | 2 849 / 3 685 = **77,3%** |
| the test suite alone | 3 153 / 3 685 = 85,6% |
| gold + tests, before the new tests | 3 169 / 3 685 = 86,0% |
| **gold + tests, after** | 3 186 / 3 685 = **86,5%** — the gate (≥ 85%) ✔ |

What the gold alone does not touch is useful for something else: its gaps are conversation
paths (the `/framepi` commands, refusing a file) that the unit tests already covered. The
number that matters is the **union** — what neither net touches.

Against the union these were left, and they are now tested (`test/edges.test.ts`, 6 tests,
plus two assertions in `test/extension.test.ts`; suite: 134/134):

| place | what it is |
|---|---|
| `ledger.ts:104‑107` | a file written by a newer framepi is refused, and the message says which way the mismatch runs |
| `ledger.ts:436‑439` | a log row whose text cannot be read stays in the log and leaves `current` |
| `memory.ts:68‑70` | `retire` above the per-call ceiling: the rest is named and ignored |
| `memory.ts:187‑191` | a frame that cannot be read is not saved, and the reply says which one and why |
| `terms.ts:183‑188` / `206‑211` | `without_parent`/`with_parent` do not rewrite text they cannot read |
| `entries.ts:76‑80` | a `compaction` entry is said as compaction, with what was kept |
| `extension.ts:360‑366` / `379‑384` | `/framepi move` and `/framepi context` with no shape say the usage and do nothing |

Still outside the net, with the reason said:

| place | why |
|---|---|
| `scope.ts:90,98` | opening a memory read-only — running as root, `chmod` does not stop a write; it would need a fake user |
| `ledger.ts:106` | the other side of the version ternary (`older … not migrated`) is unreachable while `VERSION = 2`: 0 is empty, 1 is migrated, 2 is us. It stays written for the day a format 3 exists |
| `ledger.ts:123‑125`, `470‑472`, `extension.ts:515` | `ROLLBACK` and closing a database that never opened — these happen only when SQLite breaks mid-call |
| `index.ts:40`, `recall.ts:45` | the `return` inside a `step()` loop over statements; an artefact of a map built line by line, which cannot tell a loop body from its header |
| `memory.ts:189‑190`, `295‑296`, `terms.ts:186‑187`, `recall.ts:248‑285` | `catch (FrameError)` bodies: the new tests do reach them (checked: `parseArgs("lives_in(who=Ana")` raises `FrameError`), but the per-line map attributes the `.ts` line to the wrong `.js` — the percentage is a **floor**, not a ceiling |
| `entries.ts:29` | `textOf`'s `return ""` for a content shape Pi does not write yet |

(`language.ts`'s `endings()` — imported by `learn.ts`, never called — was dead code found
this way and removed in the cleanup.)

## R5 — what the block costs

`python3 bench/runner/block-cost.py --golden golden`

Over the 9 736 recorded requests: **median 839 characters**, p95 2 165, max 3 251, **0%** at
the 5 200 ceiling. The instruction section the extension adds to the user message is fixed:
**1 628 characters**. The worst case known (a full memory at the block's ceiling) is
1 628 + 5 200 = 6 828 characters ≈ 1 707 tokens at four characters per token, ≈ 2 276 in
languages that tokenize at ~3. There is no tokenizer here: characters are the number that is
not up for argument, tokens are a band.

The same gold against **1.1.0** (`bench/runner/block-compare.py golden golden-110` — the tool
run from a worktree of the `v1.1.0` tag with `--root` pointing at this repository):

| | 1.1.0 | 1.1.1 |
|---|--:|--:|
| median block characters | 858 | **839 (−2%)** |
| p90 | 1 968 | 1 890 |
| max | 3 227 | 3 251 |
| median facts in the block | 5 | 4 |
| median rules in the block | 0 | 0 |
| recorded requests | 9 734 | 9 736 |

So: **the G3 finding (1.1.1 spending +25% per lived turn) is not in the per-request block** —
the block is 2% smaller and carries fewer facts. What 1.1.1 does differently per lived turn
is **closings** (0 per session in 1.1.0; 0,1–0,5 in 1.1.1), and a closing is one more
message. Searches and saves per session are identical because they are *inputs* of the gold
(the recorded calls are replayed), not outputs.

## What the gold does not cover

- the model does not run: nothing here says what it would have answered;
- the gold's closings are the ones our code decides from the recorded messages — requests
  the model would have made *after* a closing do not exist;
- `runs/*/framepi-r111{c,d,e}` are out (see R2);
- 1.1.0 was run only for the cost table; it is not the safety net.
