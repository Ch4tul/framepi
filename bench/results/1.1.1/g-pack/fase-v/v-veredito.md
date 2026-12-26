# Fase V — o fechamento novo nas perguntas que chegam ao fechamento

Frente: `framepi-r111c` (a `111-ab` com C1 e C2.1–2). Referência: `framepi-r111b,framepi-r111b2` (o A18b, duas rondas).

Critério escrito antes da rodada: as cortadas no máximo iguais às da melhor das duas,
os acertos no mínimo iguais aos da pior das duas.

## C-ar · 74 perguntas em comum

| | cortadas | acertos | FALSE_UNKNOWN | chamadas por pergunta |
|---|--:|--:|--:|--:|
| `framepi-r111b` | 7 | 63.5 | 14 | 10.0 |
| `framepi-r111b2` | 5 | 58.1 | 18 | 10.1 |
| **`framepi-r111c`** | **19** | **48.6** | **12** | 12.9 |

- cortadas 19 ≤ máximo(7, 5) → **FALHA**
- acertos 48.6 ≥ mínimo(63.5, 58.1) → **FALHA**
- I1: 7 perguntas, 5 acertos na ronda nova
- o placar do bench no subconjunto (grupo a grupo): 45.5 contra 60.6, 54.5
- perderam-se as que as duas de referência acertavam: 12 — F2.026@end, F3.039@end, F3.041@end, F3.046@end, F4.051@end, F4.057@end, F4.067@end, F4.075@end

**C-ar: FALHA**

## D-ja · 67 perguntas em comum

| | cortadas | acertos | FALSE_UNKNOWN | chamadas por pergunta |
|---|--:|--:|--:|--:|
| `framepi-r111b` | 8 | 62.7 | 10 | 10.8 |
| `framepi-r111b2` | 5 | 70.1 | 11 | 9.5 |
| **`framepi-r111c`** | **25** | **52.2** | **4** | 14.6 |

- cortadas 25 ≤ máximo(8, 5) → **FALHA**
- acertos 52.2 ≥ mínimo(62.7, 70.1) → **FALHA**
- I1: 7 perguntas, 3 acertos na ronda nova
- o placar do bench no subconjunto (grupo a grupo): 50.8 contra 60.3, 68.3
- perderam-se as que as duas de referência acertavam: 11 — F2.015@mid, F3.035@end, F3.045@end, F3.047@end, F3.049@end, I1.196@end, I1.200@end, M1.137@end

**D-ja: FALHA**

**Veredicto da fase V: FALHA — C-ar, D-ja.**
