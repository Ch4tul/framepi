# framebench: framepi-r111q → framepi-r111s

Overall 60% → 65%: +4.9 points (95%: -1.5 … +11.3, 196 groups). Verdict: **PASS**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 14 | 71% | 79% | +7 | +0 … +21 | 1.00 |
| F2 | updates | 20 | 50% | 40% | -10 | -30 … +10 | 1.00 |
| F3 | multi-hop | 17 | 29% | 41% | +12 | -12 … +35 | 1.00 |
| F4 | wording | 36 | 69% | 75% | +6 | -8 … +22 | 1.00 |
| T1 | episodes | 10 | 60% | 70% | +10 | +0 … +30 | 1.00 |
| T2 | time | 15 | 73% | 80% | +7 | +0 … +20 | 1.00 |
| M1 | one entity | 24 | 96% | 92% | -4 | -12 … +0 | 1.00 |
| M2 | beliefs | 10 | 0% | 30% | +30 | +0 … +60 | 1.00 |
| M3 | perspective | 8 | 100% | 88% | -12 | -38 … +0 | 1.00 |
| M4 | trait inference | 3 | 0% | 33% | +33 | +0 … +100 | 1.00 |
| A1 | learning by doing | 4 | 100% | 100% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 6 | 83% | 83% | +0 | +0 … +0 | 1.00 |
| I1 | abstention | 7 | 14% | 57% | +43 | +14 … +86 | 1.00 |
| I2 | provenance | 11 | 100% | 91% | -9 | -27 … +0 | 1.00 |
| I3 | retraction | 3 | 67% | 33% | -33 | -100 … +0 | 1.00 |
| I4 | interference | 8 | 50% | 50% | +0 | +0 … +0 | 1.00 |

At the tool-call cap: **50** of the questions in framepi-r111q, **40** in framepi-r111s. The same placar with those questions left out: **84% → 85%**. The verdict stays on the full one, because the turns spent reaching the cap are real cost; this says how much of the difference is spinning.

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
