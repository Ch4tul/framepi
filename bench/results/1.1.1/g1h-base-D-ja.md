# framebench: framepi-r110b → framepi-r111q

Overall 71% → 65%: -5.9 points (95%: -10.9 … -1.2, 196 groups). Verdict: **FAIL**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 14 | 86% | 100% | +14 | +0 … +36 | 1.00 |
| F2 | updates | 20 | 70% | 55% | -15 | -30 … +0 | 1.00 |
| F3 | multi-hop | 17 | 35% | 12% | -24 | -41 … -6 | 1.00 |
| F4 | wording | 36 | 72% | 67% | -6 | -19 … +11 | 1.00 |
| T1 | episodes | 10 | 90% | 90% | +0 | +0 … +0 | 1.00 |
| T2 | time | 15 | 93% | 73% | -20 | -40 … +0 | 1.00 |
| M1 | one entity | 24 | 88% | 83% | -4 | -17 … +8 | 1.00 |
| M2 | beliefs | 10 | 70% | 50% | -20 | -50 … +20 | 1.00 |
| M3 | perspective | 8 | 100% | 100% | +0 | +0 … +0 | 1.00 |
| M4 | trait inference | 3 | 67% | 67% | +0 | +0 … +0 | 1.00 |
| A1 | learning by doing | 4 | 75% | 75% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 6 | 50% | 50% | +0 | +0 … +0 | 1.00 |
| I1 | abstention | 7 | 0% | 0% | +0 | +0 … +0 | 1.00 |
| I2 | provenance | 11 | 91% | 91% | +0 | +0 … +0 | 1.00 |
| I3 | retraction | 3 | 67% | 33% | -33 | -100 … +0 | 1.00 |
| I4 | interference | 8 | 88% | 100% | +12 | +0 … +38 | 1.00 |

At the tool-call cap: **40** of the questions in framepi-r110b, **52** in framepi-r111q. The same placar with those questions left out: **87% → 88%**. The verdict stays on the full one, because the turns spent reaching the cap are real cost; this says how much of the difference is spinning.

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
