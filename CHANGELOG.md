# Changelog

Numbers that appear here were measured on the machine they were written on; the command
that measures them is named, so they can be checked rather than believed.

## 1.1.1 — 2026-12-27

**What it was measured against, and what it cost.** The side behind is not the `v1.1.0` tag: it
is the tree the behind-rounds actually ran (`8286ee3` plus the runner graft, committed as
`bench/110b` at `da61fb3`). Ten worlds, three rounds per side, temperature 0, one local model,
the decision rule written before the first round ran (three criteria, pre-registered):

- overall, ten worlds together: **73,8% → 79,5%, +5,7 points (95% +3,6 … +7,7)**;
- the same code run twice, to size the noise: **−1,2 (95% −3,1 … +0,9)** — anything inside that
  band is this system against itself, and three worlds (A-en +0,9, E-en +1,2, G-ar +2,8) plus one
  negative-but-indistinguishable world (I-en −0,8, 95% −6,1 … +5,0) live there. The gain is
  carried by C-ar (+10,1), D-ja (+9,7) and H-ja (+17,2);
- cut-off questions fell in **10 of 10 worlds**; cut-off questions score as answered-without-an-answer,
  so that drop and the score gain are one effect counted twice;
- against the same agent with BM25 + a search tool over its own log: **+6,9 (95% +3,1 … +10,6)**
  in the three worlds where that arm was run (per-world D-ja is only +0,5, 95% −6,7 … +8,0);
- role-play perspective (M3) went **down 6 points** (95% −14 … +1), which is why the core score
  without it is reported beside the overall one (+5,8, 95% +4,0 … +7,5).

Reproduced with `bash bench/results/1.1.1/scripts/g-pack.sh`; verdict, per-world losses, sessions,
per-round costs and the release rule are in `bench/results/1.1.1/g-pack/`. One diagnostic ran
afterwards and decides nothing: the 130 questions that had been cut, asked again over the memory
the round left with reasoning on — **129 of 130 no longer hit the call cap** (median 25 calls and
39–52 s → 4–5 calls and 12–18 s). Its hit rate is a ceiling, not a measurement: `--replay` copies
the memory as the round left it, which includes notes the other end-phase questions wrote.


- **A run runs out of searches and is handed what they found.** `framepi_recall` searches up to
  `C.recallBudget` (10) times **between two acts of work** — a user message, or a call to a tool that
  changes the workspace (`edit`, `write`); reading and running do not start the count again. The call
  after the budget does not search — it closes, giving back the notes this streak's searches put on the
  screen, the ones that came back most often first and the newest of the ties, rendered as a search
  renders them: `no more searches in this request. What your searches found, most often first:` …
  `You have searched enough: answer from this and the block, or say you don't know.` With nothing found:
  `no more searches in this request. Your searches found nothing: answer from the block, or say you
  don't know.` Every call after that: `no more searches in this request: answer from what you have, or
  say you don't know.` Written whole, never a constant glued to a colon — a model used to read
  `no more searches in this request.: answer from what you have`, which is one of the five bugs the code
  audit found. The closing only names notes that still hold and are still visible to the context asking,
  and a reply that is only text carries no `details.hashes`. In the calibration, 120 questions
  spent all 24 calls and framepi got **0** of them right, while the same model with no tool answered **86 of
  those same 120** (72%) — the tool was removing the obligation to answer; 44% of the searches inside those
  questions brought nothing new, and in 70% the answer was already on the screen. The A9
  (`nothing (same search as before)`) leaves with it: an invitation to try once more where this one ends the
  asking. Measured by the G6 (`r111a`, two rounds per side against the base, with and without the questions
  stopped at the cap); the criterion is the capped questions falling by half, the score without them not
  falling more than a point, and the mean of two rounds not below the base. The words themselves went
  through the same machine a second time: the 144 questions where the closing fires, replayed on a
  memory that already holds the day, against the pair the earlier round had measured twice. A text
  saying `no more searches **for now**` failed in both worlds — 19 of the questions cut off at the
  cap where the words above leave 5 to 7, and 48,6% answered where the references score 58,1–63,5%;
  on the Japanese subset, 25 cut where the words leave 5 to 8, and 52,2% answered where the
  references score 62,7–70,1%. The words above pass both. The ladder of the three texts is in
  `bench/runner/v-ladder.py`, the verdicts in `bench/results/1.1.1/v-vereditos-1.1.1.md`. Suite: 134
  tests (`npm test`), smoke 25 (`bench/runner/smoke.py`).

