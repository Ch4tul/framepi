# framebench standings — reference: framepi-110

Worlds: B-pt. Model: avalon/qwen3.8-flash-next-avalon. Group accuracy (a group counts only when all its questions are right), pooled over the worlds.

| Dim | | framepi-110 (framepi) | framepi-111 (framepi) | q-none (none) | q-bm25 (bm25) | q-search (search) | q-full |
|---|---|---|---|---|---|---|---|
| F1 | detail | 93% | 79% | 7% ▼ | 71% | 100% | 0% |
| F2 | updates | 85% | 85% | 25% ▼ | 35% | 80% | 0% |
| F3 | multi-hop | 59% | 82% | 18% | 59% | 59% | 0% |
| F4 | wording | 83% | 94% | 25% ▼ | 50% ▼ | 83% | 0% |
| T1 | episodes | 80% | 90% | 50% | 70% | 80% | 0% |
| T2 | time | 93% | 93% | 20% ▼ | 60% | 100% | 0% |
| M1 | one entity | 96% | 92% | 21% ▼ | 75% | 96% | 0% |
| M2 | beliefs | 60% | 60% | 30% | 60% | 80% | 0% |
| M3 | perspective | 83% | 100% | 50% | 83% | 0% | 0% |
| M4 | trait inference | 38% | 25% | 12% | 0% | 0% | 0% |
| A1 | learning by doing | 87% | 93% | 73% | 87% | 73% | – |
| A2 | preferences | 80% | 80% | 10% | 50% | 60% | 0% |
| I1 | abstention | 90% | 90% | 40% | 70% | 80% | 0% |
| I2 | provenance | 100% | 91% | 82% | 100% | 100% | 0% |
| I3 | retraction | 62% | 62% | 12% | 88% | 88% | 0% |
| I4 | interference | 92% | 92% | 100% | 100% | 100% | 0% |
| **all** | mean of the dimensions | **80%** | **82%** | **36%** | **66%** | **74%** | **0%** |
| **core** | without M3 (framepi alone gets the characters set up): the score between systems | **80%** | **81%** | **35%** | **65%** | **79%** | **0%** |
| | confident wrong answers | 8% | 10% | 9% | 14% | 9% | 0% |
| | evidence in the other language | 79% | 86% | 21% | 49% | 67% | 0% |
| | tokens per question | 27.9k | 18.4k | 31.2k | 7.4k | 68.8k | – |
| | tokens per lived turn | 29.5k | 36.2k | 81.8k | 33.2k | 82.2k | – |
| | frames saved per turn | 2.06 | 2.09 | – | – | – | – |
| | saves refused | 6% | 5% | – | – | – | – |
| | messages stopped at the tool-call cap | **18** | **1** | **9** | **5** | **15** | 0 |
| **all but those** | the same placar with the capped questions left out: the verdict stays on the full one, the turns spent reaching the cap are real cost, this says how much of a difference is spinning | 86% | 82% | 37% | 67% | 78% | 0% |

▼ / ▲: framepi-110 is significantly better / worse than that system on the same questions (Holm-adjusted p < 0.05).

**framepi-110 against each**

- **level with framepi-111** (framepi): -2 points overall (95%: -7 … +3); 1.5× the tokens per question.
- **ahead of q-none** (none): +45 points overall (95%: +37 … +52); better in F1, F2, F4, T2, M1; 1.1× fewer tokens per question.
- **ahead of q-bm25** (bm25): +15 points overall (95%: +8 … +22); better in F4; 3.8× the tokens per question.
- **level with q-search** (search): +1 points overall (95%: -5 … +8); 2.5× fewer tokens per question.

A memory earns its place when it is ahead of none and of search (bm25 with a search tool), and close to full at a fraction of its tokens. Between different systems M3 is left out (core). Ahead or behind: the overall's 95% interval leaves zero and no dimension says the opposite (Holm); level: it does not.
