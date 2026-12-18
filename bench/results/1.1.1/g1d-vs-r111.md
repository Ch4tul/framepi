# framebench: framepi-r111 → framepi-r111r

Overall 67% → 67%: +0.6 points (95%: -2.7 … +3.9, 784 groups). Verdict: **PASS**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 56 | 93% | 91% | -2 | -11 … +5 | 1.00 |
| F2 | updates | 80 | 66% | 61% | -5 | -12 … +2 | 1.00 |
| F3 | multi-hop | 68 | 37% | 40% | +3 | -7 … +13 | 1.00 |
| F4 | wording | 144 | 74% | 71% | -3 | -10 … +3 | 1.00 |
| T1 | episodes | 40 | 75% | 75% | +0 | -10 … +10 | 1.00 |
| T2 | time | 60 | 85% | 85% | +0 | -8 … +8 | 1.00 |
| M1 | one entity | 96 | 89% | 93% | +4 | -1 … +10 | 1.00 |
| M2 | beliefs | 40 | 42% | 38% | -5 | -18 … +8 | 1.00 |
| M3 | perspective | 32 | 75% | 81% | +6 | -6 … +19 | 1.00 |
| M4 | trait inference | 12 | 33% | 25% | -8 | -33 … +17 | 1.00 |
| A1 | learning by doing | 16 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 24 | 54% | 58% | +4 | +0 … +12 | 1.00 |
| I1 | abstention | 28 | 46% | 50% | +4 | -18 … +25 | 1.00 |
| I2 | provenance | 44 | 93% | 95% | +2 | +0 … +7 | 1.00 |
| I3 | retraction | 12 | 50% | 50% | +0 | -25 … +25 | 1.00 |
| I4 | interference | 32 | 66% | 75% | +9 | -9 … +28 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