- **Japanese rules come back when the verb is conjugated.** A trigger word like 書く now finds 書いた in a request:
  a kanji stem followed by a kana the memory has seen alternate with the word's own after other kanji (く/い, る/た,
  む/ん), learned from what it wrote, with no list of the language. A stem of two kanji or more matches with any
  kana after it (勉強する/勉強しました). Before, an unspaced word was found only when all its pairs of letters were
  in the request, so a conjugated verb never matched. Nothing that matched before stops matching: the fuzz replays
  are identical (`npm test`), and Chinese, Thai and the spaced scripts take the old path untouched.
- **A save reads what it was given.** The calibration refused 12% of the frames the model sent, and nearly all of
  those were our own notation rather than anything ambiguous: a value with `( [ =` or quotes left unquoted, a role
  written twice, text trailing after the frame, a `)` missing. `src/core/lenient.ts` repairs the text that has exactly
  one reading — quotes the value, folds the repeated role into a list — and says what it did (`(read as saved except:
  …)`), while the strict grammar in `frames.ts` stays the only thing that decides, so an ambiguous frame is still
  refused with the same message. Measured offline against the 281 frames the calibration refused
  (`node --experimental-strip-types tools/a15-gate.ts`): 154 of the 256 syntax refusals now parse, and none of them
  changes meaning, word for word. What has no single reading stays refused: no relation name, over 500 characters,
  unclosed quotes.
- **framebench: the one memory test, in `bench/`.** 16 dimensions of memory, 235 questions per world plus tool tasks,
  in conversations that switch between two languages the way bilingual people write. The answers are computed by the
  same seeded generator that rendered the conversations, so there is no answer key to get wrong and no judge; a wrong
  answer is named by the distractor it matched, and most questions come in minimal pairs, so guessing does not pass.
  Four systems live the same days with only the memory changed — framepi, no memory, BM25 over the raw log, the whole
  log in context — and `python3 -m framebench compare` carries a candidate only on PASS, and only if the cost per
  question and per turn did not grow. `npm run bench:selftest` and `npm run bench:smoke` need no model of ours and run
  in CI. The measurements that came before the bench (a small LoCoMo set, the 22 adversarial instruction situations,
  the learning tasks) are the history of the design, in `docs/spec-1.04.md` and `docs/note-1.04.md`; they are no
  longer the test.
- **A search that found nothing, made again, said so — and that, too, is gone.** On a question whose answer was
  never saved, the local model at temperature 0 called `framepi_recall` with the same query, byte for byte, 5 095
  times in six hours: the bare `nothing.` left the context unchanged, so greedy decoding never left it. Added during
  this version was a second line — `nothing (same search as before).` — so the model could see it had already asked.
  It is out again, in the same version: a reply that says *you asked this* is an invitation to ask differently, and
  the search budget above ends the asking instead. An empty search now answers `nothing.` and the closing, when the
  budget runs out, is what stops the loop. Kept apart by a test, because two versions of this text are now in the
  history of one version: `test/recall.test.ts` ("the same empty search answers the same twice"). Found by the
  framebench calibration (four questions took 10.9 of the 11.2 hours spent asking).
- **A context's name is a name, whoever types it.** `Maria` and `maria` are one name said twice; compared byte for
  byte they were two contexts, one of them named by nobody, and a save that asked for the label landed wherever the
  database got there first. Label matching is case-insensitive on both doors — the tool and the command — through
  one resolver (`Ledger.contextNamed`); the *name* (`p:…`, `g`) stays byte for byte, because a name is a key and not
  a word. The same for the words that point: `THIS`, `G` and `P:…` are refused as labels, as the small-letter forms
  already were. Alongside it: the checks held for a later request moved into their own field, `details.held`, instead
  of riding inside `details.hashes` under a `held:` prefix; `limit per run (24)` lists what it dropped
  (`limit per run (24), not saved: …`), the shape the per-call message already had, because a bare number left the
  model believing its frames went in; and both limit messages read `C.perCall`/`C.perRun` rather than the words "8"
  and "24" — a config that moves must not leave a number lying in a reply.
