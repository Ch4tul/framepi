# framebench: framepi-r110 → framepi-r111

Overall 72% → 67%: -5.1 points (95%: -8.2 … -2.1, 784 groups). Verdict: **FAIL**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 56 | 93% | 93% | +0 | -7 … +7 | 1.00 |
| F2 | updates | 80 | 70% | 66% | -4 | -11 … +4 | 1.00 |
| F3 | multi-hop | 68 | 50% | 37% | -13 | -24 … -1 | 0.78 |
| F4 | wording | 144 | 78% | 74% | -3 | -10 … +3 | 1.00 |
| T1 | episodes | 40 | 78% | 75% | -2 | -12 … +5 | 1.00 |
| T2 | time | 60 | 85% | 85% | +0 | -8 … +8 | 1.00 |
| M1 | one entity | 96 | 96% | 89% | -7 | -16 … +1 | 1.00 |
| M2 | beliefs | 40 | 50% | 42% | -8 | -22 … +8 | 1.00 |
| M3 | perspective | 32 | 81% | 75% | -6 | -19 … +6 | 1.00 |
| M4 | trait inference | 12 | 25% | 33% | +8 | +0 … +25 | 1.00 |
| A1 | learning by doing | 16 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 24 | 67% | 54% | -12 | -29 … +0 | 1.00 |
| I1 | abstention | 28 | 64% | 46% | -18 | -43 … +7 | 1.00 |
| I2 | provenance | 44 | 91% | 93% | +2 | -5 … +9 | 1.00 |
| I3 | retraction | 12 | 58% | 50% | -8 | -25 … +0 | 1.00 |
| I4 | interference | 32 | 75% | 66% | -9 | -25 … +6 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
