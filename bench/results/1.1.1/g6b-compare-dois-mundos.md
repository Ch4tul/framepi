# G6b — as perguntas que chegam ao fechamento

Lado de trás: `framepi-r111a,framepi-r111a2` (o A18). Frente: `framepi-r111b,framepi-r111b2` (o A18b).

## C-ar — 77 perguntas na lista, 74 com resposta dos dois lados

| | A18 | A18b |
|---|--:|--:|
| cortadas no subconjunto (2 rondas) | 40 | **12** (-70%) |
| acertos, média das 2 rondadas | 47.3 | **60.8** (+13.5) |
| placar do bench no subconjunto | 25.8 | 47.0 |
| `FALSE_UNKNOWN` | 25 | 32 |
| I1 (7 perguntas) · acertos nas 2 rondas | 7 · 10 | 7 · 10 |
| chamadas por pergunta (todas · `framepi_recall`) | 14.7 · 14.2 | 10.5 · 10.1 |
| ainda cortadas nas rondas novas | — | 10 |

- **critério 1 · as cortadas caem pela metade**: 40 → 12 — PASS (a régua é ≤ 20)
- **critério 2 · os acertos não caem**: 47.3 → 60.8 — PASS
- **critério 3 · no máximo 1 regressão**: 22 certas nas duas do A18, 2 erradas nas duas novas — PASSOU A MEDIDA
  · ['I1.204@end', 'M2.158@end']

## D-ja — 67 perguntas na lista, 67 com resposta dos dois lados

| | A18 | A18b |
|---|--:|--:|
| cortadas no subconjunto (2 rondas) | 37 | **13** (-65%) |
| acertos, média das 2 rondadas | 53.7 | **66.4** (+12.7) |
| placar do bench no subconjunto | 34.9 | 52.4 |
| `FALSE_UNKNOWN` | 15 | 21 |
| I1 (7 perguntas) · acertos nas 2 rondas | 7 · 7 | 7 · 11 |
| chamadas por pergunta (todas · `framepi_recall`) | 14.5 · 14.0 | 10.6 · 10.1 |
| ainda cortadas nas rondas novas | — | 11 |

- **critério 1 · as cortadas caem pela metade**: 37 → 13 — PASS (a régua é ≤ 18)
- **critério 2 · os acertos não caem**: 53.7 → 66.4 — PASS
- **critério 3 · no máximo 1 regressão**: 24 certas nas duas do A18, 1 erradas nas duas novas — PASS
  · ['F4.076@end']

## Veredicto

- **C-ar**: cortadas PASS · acertos PASS · regressões PASSOU A MEDIDA
- **D-ja**: cortadas PASS · acertos PASS · regressões PASS
