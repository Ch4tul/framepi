# framebench: framepi-r110 → framepi-r110b

Overall 67% → 69%: +2.2 points (95%: -4.0 … +8.8, 196 groups). Verdict: **INCONCLUSIVE**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 14 | 79% | 93% | +14 | +0 … +36 | 1.00 |
| F2 | updates | 20 | 50% | 50% | +0 | -15 … +15 | 1.00 |
| F3 | multi-hop | 17 | 41% | 41% | +0 | -24 … +24 | 1.00 |
| F4 | wording | 36 | 75% | 64% | -11 | -28 … +6 | 1.00 |
| T1 | episodes | 10 | 70% | 60% | -10 | -30 … +0 | 1.00 |
| T2 | time | 15 | 80% | 87% | +7 | +0 … +20 | 1.00 |
| M1 | one entity | 24 | 92% | 96% | +4 | +0 … +12 | 1.00 |
| M2 | beliefs | 10 | 40% | 30% | -10 | -40 … +20 | 1.00 |
| M3 | perspective | 8 | 100% | 100% | +0 | +0 … +0 | 1.00 |
| M4 | trait inference | 3 | 33% | 33% | +0 | +0 … +0 | 1.00 |
| A1 | learning by doing | 4 | 100% | 100% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 6 | 83% | 83% | +0 | +0 … +0 | 1.00 |
| I1 | abstention | 7 | 57% | 43% | -14 | -57 … +29 | 1.00 |
| I2 | provenance | 11 | 91% | 100% | +9 | +0 … +27 | 1.00 |
| I3 | retraction | 3 | 33% | 67% | +33 | +0 … +100 | 1.00 |
| I4 | interference | 8 | 50% | 62% | +12 | -25 … +50 | 1.00 |

At the tool-call cap: **41** of the questions in framepi-r110, **42** in framepi-r110b. The same placar with those questions left out: **88% → 89%**. The verdict stays on the full one, because the turns spent reaching the cap are real cost; this says how much of the difference is spinning.

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
