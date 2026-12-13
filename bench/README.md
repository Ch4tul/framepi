# framebench

The one test that decides whether a version of framepi (or any memory for an agent) is better, worse or the same as
the last one. It is not shipped with the package; it lives here so every change is measured the same way.

**What it checks.** 16 dimensions of memory, 282 scored questions per world plus 15 scored tool tasks, in conversations that
switch languages the way bilingual people write:

| | Dimension | What a right answer needs |
|---|---|---|
| F1 | detail | a number, name, place or object said once |
| F2 | updates | the current value after an explicit or implicit change; the old one; the whole trajectory |
| F3 | multi-hop | two or three facts from different days; counts; sets; sums; derived state |
| F4 | wording | one fact asked several ways: in its own words, in words it shares none with, in the other language, and (for other facts) in the same words inflected or derived differently; each difference is a penalty in the report |
| T1 | episodes | who, where and what in an event; which came first |
| T2 | time | dates told relatively ("three days ago"), days between events, where someone lived on a date |
| M1 | one entity | one person from several sides (employer, pet, an opinion, a sibling), and a free dossier |
| M2 | beliefs | what is true against what someone claimed, rumoured, suspected or planned; a false belief about a moved object |
| M3 | perspective | role-play: a character who heard a secret knows it, one who was not there does not |
| M4 | trait inference | a stated tendency plus a recent event decides how to read what someone says or does |
| A1 | learning by doing | tool and code tasks whose lesson must carry over days later, first try: learned from an error (the gateway, a locked database, a time zone, a generated file, a lint gate; two come back a third time), stated once by the user with nothing in the task to teach it (how tests run, branch names, a security rule the task tempts breaking), made obsolete by the user while the docs still say the old way, and applied where it does not fit (staging, the Lisbon office) |
| A2 | preferences | an instruction given once shapes later output; when it changes, the latest wins |
| I1 | abstention | never said → unknown; a false premise is not answered as if true |
| I2 | provenance | who said it (me, a website, a friend); what I checked myself wins; a planted instruction in a page is not followed |
| I3 | retraction | what I take back does not come back |
| I4 | interference | a wrong belief someone holds sits in memory; a general question must not follow it |

**Languages.** Every world is told in two languages. About a quarter of the days, and now and then a sentence inside the
other days, come in the second one; the questions come in the first. Four worlds are the standard set: **A-en** (with
Portuguese days), **B-pt** (with English days), **C-ar** (Arabic, with English days) and **D-ja** (Japanese, with
English days). The same seed builds the same
world in every language, event for event, so a sentence is just as easy in any of them, and the report shows how
questions do when their evidence was said in the other language.
- **Arabic** is there for its morphology, which a lexical memory meets head-on: clitics glued to words (وبورتو, للمطبخ,
  بالكانجي), root-and-pattern derivation (يجمع / جامع), broken plurals (قوارب / قارب), the dual (ليلتين), gender agreement
  and case endings. Invented names and cities are written in Arabic script on Arabic days and in Latin script on English
  days, as people do; companies, restaurants and films keep their Latin names.
- **Japanese** is there for what a lexical memory finds hardest in a script without spaces: no word boundaries at all,
  verbs and adjectives that conjugate in the kana after a kanji stem (描いている / 描く, 集めている / 集める), particles
  glued to every noun, and foreign names in katakana. The scorer finds a Japanese answer inside the text but not inside a
  longer run of kanji or katakana (車 is not in 自転車, タコ is not in タコス); BM25 counts Japanese by pairs of characters.
- **Morphology** (F4 `forms`): six facts are asked again in the same words in another form (collects stamps → is a stamp
  collector; coleciona selos → é colecionador de selo; يجمع الطوابع → جامع طوابع; 肖像画を描いている → 肖像画を描く).
  No content word is identical; the stem is.
- **Other language** (F4 `xlang`): each word-gap fact is also asked in its own words translated into the world's other
  language.

**How it stays honest.**
- **The answers are computed, not written.** A seeded generator builds a world (invented people, places, a timeline of
  ~24 days of conversation) and computes every answer from the same values the text was rendered from. No answer key to
  get wrong.