- **The five bugs a code audit found, each pinned by a test that fails without it.** The audit is
  `plans/auditoria-codigo.md`; what it found, in the order it found it:
  1. **notes published that were never shown.** The closing returned its text without clearing what the call had
     printed, so the next request was told it had been shown notes that never arrived. The closing now prints only
     what it hands over, and a reply that is only text carries no `details.hashes` at all.
  2. **the lenient repair corrupted text outside the BMP.** The scanner walked code points and cut with `slice`,
     which counts UTF-16 units, so a role starting with a character outside the BMP came back a character short with
     `=` at the front of its value: `note(𠀀name=a(b))` was saved as `note(𠀀nam="=a(b)")`, and the reply said
     `𠀀nam was quoted` — in the one module whose promise is that it repairs only what has one reading. One array,
     cut from it (`test/lenient.test.ts`).
  3. **a label answered with case in one door and without it in the other** — the third bullet above.
  4. **a sentence with a hole in it, and a test that could not see it** — the closing was glued from a constant
     ending in a period plus `": answer…"`, so the model read `no more searches in this request.: answer…`, and the
     test compared the constant with itself. The texts a model reads are literals now, written once, in one piece.
  5. **two sources of truth about the fixtures, and the documented command destroyed them.** `README` and `AGENTS`
     told you to run `npm run fixtures`, which ran the 1.04 Python over `test/fixtures/` and rewrote 16 of the 20 fixture files;
     10 of the 120 tests then failed. The script is out of `package.json`, and `test/repo.test.ts` fails if a
     document starts telling you to run it again.
- **One variable names the memory a session works in.** `FRAMEPI_CONTEXT` says which context a session is in: one
  name, one concept. A value that already points (`p:…`) is taken as it is — which is what a replay passes — and
  `FB_PROJECT` is still read as the alias, so a round started before this resumes on the memory it started on. The
  bench's runner sets both.
- **The fixtures are frozen data; the TypeScript decides what behaviour is** (rule A12, `docs/REFERENCE-FROZEN.md`).
  A behaviour changed on purpose regenerates its fixture from the TypeScript port and the difference is reviewed;
  the Python that wrote the fixtures is no longer in the tree — it lives at the tag `reference-1.04`, which is what
  `tools/difffuzz-sweep.ts` checks against when the question is what 1.04 did.
- **A safety net before the cleanup, and the cleanup under it.** `tools/golden.ts` replays 22 recorded rounds —
  sessions from two bench packs and the replays of the two measured rounds — against a fake host, with no model and
  no network, the clock taken from the recorded timestamps: two passes agree byte for byte, and
  `golden/manifest.sha256` is what a later change is checked against (`docs/golden.md`). Coverage of the union of the
  suite and the gold reached 86,5% (the gate was 85%), and the lines neither had touched became six tests
  (`test/edges.test.ts`): a memory written by a newer framepi is refused with the direction named, a log line that
  cannot be read stays in the log and leaves `current`, a call cannot retire the world past its own ceiling, a frame
  that cannot be parsed says which one it was. Then the cleanup: the dead code out (a ledger method only tests
  called, two test-only accessors, four wrappers, an imported function nothing called, 32 exports nothing imported),
  the duplicated truths merged (the whitespace class the Python uses, the comparison order, the length of a day, the
  check sentences, the list of local tools, the label resolver), statements that were written at the call site moved
  onto the ledger and prepared once, and every number in the config table carrying a line that says what it bounds.
  The Python reference left the tree for the tag; the results left the repository root; the CI is written once.
  Each step in and out of that section left the gold byte for byte identical, which is the only claim about the
  cleanup worth making.

**The harness, too.** The bench's guard used to refuse a whole world because one invented name
appeared somewhere readable — "Lema" is a word in a corpus, and seven of ten worlds refused for
it while a watchdog relaunched the same refusal for fourteen hours. A file is now a copy when it
holds a **sentence** of the world, or **two** of its invented names as whole words within 300
characters of each other; one name alone is not a copy, and `bench/runner/smoke.sh` tests both
sides of that, in that order. The gold manifest is re-frozen at the version this release prints
(`docs/golden.md` says why that is the only thing allowed to move it). The smoke keeps its
directory when `SMOKE_KEEP=1` and refuses to start when a previous smoke still holds the port,
because calls going to a dead server's process look exactly like a code fault.


## 1.1.0 — 2026-12-02: the audit's fixes, and the user's own words

By semver this is a minor, not a patch: one bug changed what the memory
answers (the current request now beats the history), and the user gained
words of their own (`/framepi context`, `/framepi contexts`,
`/framepi move`, `framepi/config.json`). The protocol the model reads is
byte for byte the one 1.0.4 shipped.

**For whoever uses it.** Four things change, and none of them asks for a new habit:

