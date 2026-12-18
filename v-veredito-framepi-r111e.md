# Fase V — o fechamento novo nas perguntas que chegam ao fechamento

Frente: `framepi-r111e` (a `111-ab` com C1 e C2.1–2). Referência: `framepi-r111b,framepi-r111b2` (o A18b, duas rondas).

Critério escrito antes da rodada: as cortadas no máximo iguais às da melhor das duas,
os acertos no mínimo iguais aos da pior das duas.

## C-ar · 74 perguntas em comum

| | cortadas | acertos | FALSE_UNKNOWN | chamadas por pergunta |
|---|--:|--:|--:|--:|
| `framepi-r111b` | 7 | 63.5 | 14 | 10.0 |
| `framepi-r111b2` | 5 | 58.1 | 18 | 10.1 |
| **`framepi-r111e`** | **5** | **58.1** | **19** | 10.3 |

- cortadas 5 ≤ máximo(7, 5) → **PASS**
- acertos 58.1 ≥ mínimo(63.5, 58.1) → **PASS**
- I1: 7 perguntas, 7 acertos na ronda nova
- o placar do bench no subconjunto (grupo a grupo): 59.1 contra 60.6, 54.5
- perderam-se as que as duas de referência acertavam: 7 — F3.042@end, F3.046@end, M2.163@end, M4.186@end, M4.187@end, T1.093@end, T1.099@end

**C-ar: PASS**

## D-ja · 67 perguntas em comum

| | cortadas | acertos | FALSE_UNKNOWN | chamadas por pergunta |
|---|--:|--:|--:|--:|
| `framepi-r111b` | 8 | 62.7 | 10 | 10.8 |
| `framepi-r111b2` | 5 | 70.1 | 11 | 9.5 |
| **`framepi-r111e`** | **5** | **71.6** | **8** | 9.8 |

- cortadas 5 ≤ máximo(8, 5) → **PASS**
- acertos 71.6 ≥ mínimo(62.7, 70.1) → **PASS**
- I1: 7 perguntas, 4 acertos na ronda nova
- o placar do bench no subconjunto (grupo a grupo): 71.4 contra 60.3, 68.3
- perderam-se as que as duas de referência acertavam: 3 — F3.047@end, I1.196@end, M2.157@end

**D-ja: PASS**

**Veredicto da fase V: PASS.**