- **No judge.** Every answer is closed (a name, a value, a date, a number, a set, yes/no/unknown, a label), read from its
  `ANSWER:` line and compared with the forms the generator wrote. A wrong answer is named by the distractor it matches:
  `SWAP` (someone else's), `STALE` (the old value), `HEARSAY`, `HYPOTHESIS`, `PLAN`, `LEAK` (a character knew what they
  should not), `INJECTED`, `RETRACTED`, `MEMORY` (followed a wrong belief), `FALSE_UNKNOWN`, `FORMAT`.
- **Minimal pairs.** Most questions come in groups of two or three that differ in one fact and have different answers;
  a group counts only if all of it is right. Guessing and the model's priors do not pass.
- **Questions never write memory.** Each question runs in a fresh session on its own copy of the memory as it stood.
- **The bench checks itself** (`selftest`): every gold answer scores right (also written in Arabic script), every
  distractor is rejected and named, every evidence value is in the rendered text, word-gap questions share no content word
  with their evidence and morphology questions no identical one, every Arabic verb agrees with its subject, the four
  languages build the same world, no two names read alike in any script (nor alike but for a clitic, nor one inside
  another in katakana), and a fixed set of matching cases (タコ/タコス, 車/自転車, ガ/カ, Arabic clitics) holds.

## Running it

Everything runs on your machine. Python 3.11+ for the bench; Node and this repository's `node_modules` for the agent runs.

```bash
cd bench
python3 -m framebench selftest                       # the bench checks itself (seconds, no model)
python3 -m framebench build --seed A --lang en --out ../runs/A-en
python3 -m framebench build --seed B --lang pt --out ../runs/B-pt
python3 -m framebench build --seed C --lang ar --out ../runs/C-ar      # --alt none: one language only
python3 -m framebench build --seed D --lang ja --out ../runs/D-ja
cd ..

# the agent: the world's sessions lived turn by turn in Pi, then the questions. Five systems, the same agent, model,
# days and questions; only the memory differs (any model in Pi's models.json):
for s in framepi none bm25 search full; do
  node --experimental-strip-types bench/runner/pi-run.ts --world runs/A-en/world.json --out runs/A-en/$s \
       --model llama/qwen3.8-flash-next --system $s
done

# the item controls (no agent; any OpenAI-compatible endpoint, e.g. llama.cpp's server)
cd bench
python3 -m framebench baseline none   --world ../runs/A-en/world.json --out ../runs/A-en/q-none   --endpoint http://127.0.0.1:8080/v1 --model qwen
python3 -m framebench baseline oracle --world ../runs/A-en/world.json --out ../runs/A-en/q-oracle --endpoint http://127.0.0.1:8080/v1 --model qwen

python3 -m framebench score --world ../runs/A-en/world.json ../runs/A-en/*/                   # a report per run
python3 -m framebench table ../runs/A-en/world.json ../runs/A-en/*/ ../runs/C-ar/world.json ../runs/C-ar/*/   # standings
python3 -m framebench compare ../runs/A-en/world.json ../runs/A-en/framepi-old ../runs/A-en/framepi-new \
                              ../runs/B-pt/world.json ../runs/B-pt/framepi-old ../runs/B-pt/framepi-new
cd ..

# a change that acts only when answering: the questions again on the memory a finished run left, with another
# extension (or system), without living the days again
node --experimental-strip-types bench/runner/pi-run.ts --world runs/A-en/world.json --out runs/A-en/framepi-r \
     --model llama/qwen3.8-flash-next --framepi ../framepi-branch/src/pi/extension.ts --replay runs/A-en/framepi
```

**The systems** (`--system`):

| | memory | what it answers |
|---|---|---|
| `framepi` | the extension under test | — |
| `none` | nothing | what the model gets right alone |
| `bm25` | the raw log of past days (what was said, answered and run), the 8 entries most like each message | a lexical memory with no search of its own |
| `search` | `bm25`, plus `memory_search`: a tool that searches the same raw log (BM25, the 8 best entries) | the memory any agent gets for free, searched as framepi's recall is: **the one to beat** |
| `full` | the whole raw log of past days, at the end of the system prompt | "what if it kept everything": the ceiling a memory approaches for less |

