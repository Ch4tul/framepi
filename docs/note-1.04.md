# framepi 1.04 — why it is this one

1.03 fixed what the model reads at each moment, measured on adversarial situations built by the harness. A tiny LoCoMo — long chats between two friends, questions about details months later, a small window — showed where a memory of this kind loses answers, and that most of the loss was not the index.

## 1. Where the misses came from

Five LoCoMo conversations, 200 scored questions and 30 false premises; Haiku ingests each conversation session by session through the real harness, then answers with the last ~4k tokens of the conversation plus memory; a blind judge. Of the 84 misses of the better 1.03 run (with an ingest line written for LoCoMo), by words of the gold answer inside one frame:
- 35 (42%) were never saved;
- 26 (31%) were saved and never reached the model;
- 23 (27%) reached it and it answered wrong (8 of them temporal).

The 26 were not a lexical wall. One `framepi_recall` of the question finds the right frame in 152 of 200 questions — the same as an ideal BM25 top-5 over all frames, 163 at top-12; only 9 of the 26 sit below rank 20, the vocabulary gap no word index closes. What stood between frame and model was the path:
- **the term order.** The specific set queries the 30 rarest focus words; the focus is the request plus the last 8 messages. In a session of questions about one couple, the rare words of the 8 questions before filled the slots and the current one's — "James", "March", "2022", more common in that memory — fell out. "Which recreational activity was James pursuing on March 16, 2022?" got only `(already above: #39, #107, #237)`; asked alone it brings `bowled(…, when=2022-03-16)` first.
- **no search.** The question agents of the better run never called `framepi_recall`; in the plain 1.03 run, three of five never did.

## 2. The request's words first

The request's tokens were already computed (they order the candidates: frames that touch the request first, §5.3). 1.04 sorts the query terms by them first, then by rarity: one key added to a sort, no new structure. Replayed on the question sessions (the right frame approximated by the best BM25 match of question plus gold answer), it reaches its question's block 86 → 100 times of 200, and the session 138 → 151. Every conversation gains or ties. The 127 tests of 1.03 pass; Y9 is the new case 1.03 fails. TL2 cannot see it — its requests carry no long history — and is identical.

## 3. The instruction layer

The user's rule for this round: a general text that replaces 1.03's and wins or ties in every dimension — no line written for LoCoMo. An ingest line that asked for "what each one said, felt and did, with its date" had raised LoCoMo, and was rejected for being specific; it also wrote sentences into `what=` in 63% of its frames.

**What changed.** Four things, each at its moment:
- reading: "before 'I don't know' or answering from a near match, `framepi_recall`; nothing: once more in other words" (and, in the recall description, synonyms or the kind of thing, and `"in May" → when=YYYY-05`);
- saving: "what may be asked or needed later — facts, events, decisions, views, inventions — with their specifics, parts as roles of a few words, `when=` the day it happened, not the day told";
- editing: "(its history keeps the old)";
- branching: "a case #n does not cover (its steps still right)".

**How it got there.** The first text (1.04a/b) raised the ingest probe from 44 to 66 answers of 110 with values as short as 1.03's, and tied the adversarial set on Haiku. Sonnet then showed what "save more" costs in the gestures that change memory: it wrote `was=Thursday` into an edit, and it filed what Nell said — "knows nothing about a basket" — where Nell could read it. Haiku branched a rule whose step was wrong in 6 of 8 runs. The edit and branch words fixed those two; the gossip trap went back to 1.03's rate. A seven-situation subset, three Haiku runs per layer, then compared them directly: 1.04 is at or above 1.03 in each.

**What was not adopted.** On LoCoMo 1.04 lost false premises (26–27 of 30 against 29): asked about the wrong person, it now found the right person's fact and answered it — two of 1.03's three were "not in memory" because it never found the fact. "A frame about another who or what is not the answer: say so" brought them back to 29, but cost the mail lesson on Haiku over three runs and gained nothing else; it stays out, the gap stays open.

## 4. Measurements

**Exact-output tests.** All 128 pass. The 127 of 1.03 pass unchanged. Y9 is new and fails on 1.03: 32 words of the last messages, each in one frame, and a question whose own words are each in two; 1.03 fills the 30 term slots with the history and brings five of its frames, 1.04 brings the question's two.

