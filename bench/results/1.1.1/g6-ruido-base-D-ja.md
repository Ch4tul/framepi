# framebench: framepi-r111q → framepi-r111q2

Overall 65% → 63%: -2.7 points (95%: -10.6 … +4.7, 196 groups). Verdict: **INCONCLUSIVE**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 14 | 100% | 100% | +0 | +0 … +0 | 1.00 |
| F2 | updates | 20 | 55% | 65% | +10 | +0 … +25 | 1.00 |
| F3 | multi-hop | 17 | 12% | 35% | +24 | +6 … +47 | 1.00 |
| F4 | wording | 36 | 67% | 64% | -3 | -14 … +8 | 1.00 |
| T1 | episodes | 10 | 90% | 90% | +0 | +0 … +0 | 1.00 |
| T2 | time | 15 | 73% | 80% | +7 | -13 … +27 | 1.00 |
| M1 | one entity | 24 | 83% | 92% | +8 | +0 … +21 | 1.00 |
| M2 | beliefs | 10 | 50% | 40% | -10 | -30 … +0 | 1.00 |
| M3 | perspective | 8 | 100% | 88% | -12 | -38 … +0 | 1.00 |
| M4 | trait inference | 3 | 67% | 0% | -67 | -100 … +0 | 1.00 |
| A1 | learning by doing | 4 | 75% | 75% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 6 | 50% | 50% | +0 | -50 … +50 | 1.00 |
| I1 | abstention | 7 | 0% | 0% | +0 | +0 … +0 | 1.00 |
| I2 | provenance | 11 | 91% | 91% | +0 | +0 … +0 | 1.00 |
| I3 | retraction | 3 | 33% | 33% | +0 | -100 … +100 | 1.00 |
| I4 | interference | 8 | 100% | 100% | +0 | +0 … +0 | 1.00 |

At the tool-call cap: **52** of the questions in framepi-r111q, **45** in framepi-r111q2. The same placar with those questions left out: **88% → 85%**. The verdict stays on the full one, because the turns spent reaching the cap are real cost; this says how much of the difference is spinning.

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
