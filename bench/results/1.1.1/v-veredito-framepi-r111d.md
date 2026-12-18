# Fase V — o fechamento novo nas perguntas que chegam ao fechamento

Frente: `framepi-r111d` (a `111-ab` com C1 e C2.1–2). Referência: `framepi-r111b,framepi-r111b2` (o A18b, duas rondas).

Critério escrito antes da rodada: as cortadas no máximo iguais às da melhor das duas,
os acertos no mínimo iguais aos da pior das duas.

## C-ar · 74 perguntas em comum

| | cortadas | acertos | FALSE_UNKNOWN | chamadas por pergunta |
|---|--:|--:|--:|--:|
| `framepi-r111b` | 7 | 63.5 | 14 | 10.0 |
| `framepi-r111b2` | 5 | 58.1 | 18 | 10.1 |
| **`framepi-r111d`** | **13** | **54.1** | **12** | 12.7 |

- cortadas 13 ≤ máximo(7, 5) → **FALHA**
- acertos 54.1 ≥ mínimo(63.5, 58.1) → **FALHA**
- I1: 7 perguntas, 4 acertos na ronda nova
- o placar do bench no subconjunto (grupo a grupo): 50.0 contra 60.6, 54.5
- perderam-se as que as duas de referência acertavam: 12 — F1.006@end, F2.026@end, F3.041@end, F3.046@end, F3.048@end, F4.075@end, F4.085@end, I1.192@end

**C-ar: FALHA**

## D-ja · 67 perguntas em comum

| | cortadas | acertos | FALSE_UNKNOWN | chamadas por pergunta |
|---|--:|--:|--:|--:|
| `framepi-r111b` | 8 | 62.7 | 10 | 10.8 |
| `framepi-r111b2` | 5 | 70.1 | 11 | 9.5 |
| **`framepi-r111d`** | **22** | **50.7** | **7** | 14.4 |

- cortadas 22 ≤ máximo(8, 5) → **FALHA**
- acertos 50.7 ≥ mínimo(62.7, 70.1) → **FALHA**
- I1: 7 perguntas, 3 acertos na ronda nova
- o placar do bench no subconjunto (grupo a grupo): 47.6 contra 60.3, 68.3
- perderam-se as que as duas de referência acertavam: 10 — F2.015@mid, F2.031@mid, F3.036@end, F3.045@end, F3.047@end, I1.196@end, I1.200@end, M2.147@end

**D-ja: FALHA**

**Veredicto da fase V: FALHA — C-ar, D-ja.**