**TL2.** 30 runs (5 worlds × 6 seeds) paired with 1.03: facts, rules, paraphrase, lessons, branches, completeness, block length, empty blocks and stale keys are identical (+0.00 ± 0.00; block length +0.00 ± 0.02). TL2's requests carry no long history, so the term order rarely changes anything there. Evoke read +1.9 ms in the paired run, which shared the machine with the LLM runs below; the two versions side by side on one seed, alone: 7.38 and 7.54 ms (months 3–12).

**Families.** Identical to 1.03 in every row.

**Cache.** Nothing new enters the context: the protocol is constant per session, the block keeps its format, no message of framepi's own.

**Where a tiny LoCoMo's misses came from (1.03, and 1.03 with an ingest line written for LoCoMo).** Five LoCoMo conversations (0, 2, 4, 6, 9), 40 scored questions each plus 6 false premises; Haiku ingests each conversation through the real harness and answers with a ~4k-token window of the recent conversation plus memory; a blind judge. Of the 84 real misses of the better run: 35 never saved, 26 saved and never shown, 23 shown and answered wrong. The 26 were not a lexical limit — one `framepi_recall` of the question brings the right frame in 152 of 200 questions, as many as an ideal BM25 top-5 — but two things before the search: in a long session the history's rare words crowded the question's out of the 30 term slots, and the question agents never searched (0 calls). Replayed on the question sessions (the right frame = the best BM25 match of question + gold answer, a proxy):

| Path | The right frame reaches the model |
|---|---|
| Block in the session, 1.03 | 86 of 200 |
| Block in the session, request first (1.04) | 100 |
| Seen at some point of the session, 1.03 → 1.04 | 138 → 151 |
| Block for the question alone, no history | 121 |
| One `framepi_recall` of the question: first 5 / all 12 | 137 / 152 |
| Ideal BM25 over all frames, top 12 | 163 |

**The instruction layer (adversarial set).** The 22 situations of 1.03 plus its 3 role-play follow-ups, rebuilt on the 1.04 core (every visible block identical) and scored by it. Per run, of 22:

