# framebench

The one test that decides whether a version of framepi (or any memory for an agent) is better, worse or the same as
the last one. It is not shipped with the package; it lives here so every change is measured the same way.

**What it checks.** 16 dimensions of memory, 235 scored questions per world plus tool tasks, in conversations that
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
| A1 | learning by doing | tool tasks that fail, get fixed, and come back days later: is the fix used before failing again? and the exception case |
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

# the agent: the world's sessions lived turn by turn in Pi, then the questions. Four systems, the same agent, model,
# days and questions; only the memory differs (any model in Pi's models.json):
for s in framepi none bm25 full; do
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
```

**The systems** (`--system`):

| | memory | what it answers |
|---|---|---|
| `framepi` | the extension under test | — |
| `none` | nothing | what the model gets right alone |
| `bm25` | the raw log of past days (what was said, answered and run), the 8 entries most like each message | the memory any agent gets for free: the one to beat |
| `full` | the whole raw log of past days, at the start of every session | "what if it kept everything": the ceiling a memory approaches for less |

bm25 and full come in through the same channel as framepi's block (a hidden message before the user's), so the only
difference between runs is the memory. Every run keeps `log.jsonl`, the raw log, for reading.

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
place when it is ahead of `none` and of `bm25` and close to `full` at a fraction of its tokens.

**Is the new version no worse?** `compare` pairs two runs question by question (several worlds pool) and gives a verdict:
**PASS** when no dimension is worse with Holm-adjusted p < 0.05 and the overall does not drop more than the noise.
Measure the noise once per model: run the same version twice and compare it with itself; pass that number as `--noise`.
A version that also raises the cost (tokens per question or per turn) is not an improvement, whatever the score.

## Item controls, once per bench version and model

These check the questions, not a memory, so they skip the agent:
- **none** (`baseline none`) must stay near chance on everything that needs memory; an item it passes is a broken item.
- **oracle** (`baseline oracle`, the exact evidence in the prompt) is the reading ceiling; an item a model fails with
  its evidence in front of it is ambiguous, or measures the model and not the memory, and goes back to the generator.

## Changing the bench

The bench has its own version (`framebench-1`). Never change it to make a version of framepi pass. A change to the
generator or the scorer is a new bench version: run `selftest`, re-run the controls, and compare versions of framepi
only on the same bench version.
