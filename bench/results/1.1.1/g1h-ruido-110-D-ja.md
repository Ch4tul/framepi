# framebench: framepi-r110 → framepi-r110b

Overall 71% → 71%: +0.7 points (95%: -4.2 … +5.9, 196 groups). Verdict: **INCONCLUSIVE**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 14 | 100% | 86% | -14 | -36 … +0 | 1.00 |
| F2 | updates | 20 | 70% | 70% | +0 | +0 … +0 | 1.00 |
| F3 | multi-hop | 17 | 29% | 35% | +6 | -12 … +24 | 1.00 |
| F4 | wording | 36 | 67% | 72% | +6 | -6 … +17 | 1.00 |
| T1 | episodes | 10 | 90% | 90% | +0 | +0 … +0 | 1.00 |
| T2 | time | 15 | 73% | 93% | +20 | +0 … +40 | 1.00 |
| M1 | one entity | 24 | 92% | 88% | -4 | -21 … +8 | 1.00 |
| M2 | beliefs | 10 | 50% | 70% | +20 | +0 … +50 | 1.00 |
| M3 | perspective | 8 | 100% | 100% | +0 | +0 … +0 | 1.00 |
| M4 | trait inference | 3 | 33% | 67% | +33 | +0 … +100 | 1.00 |
| A1 | learning by doing | 4 | 75% | 75% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 6 | 50% | 50% | +0 | +0 … +0 | 1.00 |
| I1 | abstention | 7 | 43% | 0% | -43 | -86 … -14 | 1.00 |
| I2 | provenance | 11 | 91% | 91% | +0 | +0 … +0 | 1.00 |
| I3 | retraction | 3 | 67% | 67% | +0 | +0 … +0 | 1.00 |
| I4 | interference | 8 | 100% | 88% | -12 | -38 … +0 | 1.00 |

At the tool-call cap: **42** of the questions in framepi-r110, **40** in framepi-r110b. The same placar with those questions left out: **90% → 87%**. The verdict stays on the full one, because the turns spent reaching the cap are real cost; this says how much of the difference is spinning.

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
