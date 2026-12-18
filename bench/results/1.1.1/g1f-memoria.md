# framebench: framepi-r110 → framepi-r111q

Overall 72% → 68%: -3.4 points (95%: -6.4 … -0.3, 784 groups). Verdict: **FAIL**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 56 | 93% | 93% | +0 | -5 … +5 | 1.00 |
| F2 | updates | 80 | 70% | 65% | -5 | -11 … +0 | 1.00 |
| F3 | multi-hop | 68 | 50% | 40% | -10 | -21 … +0 | 1.00 |
| F4 | wording | 144 | 78% | 76% | -2 | -7 … +3 | 1.00 |
| T1 | episodes | 40 | 78% | 72% | -5 | -12 … +0 | 1.00 |
| T2 | time | 60 | 85% | 83% | -2 | -8 … +5 | 1.00 |
| M1 | one entity | 96 | 96% | 95% | -1 | -6 … +4 | 1.00 |
| M2 | beliefs | 40 | 50% | 45% | -5 | -20 … +10 | 1.00 |
| M3 | perspective | 32 | 81% | 88% | +6 | +0 … +16 | 1.00 |
| M4 | trait inference | 12 | 25% | 25% | +0 | -17 … +25 | 1.00 |
| A1 | learning by doing | 16 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 24 | 67% | 67% | +0 | +0 … +0 | 1.00 |
| I1 | abstention | 28 | 64% | 32% | -32 | -50 … -14 | 0.06 |
| I2 | provenance | 44 | 91% | 95% | +5 | +0 … +11 | 1.00 |
| I3 | retraction | 12 | 58% | 58% | +0 | -25 … +25 | 1.00 |
| I4 | interference | 32 | 75% | 72% | -3 | -16 … +9 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
