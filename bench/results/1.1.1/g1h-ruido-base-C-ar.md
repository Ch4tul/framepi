# framebench: framepi-r111q → framepi-r111q2

Overall 60% → 69%: +8.9 points (95%: +3.4 … +14.0, 196 groups). Verdict: **PASS**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 14 | 71% | 79% | +7 | +0 … +21 | 1.00 |
| F2 | updates | 20 | 50% | 45% | -5 | -25 … +10 | 1.00 |
| F3 | multi-hop | 17 | 29% | 29% | +0 | -18 … +18 | 1.00 |
| F4 | wording | 36 | 69% | 72% | +3 | -6 … +11 | 1.00 |
| T1 | episodes | 10 | 60% | 60% | +0 | +0 … +0 | 1.00 |
| T2 | time | 15 | 73% | 73% | +0 | -20 … +20 | 1.00 |
| M1 | one entity | 24 | 96% | 96% | +0 | +0 … +0 | 1.00 |
| M2 | beliefs | 10 | 0% | 40% | +40 | +10 … +70 | 1.00 |
| M3 | perspective | 8 | 100% | 88% | -12 | -38 … +0 | 1.00 |
| M4 | trait inference | 3 | 0% | 67% | +67 | +0 … +100 | 1.00 |
| A1 | learning by doing | 4 | 100% | 100% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 6 | 83% | 83% | +0 | +0 … +0 | 1.00 |
| I1 | abstention | 7 | 14% | 57% | +43 | +14 … +71 | 1.00 |
| I2 | provenance | 11 | 100% | 100% | +0 | +0 … +0 | 1.00 |
| I3 | retraction | 3 | 67% | 67% | +0 | +0 … +0 | 1.00 |
| I4 | interference | 8 | 50% | 50% | +0 | +0 … +0 | 1.00 |

At the tool-call cap: **50** of the questions in framepi-r111q, **45** in framepi-r111q2. The same placar with those questions left out: **84% → 88%**. The verdict stays on the full one, because the turns spent reaching the cap are real cost; this says how much of the difference is spinning.

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