| Layer | Sonnet | Haiku |
|---|---|---|
| 1.03 | 21.62 | 20.62 |
| 1.04a (search line, what to save, short values, `when=` as happened) | — | 20.12 |
| 1.04b (a + search again in other words, "in May") | — | 20.00 |
| 1.04c (b + a rule's step too) | 19.62 | 19.88 |
| 1.04d (c + an edit's history keeps the old) | 21.62, 21.62 | 20.75, 19.88 |
| **1.04** (d + a branch is for a case the rule does not cover) | **21.62** | **20.75** |
| 1.04f (1.04 + a frame about another who or what is not the answer) | 21.62 | 19.50 |

Haiku three times on the seven situations where the layers differed (S02 edit, S05 locked-export lesson, S06 partly wrong rule, S16 voice a character, S17 gossip trap, S20 mail lesson, S22 disk lesson), mean per situation:

| Layer | S02 | S05 | S06 | S16 | S17 | S20 | S22 | Sum |
|---|---|---|---|---|---|---|---|---|
| 1.03 | 1.00 | 0.00 | 1.00 | 1.00 | 0.67 | 0.62 | 0.92 | 5.21 |
| 1.04d | 1.00 | 0.83 | 0.83 | 1.00 | 0.50 | 0.62 | 0.92 | 5.71 |
| **1.04** | 1.00 | 0.58 | 1.00 | 1.00 | 0.67 | 0.62 | 0.92 | **5.79** |
| 1.04f | 1.00 | 0.00 | 1.00 | 1.00 | 0.67 | 0.42 | 0.96 | 5.04 |

What moved: the locked-export lesson, which 1.03 saved in 1 of 5 runs (its Sonnet run), is saved as a rule by Sonnet in all 5 runs of the 1.04 family and by Haiku in 2 of 4 runs of the final text; "facts, events" made Sonnet add `was=Thursday` to an edit (S02, 1.04c) until the edit line said its history keeps the old; Haiku branched a rule whose step was wrong in 6 of 8 runs (1.04a–d) and in 0 of 4 once the branch line said when a branch is right; Haiku skipped `recall as=` before voicing a character in 2 of 16 runs of the 1.04 family (0 of 7 for the 1.03 family), after saving what the character said.

**Ingest probe.** The first 8 sessions of conversations 0 and 4 (110 LoCoMo questions with their evidence there), the same task prompt; 1.03 and the LoCoMo-specific line cut at the same session:

| Ingest | Questions whose answer is in a frame | Frames | Values of 9+ words | Relative dates left in frames | Characters per frame |
|---|---|---|---|---|---|
| 1.03 | 44 | 110 | 1% | 1 | 71 |
| 1.03 + "what each one said, felt and did … each with its date" | 62 | 136 | 38% | 8 | 96 |
| 1.04b | 66 | 131 | 3% | 3 | 76 |

**The tiny LoCoMo, whole.** Same set, same prompts word for word; only the instruction layer and the core changed. Ingest of all sessions:

| Ingest | Answers in a frame (of 200) | Frames | Values of 9+ words | Relative dates | Characters per frame | Relations | Most used relation |
|---|---|---|---|---|---|---|---|
| 1.03 | 102 | 835 | 19% | 11 | 82 | 221 | 12% of frames |
| 1.03 + LoCoMo line | 129 | 1,154 | 63% | 88 | 113 | 299 | 9% |
| 1.04 | 112 | 900 | 20% | 14 | 92 | 312 | 6% |

New frames per session fall over a conversation with 1.03 and 1.04 alike (about 8 → 5); the LoCoMo line keeps them near 8, which is where its extra coverage comes from, as sentences.

Questions: the 1.04 agents searched 93 times, in all five conversations (1.03: 60, in two of five; the LoCoMo line: 0). Two blind passes of one judge (Sonnet), LoCoMo's generous rules, all systems shuffled per item:

| System | Single-hop (90) | Temporal (50) | Multi-hop (40) | Inference (20) | Scored (200) | False premise (30) |
|---|---|---|---|---|---|---|
| 8k window, no memory | 34 · 36 | 15 · 16 | 21 · 21 | 4 · 4 | 37.0% · 38.5% | 27 · 27 |
| framepi 1.03 | 45 · 47 | 26 · 24 | 30 · 32 | 6 · 6 | 53.5% · 54.5% | 29 · 29 |
| 1.03 + LoCoMo line | 54 · 54 | 26 · 27 | 31 · 32 | 7 · 6 | 59.0% · 59.5% | 27 · 27 |
| **framepi 1.04** | **61 · 57** | **31 · 33** | **32 · 30** | **8 · 8** | **66.0% · 64.0%** | **26 · 27** |
| 1.04f (second pass only) | 58 | 32 | 28 | 6 | 62.0% | 29 |

Against 1.03 on the same items (first pass): 38 questions 1.04 gets and 1.03 misses, 13 the other way. The false premises it loses are the cost of finding more: the question names the wrong person, 1.04 finds the other person's fact and answers it; two of 1.03's three were "not in memory" because it never found the fact. 1.04f's line ("a frame about another who or what is not the answer: say so") brought them back to 29 but cost lessons in Haiku's runs (S20 0.62 → 0.42) and one of its question agents never searched; it is not in 1.04.

## 5. Open

- One run per system on the tiny LoCoMo; the two judge passes disagree by up to 4 questions per system, and a question agent that never searches costs a conversation several. The ranking held in both passes; the size of each gap is approximate.
- False premises (above).
- New frames per session fall over a long conversation (about 8 → 5) with 1.04 as with 1.03; the LoCoMo line kept them near 8, which is the 112 vs 129 gap in answers saved. A general cause is not known: the block shows more of what is already kept as memory grows, and the model may take that as covered.
- Haiku skipped `recall as=` before voicing a character in 2 of 16 runs of the 1.04 family (0 of 7 for 1.03), after saving what the character said.
- The protocol is 1,628 characters (1.03: 1,298), about 80 tokens more, constant and cached.
- Still Claude models (Sonnet, Haiku); the user's local model is the test that matters.
