# framebench: framepi-r110 → framepi-r111p

Overall 72% → 67%: -4.5 points (95%: -7.6 … -1.2, 784 groups). Verdict: **FAIL**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 56 | 93% | 96% | +4 | +0 … +9 | 1.00 |
| F2 | updates | 80 | 70% | 59% | -11 | -19 … -5 | 0.06 |
| F3 | multi-hop | 68 | 50% | 37% | -13 | -25 … -1 | 0.74 |
| F4 | wording | 144 | 78% | 71% | -7 | -14 … +1 | 1.00 |
| T1 | episodes | 40 | 78% | 72% | -5 | -12 … +0 | 1.00 |
| T2 | time | 60 | 85% | 90% | +5 | -3 … +13 | 1.00 |
| M1 | one entity | 96 | 96% | 92% | -4 | -10 … +2 | 1.00 |
| M2 | beliefs | 40 | 50% | 55% | +5 | -8 … +18 | 1.00 |
| M3 | perspective | 32 | 81% | 88% | +6 | +0 … +16 | 1.00 |
| M4 | trait inference | 12 | 25% | 8% | -17 | -42 … +0 | 1.00 |
| A1 | learning by doing | 16 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 24 | 67% | 58% | -8 | -25 … +8 | 1.00 |
| I1 | abstention | 28 | 64% | 43% | -21 | -43 … +0 | 1.00 |
| I2 | provenance | 44 | 91% | 95% | +5 | +0 … +11 | 1.00 |
| I3 | retraction | 12 | 58% | 58% | +0 | -25 … +25 | 1.00 |
| I4 | interference | 32 | 75% | 66% | -9 | -22 … +3 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