- **A long session no longer loses the question.** The words you just typed are what bring the
  memory back. Before, the rarer words of an old conversation filled the 30 slots and the current
  request was dropped — the memory answered an earlier question instead of yours.
- **Who said it decides what it may change.** Your own words, the agent's own run and content it
  read on the web are told apart; a save that came from outside stays marked ⚠ and cannot
  overwrite what you confirmed. A global save stopped claiming it told someone new.
- **The end-of-task questions stopped asking for what was already saved.** A result recorded under
  a rule takes that rule out of the questions in the same reply, and a rule that was shown with a
  mistake is treated as in use until its result arrives.
- **New words, all of them yours:** `/framepi context`, `/framepi contexts` and `/framepi move`
  for keeping separate memories in one conversation, and `framepi/config.json` for the three
  switches. A memory left behind at an old path is named, never moved over your head.

The protocol the model reads and the two tool descriptions are unchanged, byte for byte, so the
prompt cache keeps working exactly as it did.

The audit's fifteen items came first, one commit each; the command surface took five more after
an RP run end to end (section 4). What changed was measured the same way every time: `npm test`,
`npx tsc --noEmit`, and `tools/difffuzz-sweep.ts` — the port against `reference/ref104.py` on
random scripts. Parts 1 and 2 left the reference alone: the port was the one that was wrong, and
ref104 still wins. Part 3 changed behaviour, so it changed the reference too, regenerated every
fixture from it, and wrote the change into `docs/FINDINGS.md`; the spec was amended where it
described the harness. None of this is called 1.05 — that name belongs to the next reference,
which changes the protocol.

### 1 — the port's own bugs

- **A search's own words come first among the terms.** `recall.ts` sorted the focus terms the
  other way round from `ref104.py:1140` (`t not in P`), so in a long session the rarer words of
  the history filled the 30 slots and the question's words were dropped. Y9 is ported from
  `testes104.py`; the difffuzz probes called `request_focus(q, [])`, with no trail, so the slots
  never filled and the fuzz could not see the bug — the fixture now carries a `history` built from
  the index's own terms, both sides read it, and the eight committed seeds were regenerated.
  120 seeds: no divergence; inverting the comparator diverges on 2 of the 8.
- **The origin decides `direct`; taint is a separate question.** `applyRun` set
  `gate.direct = !tainted`, so `run.origin` decided nothing: another extension's request saved
  memory as trusted, and in a tainted run what the user themselves said came back ⚠. §4.1 keeps
  them apart; the log is immutable, so only writes made from here on carry the right stamp.
- **Saving a result takes its rule out of rules in use.** `Recall.dropInUse` (§6.6) had no caller,
  so the reply that carried `result(parent=#1, …)` also read "check: #1 came up in this work …
  record result" — an order to save what was just saved. `applyRun` zeroes `l.came`, which only
  `recall()` cleared.
- **A rule shown with a mistake counts as in use.** `evoke`'s third return was dropped and
  `Recall.rulesOnError` had no caller, so the run ended without asking what fixed the thing the
  memory had just pointed at.
- **"now known to: no other context" announced nothing.** First fixed in the port by excluding
  `g`, which silenced the informative line as well — `difffuzz 1 301` seed 38 caught it. Fixed
  properly with the reference (F4): the line is said when there is something to say.
- **The stray-database warning survived nothing.** `/framepi` opens the memory, and opening
  creates it, so the `!exists` test was never true; it asks whether the log is empty now, and
  prints the `mv -f` lines for the files that exist, under "close pi first". No
  `/framepi adopt`: moving stays a thing a person does.

### 2 — the same behaviour, less of it

- `run.learned` comes from the ledger, which sets it when it writes a lesson, a result or a rule,
  instead of from a regex over the arguments: a note that merely says the word `trigger=` no
  longer closes the lesson check.
- One `HEAL` (exported from `memory.ts`), as the reference has one (ref104.py:443); the search
  still repeats the hint.
- `NESTING`, `FRAME_CHARS`, `SENTENCE_WORDS` and `editedPaths`' limit read the §8 table
  (`config.ts`) instead of repeating its numbers, and the two grammar errors say the number they
  mean.
- One `Index` per memory: `View` takes it instead of building one. The wired memory had two and
  the fuzz world had three, each relearning the same vocabulary on its own schedule.
