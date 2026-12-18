# framebench: framepi-r110 → framepi-r111r

Overall 72% → 67%: -4.5 points (95%: -7.7 … -1.1, 784 groups). Verdict: **FAIL**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 56 | 93% | 91% | -2 | -9 … +4 | 1.00 |
| F2 | updates | 80 | 70% | 61% | -9 | -16 … -2 | 0.62 |
| F3 | multi-hop | 68 | 50% | 40% | -10 | -22 … +1 | 1.00 |
| F4 | wording | 144 | 78% | 71% | -7 | -13 … -1 | 0.96 |
| T1 | episodes | 40 | 78% | 75% | -2 | -10 … +5 | 1.00 |
| T2 | time | 60 | 85% | 85% | +0 | -10 … +8 | 1.00 |
| M1 | one entity | 96 | 96% | 93% | -3 | -9 … +3 | 1.00 |
| M2 | beliefs | 40 | 50% | 38% | -12 | -25 … +0 | 1.00 |
| M3 | perspective | 32 | 81% | 81% | +0 | -12 … +12 | 1.00 |
| M4 | trait inference | 12 | 25% | 25% | +0 | -25 … +25 | 1.00 |
| A1 | learning by doing | 16 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 24 | 67% | 58% | -8 | -21 … +0 | 1.00 |
| I1 | abstention | 28 | 64% | 50% | -14 | -32 … +4 | 1.00 |
| I2 | provenance | 44 | 91% | 95% | +5 | +0 … +11 | 1.00 |
| I3 | retraction | 12 | 58% | 50% | -8 | -33 … +17 | 1.00 |
| I4 | interference | 32 | 75% | 75% | +0 | -12 … +12 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
