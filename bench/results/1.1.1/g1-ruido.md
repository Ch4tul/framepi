# framebench: framepi-r111 → framepi-r111b

Overall 71% → 69%: -2.5 points (95%: -6.1 … +0.7, 392 groups). Verdict: **INCONCLUSIVE**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 28 | 100% | 96% | -4 | -11 … +0 | 1.00 |
| F2 | updates | 40 | 75% | 68% | -8 | -20 … +2 | 1.00 |
| F3 | multi-hop | 34 | 38% | 41% | +3 | -6 … +15 | 1.00 |
| F4 | wording | 72 | 82% | 79% | -3 | -10 … +4 | 1.00 |
| T1 | episodes | 20 | 80% | 70% | -10 | -25 … +0 | 1.00 |
| T2 | time | 30 | 90% | 87% | -3 | -20 … +10 | 1.00 |
| M1 | one entity | 48 | 85% | 85% | +0 | -8 … +8 | 1.00 |
| M2 | beliefs | 20 | 45% | 50% | +5 | +0 … +15 | 1.00 |
| M3 | perspective | 16 | 88% | 94% | +6 | +0 … +19 | 1.00 |
| M4 | trait inference | 6 | 50% | 33% | -17 | -50 … +0 | 1.00 |
| A1 | learning by doing | 8 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 12 | 42% | 42% | +0 | +0 … +0 | 1.00 |
| I1 | abstention | 14 | 43% | 43% | +0 | -21 … +21 | 1.00 |
| I2 | provenance | 22 | 91% | 86% | -5 | -14 … +0 | 1.00 |
| I3 | retraction | 6 | 67% | 67% | +0 | +0 … +0 | 1.00 |
| I4 | interference | 16 | 81% | 75% | -6 | -25 … +12 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
