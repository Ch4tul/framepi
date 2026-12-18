# framebench: framepi-r111 → framepi-r111t

Overall 71% → 73%: +1.5 points (95%: -3.0 … +6.3, 392 groups). Verdict: **INCONCLUSIVE**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 28 | 100% | 96% | -4 | -11 … +0 | 1.00 |
| F2 | updates | 40 | 75% | 65% | -10 | -20 … -2 | 1.00 |
| F3 | multi-hop | 34 | 38% | 53% | +15 | +0 … +29 | 1.00 |
| F4 | wording | 72 | 82% | 75% | -7 | -17 … +3 | 1.00 |
| T1 | episodes | 20 | 80% | 85% | +5 | -10 … +20 | 1.00 |
| T2 | time | 30 | 90% | 83% | -7 | -20 … +7 | 1.00 |
| M1 | one entity | 48 | 85% | 90% | +4 | -8 … +17 | 1.00 |
| M2 | beliefs | 20 | 45% | 60% | +15 | -5 … +35 | 1.00 |
| M3 | perspective | 16 | 88% | 81% | -6 | -25 … +12 | 1.00 |
| M4 | trait inference | 6 | 50% | 33% | -17 | -50 … +0 | 1.00 |
| A1 | learning by doing | 8 | 88% | 88% | +0 | +0 … +0 | 1.00 |
| A2 | preferences | 12 | 42% | 42% | +0 | -25 … +25 | 1.00 |
| I1 | abstention | 14 | 43% | 57% | +14 | +0 … +36 | 1.00 |
| I2 | provenance | 22 | 91% | 95% | +5 | +0 … +14 | 1.00 |
| I3 | retraction | 6 | 67% | 83% | +17 | +0 … +50 | 1.00 |
| I4 | interference | 16 | 81% | 81% | +0 | -25 … +25 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
