# framebench: framepi-r111r → framepi-r111p

Overall 67% → 67%: +0.0 points (95%: -2.9 … +2.9, 784 groups). Verdict: **PASS**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 56 | 91% | 96% | +5 | +0 … +12 | 1.00 |
| F2 | updates | 80 | 61% | 59% | -2 | -10 … +5 | 1.00 |
| F3 | multi-hop | 68 | 40% | 37% | -3 | -15 … +9 | 1.00 |
| F4 | wording | 144 | 71% | 71% | +0 | -6 … +6 | 1.00 |
| T1 | episodes | 40 | 75% | 72% | -2 | -8 … +0 | 1.00 |
| T2 | time | 60 | 85% | 90% | +5 | +0 … +12 | 1.00 |
| M1 | one entity | 96 | 93% | 92% | -1 | -7 … +5 | 1.00 |
| M2 | beliefs | 40 | 38% | 55% | +18 | +5 … +32 | 0.62 |
| M3 | perspective | 32 | 81% | 88% | +6 | +0 … +16 | 1.00 |
| M4 | trait inference | 12 | 25% | 8% | -17 | -42 … +0 | 1.00 |
| A1 | learning by doing | 16 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 24 | 58% | 58% | +0 | -17 … +17 | 1.00 |
| I1 | abstention | 28 | 50% | 43% | -7 | -25 … +11 | 1.00 |
| I2 | provenance | 44 | 95% | 95% | +0 | +0 … +0 | 1.00 |
| I3 | retraction | 12 | 50% | 58% | +8 | +0 … +25 | 1.00 |
| I4 | interference | 32 | 75% | 66% | -9 | -22 … +3 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