- Dead code out: `Index.contentOverlap`, `Index.sameContent`, `Ledger.wrote`, `Memory.lastError`,
  two orphan docstrings above `move`. What stayed has a reason: `Ledger.externalNow` (the fuzz
  invariant), `Index.triggerOf` (tests), `CHECKPOINT_MESSAGE` (reads sessions written before this
  port), `Ledger.learned` (the one source above).

### 3 — new surface, so the reference and the spec changed with it

- **`<agentDir>/framepi/config.json`.** §7.8 named three switches and the port answered
  `readConfig(undefined)`: the screen listed options nobody could set. Read once when the
  extension opens; a file that is not JSON is the defaults plus a line naming the file and the
  reason. §7.8 and §8 amended.
- **`/framepi context` and `/framepi contexts`.** §3.6 gives contexts to the harness and the user
  and to nobody else; `set_context` had no door, so `in=` had nowhere second to write, `as=` had
  no other eyes, "known to" never fired and the protocol's `Contexts here:` line never printed. A
  label becomes `p:` + 16 hex of its sha256, the name shape §3.6 uses. F3.
- **A tree lives in one context (F1, closed).** Only the root moves — a branch answers
  `#76 hangs under #75: move #75, the tree goes whole`; `scope_of` reads the last version instead
  of the row that created the frame, so a frame that moved is in the new context to write, read
  and score; a branch is written where its parent lives now, and a branch coming home is not
  "parent in another scope". The same five functions in `ref104.py` (`exists`, `scope_of`, `move`,
  `_validate`, `_remember_one`), every fixture regenerated, `move.test.ts` rewritten to assert the
  opposite of what it pinned, and `fuzz.test.ts` changed from counting split trees per seed to
  asserting none: deleting the root rule alone brings the split back and the fuzz says so (seed
  99 step 36).
- **`/framepi move #n <context>`.** The other half of §3.6's door, which had to wait for the tree
  to be indivisible. The reply counts what came along: `#75 moved to cellar (+1 in the branch)`.

Measured at the end of all fifteen: 105/105 tests, `tsc --noEmit` clean, `reference/testes104.py`
128/128, 300 difffuzz seeds with no divergence against the amended reference, and the fuzz with no
split tree in any seed.

### 4 — four adjustments to the command surface, from one RP run

An RP end to end through the extension — two characters, a narrator, `in=`, `as=`, `move` — found
four rough edges in the two new commands. The rule in §3.6 did not change; what it says is now what
the commands do.

- `e0499bd` **a key the call does not write keeps the row's value.** `context this label=mestre` after
  `sees=g,maria writes=maria` left `sees=g writes=g`, and the `in=maria` typed next was refused: a
  rename had shut the door, silently. The default is the shape of a new row; `sees=` with nothing
  after it still seals.
- `70bf89c` **a label two contexts hold is refused** — `label maria is p:94ae…'s already`, and nothing
  written. `in=`/`as=` pick a context by label; with a duplicate the answer is whichever row SQLite
  meets first, so saves land in a context nobody named. A label that shadows a name (`g`) is the same
  trap.
- `5a0523f` **`move` takes `this`**, like `context` did — the one destination the user always knows was
  the one refused. One resolver now serves subject, destination and the three lists. It exposed a bug
  of the previous commit: a row created by `context this …` took `this` as its label, so the reply
  read `moved to this`.
- `d7d0871` **a reply that takes `g` out of `writes=` says so** —
  `note: g is not in writes — global saves from here are refused`. `writes=` replaces the whole list,
  which is §3.6 as written and stays; what was missing is that the save failing two seconds later
  reads as a bug to whoever typed the line.
- `7080611` **a word that points is not a label.** `label=this` and `label=g` were accepted; the
  second one made `byLabel` answer with the row that borrowed the word, so `in=["g"]` wrote into the
  narrator instead of the global scope. A label cannot be `this`, `g` or begin `p:` — the shapes §3.6
  uses to name a context. The tools keep their own guard (`writable()`, `scopes()`), which is why a
  typo in `in=`/`as=` invents nothing and needed no name check of its own.

Tests: 105 in the suite (105 before these five; every one of them is an assertion added with its
commit, and each was checked against the code of the commit before — for the last one, each of its
three clauses was taken out on its own and each failed its own assertion). `tsc` clean. The protocol and
the two tool descriptions are untouched — `git diff` on `src/pi/protocol.ts` over all of it is empty.

## 1.0.4 — the port, in TypeScript, as a Pi extension

The port of the framepi spec to TypeScript, as a Pi extension. The reference is a
Python implementation of the same spec (`reference/ref104.py` in the repository, not in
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