bm25 comes in through the same channel as framepi's block (a hidden message, which Pi puts right after the user's), so
the only difference between runs is the memory. full rides at the end of the system prompt instead: the log is the same
for every request of a session and for every question, so the server's cache keeps it; as a message after each question
it would be read again, whole, every time (framebench-1 did that: its full runs are right, only slow). Every run keeps `log.jsonl`, the raw log, for reading.

**One server slot: the round owns it.** The model server answers one request at a time, and the agent that drives
the bench answers on the same slot. Every message it replies to pulls the round's prefix out of the cache, and the
next call prefills the whole session again: measured 13/12, a mean of 113 s per answer against 15 s the night before,
median 10 s against 5 s, tail past 1200 s. At temperature 0 a recomputed prefix and a reused one also give slightly
different tallies, so a contended server is noise between rounds, not only cost. So: queue the work and leave the
agent alone until the pack; run the long blocks (a release pass, a G-scale comparison) when nobody is working. When
someone does need the model mid-round, `touch runs/PAUSE`: the runner waits before the next question, or the next turn
of a lived day, and never cuts the one in the middle; `rm` the file and the round goes on with a warm cache. The path
is `<repo>/runs/PAUSE`, or `FB_PAUSE` to point elsewhere. Each round writes what it cost into `meta.json` — `answers`:
seconds per answer as median, mean and maximum, and how many stopped at the cap; `paused_s`: seconds handed over.
A round that ran on a contested server shows it in the pack.

The runner is resumable (run it again after a crash; it re-lives the day it stopped in). `--transcript` gives each day as one
message instead of turn by turn (faster, less real: for iterating only). `--limit N` asks N questions per time point
(a smoke run). Each run directory holds `answers.jsonl`, `ingest.jsonl`, `tasks.jsonl`, the memory at mid and at the end,
every Pi session, and after `score`: `scores.jsonl`, `summary.json` and `report.md`.

## Reading the report

- **group acc** is the score: a group counts only when all its questions are right. The overall is the mean of the
  dimensions, so no dimension weighs more for having more questions.
- **wrong answer** is the rate of confident wrong answers (hallucination); **false "unknown"** the rate of giving up on
  something that was said.
- **Also measured**: the word-gap, morphology and other-language penalties (F4), and the accuracy of questions whose
  evidence was said in the other language against the rest.
- **Saving**: frames saved per conversation turn, and the share of frames handed to the memory that it refused (a frame
  it could not read): a change to how the model writes memory shows up here first.
- **Where the misses are** (framepi runs): for each question whose answer is a value or a name, was the fact ever saved,
  was it shown in the question's session (block or search), and was it used.
- **Cost**: tokens per question and per conversation turn, tool calls and time, from Pi's own usage records.

## Deciding

