# framebench: framepi-r111p → framepi-r111q

Overall 67% → 68%: +1.1 points (95%: -2.0 … +4.3, 784 groups). Verdict: **PASS**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 56 | 96% | 93% | -4 | -9 … +0 | 1.00 |
| F2 | updates | 80 | 59% | 65% | +6 | +0 … +12 | 1.00 |
| F3 | multi-hop | 68 | 37% | 40% | +3 | -6 … +13 | 1.00 |
| F4 | wording | 144 | 71% | 76% | +5 | -1 … +11 | 1.00 |
| T1 | episodes | 40 | 72% | 72% | +0 | +0 … +0 | 1.00 |
| T2 | time | 60 | 90% | 83% | -7 | -15 … +0 | 1.00 |
| M1 | one entity | 96 | 92% | 95% | +3 | -2 … +8 | 1.00 |
| M2 | beliefs | 40 | 55% | 45% | -10 | -25 … +5 | 1.00 |
| M3 | perspective | 32 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| M4 | trait inference | 12 | 8% | 25% | +17 | +0 … +42 | 1.00 |
| A1 | learning by doing | 16 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 24 | 58% | 67% | +8 | -8 … +25 | 1.00 |
| I1 | abstention | 28 | 43% | 32% | -11 | -29 … +7 | 1.00 |
| I2 | provenance | 44 | 95% | 95% | +0 | -7 … +7 | 1.00 |
| I3 | retraction | 12 | 58% | 58% | +0 | -25 … +25 | 1.00 |
| I4 | interference | 32 | 66% | 72% | +6 | -9 … +22 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
