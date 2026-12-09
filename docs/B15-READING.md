# framebench: q-mem-hoje → q-mem-py

Overall 72% → 70%: -1.9 points (95%: -5.1 … +1.2, 764 groups). Verdict: **INCONCLUSIVE**

| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |
|---|---|---|---|---|---|---|---|
| F1 | detail | 56 | 98% | 98% | +0 | +0 … +0 | 1.00 |
| F2 | updates | 80 | 44% | 44% | +0 | -5 … +5 | 1.00 |
| F3 | multi-hop | 68 | 68% | 63% | -4 | -18 … +10 | 1.00 |
| F4 | wording | 144 | 82% | 85% | +3 | -1 … +7 | 1.00 |
| T1 | episodes | 40 | 85% | 85% | +0 | -10 … +10 | 1.00 |
| T2 | time | 60 | 85% | 82% | -3 | -12 … +5 | 1.00 |
| M1 | one entity | 96 | 93% | 92% | -1 | -6 … +4 | 1.00 |
| M2 | beliefs | 40 | 52% | 60% | +8 | -2 … +18 | 1.00 |
| M3 | perspective | 32 | 34% | 53% | +19 | +3 … +34 | 1.00 |
| M4 | trait inference | 12 | 42% | 17% | -25 | -50 … +0 | 1.00 |
| A2 | preferences | 24 | 50% | 50% | +0 | -12 … +12 | 1.00 |
| I1 | abstention | 28 | 71% | 64% | -7 | -25 … +11 | 1.00 |
| I2 | provenance | 40 | 98% | 95% | -2 | -8 … +0 | 1.00 |
| I3 | retraction | 12 | 83% | 75% | -8 | -25 … +0 | 1.00 |
| I4 | interference | 32 | 97% | 91% | -6 | -16 … +0 | 1.00 |

PASS: the overall's 95% interval stays above −3 points and no dimension is worse (Holm-adjusted p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be ruled out with these questions. The margin must exceed what a system shows against itself (the noise run).