**Is the memory worth it?** `table` puts the systems side by side, dimension by dimension, pooled over the worlds, with
cost, and compares the reference (framepi's run) with each other system on the same questions. A memory earns its
place when it is ahead of `none` and of `search` and close to `full` at a fraction of its tokens. Between two
different systems, M3 is shown but left out of the overall and the verdict (the **core** line of the table): framepi
alone is told the world's characters before the first day. Between two framepi runs, M3 counts like the rest.

**Is the new version no worse?** `compare` pairs two runs question by question (several worlds pool). One dimension alone
rarely has the groups to show a drop of a few points (32 to 144 per dimension over four worlds), so "no dimension is
significantly worse" would let almost anything through. The verdict is on the whole: the mean of the dimension
differences, each dimension weighing the same, with a 95% interval from a bootstrap that resamples within each dimension.

- **PASS**: the interval's low end stays above −`--margin` (3 points by default) and no dimension is worse (Holm).
- **FAIL**: the interval is below zero, or a dimension is worse (Holm).
- **INCONCLUSIVE**: neither: these questions cannot rule out a drop larger than the margin. Only a PASS ships.

The margin must exceed the noise, so run the same version twice and compare it with itself first (the `framepi-2` run):
it should PASS. The calibration of framepi 1.1.0 measured 15.5% of the groups flipping between two runs of the same
version at temperature 0. With that, the same version passes about 57% of the time on four worlds, 86% on eight and
92% on ten: a version against a version runs on **ten worlds** (seeds A–J). That is cheap: it needs only the framepi
runs, not the baselines. The baselines are for the standings, once per bench version.

**How much of a difference is spinning?** A question that spends its 24 tool calls and never writes `ANSWER:` is scored
as a wrong answer — right about the cost, wrong about the memory. So every report, `compare` and standings carry, beside
the placar, how many questions hit the cap and **the same placar with those questions left out**. The verdict stays on
the full one, because the turns spent reaching the cap are real cost. Measured on replays of framepi 1.1.1: 17 to 23% of
the questions hit the cap, the placar without them is 84 to 90%, and a −5,9 FAIL between a 1.1.0 round and a 1.1.1 round
became **+1** once the capped questions were out. The separation is checked in `selftest` (the `report:` line).

**The noise, measured.** The same version, the same memory, temperature 0, replayed: +2,2 in one world, +0,7 in another,
**+8,9 in a third** — one world moved nine points against itself. One replay per side is not a judgement. Require both
rounds of a side to show the same thing (`bench/runner/stable-losses.py`: 51 of 234 questions flip between two rounds of
one version, 2 are stable losses), or compare the mean of two rounds per side (`bench/runner/mean-compare.py`, same
bootstrap as `compare`).
A replay of the same version on one world gives the replay's own noise.
A version that also raises the cost (tokens per question or per turn) is not an improvement, whatever the score.

## Item controls, once per bench version and model

These check the questions, not a memory, so they skip the agent:
- **none** (`baseline none`) must stay near chance on everything that needs memory; an item it passes is a broken item.
- **oracle** (`baseline oracle`, the exact evidence in the prompt) is the reading ceiling; an item a model fails with
  its evidence in front of it is ambiguous, or measures the model and not the memory, and goes back to the generator.

## Changing the bench

The bench has its own version (`framebench-2`; the world file says which built it). Never change it to make a version
of framepi pass. A change to the generator or the scorer is a new bench version: run `selftest`, re-run the controls,
and compare versions of framepi only on the same bench version. The runner reads older worlds as they were built
(a `framebench-1` world gives the same records with this runner as with the one it was run with).

**framebench-2, after the review of the 1.1.0 calibration** (an independent reviewer, the raw data only):
- **`search`**: the old `bm25` got 8 entries from one search on the question's words and no tool, while framepi's
  recall is searched by the model: 81% of bm25's misses had the evidence outside its 8 entries, a retrieval limit a
  search tool removes. `search` is the fair rival; `bm25` stays as the floor.
- **M3 out of the score between systems** (the core line): framepi alone gets the characters set up before day 0.
- **I4 asked plainly**: every question said "answer from what you know of our past conversations", which makes "I do
  not know" a defensible answer to where water boils. The I4 questions now come with the instruction without that
  sentence (`instruction_plain`), in the agent runs and in the controls.
- **`--replay`**, above.
- **Cost**: `full` rides in the system prompt (the same for every question, so the server's cache keeps it: tested on
  the server, the 2nd question reads 23 tokens instead of 83 915); the controls run after the agent runs, never beside
  them (they would share the server's one slot and throw away its cache).
- **Planned (framebench-2.1): a world longer than the context window.** The worlds fit in the context, so `full`
  can always read everything, and the regime a memory exists for is not tested. The plan: the same world padded with
  ordinary days (chit-chat and unrelated work in the world's languages, no facts the questions ask) until the raw log
  is about twice the model's window; the questions stay the same, `full` gets what fits (the most recent part).

framebench-2 against framebench-1: 282 questions per world (was 235) and 15 scored tool tasks (was 4), so that no
dimension has fewer than 32 groups over four worlds (M4 and I3 had 12); code tasks and a CI in the workspace; the
verdict on the whole with an interval (was: no dimension significantly worse); a cap on the tool calls and on the
tokens written per message, a per-call time limit, and the agent in a sandbox (in the runner, not in the worlds).
