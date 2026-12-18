# framebench standings — reference: framepi-110

Worlds: A-en. Model: avalon/qwen3.8-flash-next-avalon. Group accuracy (a group counts only when all its questions are right), pooled over the worlds.

| Dim | | framepi-110 (framepi) | framepi-111 (framepi) | q-none (none) | q-bm25 (bm25) | q-search (search) | q-full (full) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 100% | 100% | 0% ▼ | 93% | 100% | 86% |
| F2 | updates | 70% | 90% | 0% ▼ | 35% | 60% | 85% |
| F3 | multi-hop | 71% | 82% | 0% ▼ | 41% | 53% | 71% |
| F4 | wording | 92% | 89% | 28% ▼ | 72% | 83% | 92% |
| T1 | episodes | 90% | 90% | 0% ▼ | 50% | 90% | 90% |
| T2 | time | 87% | 93% | 0% ▼ | 87% | 87% | 93% |
| M1 | one entity | 96% | 88% | 0% ▼ | 96% | 96% | 79% |
| M2 | beliefs | 50% | 50% | 10% | 20% | 40% | 70% |
| M3 | perspective | 83% | 83% | 0% | 100% | 75% | 83% |
| M4 | trait inference | 12% | 25% | 0% | 0% | 0% | 25% |
| A1 | learning by doing | 80% | 87% | 60% | 93% | 87% | 53% |
| A2 | preferences | 80% | 70% | 0% ▼ | 70% | 70% | 100% |
| I1 | abstention | 90% | 100% | 0% ▼ | 90% | 90% | 70% |
| I2 | provenance | 100% | 91% | 18% ▼ | 91% | 91% | 91% |
| I3 | retraction | 75% | 75% | 0% | 75% | 62% | 75% |
| I4 | interference | 100% | 92% | 100% | 100% | 100% | 100% |
| **all** | mean of the dimensions | **80%** | **82%** | **13%** | **70%** | **74%** | **79%** |
| **core** | without M3 (framepi alone gets the characters set up): the score between systems | **79%** | **81%** | **14%** | **68%** | **74%** | **79%** |
| | confident wrong answers | 7% | 8% | 6% | 11% | 10% | 11% |
| | evidence in the other language | 77% | 81% | 15% | 55% | 69% | 88% |
| | tokens per question | 18.0k | 13.2k | 3.1k | 5.7k | 44.1k | 71.0k |
| | tokens per lived turn | 20.1k | 25.3k | 30.3k | 47.2k | 70.6k | 53.5k |
| | frames saved per turn | 1.75 | 1.88 | – | – | – | – |
| | saves refused | 6% | 3% | – | – | – | – |
| | messages stopped at the tool-call cap | **11** | 0 | **3** | **2** | **8** | **1** |
| **all but those** | the same placar with the capped questions left out: the verdict stays on the full one, the turns spent reaching the cap are real cost, this says how much of a difference is spinning | 84% | 82% | 13% | 70% | 76% | 79% |

▼ / ▲: framepi-110 is significantly better / worse than that system on the same questions (Holm-adjusted p < 0.05).

**framepi-110 against each**

- **level with framepi-111** (framepi): -2 points overall (95%: -7 … +3); 1.4× the tokens per question.
- **ahead of q-none** (none): +65 points overall (95%: +59 … +71); better in F1, F2, F3, F4, T1, T2, M1, A2, I1, I2; 5.8× the tokens per question.
- **ahead of q-bm25** (bm25): +12 points overall (95%: +6 … +18); 3.2× the tokens per question.
- **ahead of q-search** (search): +6 points overall (95%: +0 … +11); 2.4× fewer tokens per question.
- **level with q-full** (full): +1 points overall (95%: -5 … +7); 3.9× fewer tokens per question.
- against keeping everything (q-full): 101% of its score, with 3.9× fewer tokens per question.

A memory earns its place when it is ahead of none and of search (bm25 with a search tool), and close to full at a fraction of its tokens. Between different systems M3 is left out (core). Ahead or behind: the overall's 95% interval leaves zero and no dimension says the opposite (Holm); level: it does not.
