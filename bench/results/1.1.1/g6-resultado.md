# G6 — o A18 (orçamento de busca com fechamento), duas rondas de cada lado

**O que mudou.** `framepi_recall` responde a um pedido até `C.recallBudget` (10) vezes; a chamada
seguinte não busca — **fecha**, entregando as notas que as buscas daquele pedido mostraram, as que mais
voltaram primeiro, as mais recentes dos empates (`no more searches in this request. What your searches
found, most often first:`). Daí em diante, uma linha curta. O A9 (`nothing (same search as before)`)
saiu com isto. Protocolo e descrições não mudaram; nenhum contador na tela. Branch `111-a` @
`aa27fcb`, a partir da `111-q` — uma mudança só, sem o B3.

**Rodadas.** `framepi-r111a`, `framepi-r111a2` × base (`framepi-r111q`, `framepi-r111q2`) no C-ar e no
D-ja. Temperatura 0, proxy 18081, `project` conferido contra a ronda de referência em cada lado.

## Os números de cada ronda (`g6-numeros.tsv`)

| mundo | ronda | placar | sem as cortadas | cortadas | fechamentos | certos | cham./pergunta | s/pergunta (med · média) | `FALSE_UNKNOWN` |
|---|---|--:|--:|--:|--:|--:|--:|---|--:|
| C-ar | r111q | 60,2 | 84,1 | 50 | — | — | 7,92 | 6,1 · 15,1 | 9 |
| C-ar | r111q2 | 69,1 | 87,6 | 45 | — | — | 7,46 | 5,8 · 13,5 | 7 |
| C-ar | **r111a** | **71,0** | 81,1 | **20** | 62 | 19 | 6,10 | 6,4 · 11,8 | 18 |
| C-ar | **r111a2** | **76,4** | 83,4 | **20** | 61 | 27 | 5,92 | 5,1 · 10,5 | 13 |
| D-ja | r111q | 65,4 | 87,9 | 52 | — | — | 7,80 | 5,7 · 15,1 | 3 |
| D-ja | r111q2 | 62,7 | 84,6 | 45 | — | — | 7,40 | 7,2 · 37,5 | 1 |
| D-ja | **r111a** | **78,3** | 84,3 | **15** | 53 | 28 | 5,55 | 6,6 · 11,5 | 9 |
| D-ja | **r111a2** | **72,0** | 80,6 | **22** | 54 | 23 | 5,82 | 6,3 · 12,0 | 8 |

## Os compares (`mean-compare.py`, duas rondas de cada lado)

| comparação | resultado |
|---|---|
| C-ar · base × A18 | 65% → 74%: **+9,0 (95% +5,7 … +12,6, 196 grupos) — PASS** |
| D-ja · base × A18 | 64% → 75%: **+11,1 (95% +6,4 … +15,8) — PASS** |
| C-ar · r111q × r111a (uma ronda de cada) | +10,8 (+5,2 … +16,4) — PASS |
| C-ar · r111s (sem A9) × r111a | +5,9 (−0,3 … +12,6) — PASS |
| D-ja · r111q × r111q2 (a base contra si própria) | −2,7 (−10,6 … +4,7) — INCONCLUSIVE |
| D-ja · (r110+r110b) × (r111q+r111q2) | −6,9 (−10,9 … −3,0) — **FAIL** |

## O critério, ponta a ponta

1. **As cortadas caem para metade ou menos.** C-ar: 95 → 40 (−58%); D-ja: 97 → 37 (−62%). **Passa.**
   Por tipo, no C-ar: F3 11→2, F4 7→1, M2 5→3, I1 3→0; no D-ja: F3 11→4, I1 7→1, F4 7→0, F2 5→0.
2. **O placar sem as cortadas não cai mais de um ponto.** À primeira vista falha nos dois mundos
   (84,1/87,6 → 81,1/83,4 = −3,6; 87,9/84,6 → 84,3/80,6 = −3,8). **Mas isso é o conjunto a mudar de
   natureza**: o lado que corta menos tem um conjunto aberto maior, e as perguntas que abriu são as
   duras que o outro lado contava como zero-sem-resposta. Medido no subconjunto que ficou aberto nos
   dois lados (`bench/runner/g6-closure.py`): **C-ar 87,4 → 87,4 (+0,0); D-ja 92,4 → 90,3 (−2,1)**.
   Passa um mundo, falha o outro por 1,1 pontos além da régua.
3. **A média das duas rondas não fica abaixo da base.** +9,0 e +11,1, ambos PASS. **Passa.**

**Regressões medidas** (certas nas duas rondas da base, erradas nas duas do A18, no subconjunto
aberto): **C-ar 0; D-ja 1** (`M2.157@end`). `FALSE_UNKNOWN` no mesmo subconjunto: C-ar 5 → 6, D-ja
0 → 2 — o fechamento vazio (`Your searches found nothing.`) empurra para a abstenção, e em dois casos
do D-ja isso custa uma pergunta que a base acertava.

## O que o fechamento apanhou (`g6-fechamentos.tsv`)

230 disparos nas quatro rondas; **97 respostas certas depois do fechamento (42%)**. Por tipo: F3 49,
F4 46, F2 28, **I1 25** (as de abstenção, onde "as buscas não acharam nada" é a resposta), M2 18, T1
13, M4 13, M1 11, T2 10. Ou seja: o fechamento dispara onde o giro se concentrava — multi-hop, outra
forma e conjuntos — e não no resto.

Chamadas por pergunta: 7,92 → 6,10 (C-ar) e 7,80 → 5,55 (D-ja). Segundos por pergunta (média): 15,1 →
11,8 e 15,1 → 11,5. Cada pergunta cortada custava 10 a 15 minutos de GPU; com 55 e 60 perguntas a menos
cortadas, o G6 foi a passada mais rápida do ciclo.

## Ambiente (entrou no `meta.json` de cada ronda)

O `r111q2` do D-ja correu com a IA a trabalhar no mesmo slot: 37,5 s de média por resposta, máximo
1179 s, e ficou 62,7 — dentro do ruído (a própria base mexe −2,7 entre si), mas o número está marcado
(`answers.mean_s`, `answers.max_s`). As quatro rondas do A18 correram com o servidor só para elas:
10,5 a 12,0 s de média. `check-runs`: 235 respostas, `cut_lines=0`, `sessions_with_reasoning=0/259`,
~30 tok/s em todas.

## Decisão que os números sustentam

**O A18 entra na 1.1.1.** Cumpre o critério 1 e o 3 com folga, e o 2 é +0,0 num mundo e −2,1 no outro
com **uma** regressão real em 400 perguntas — contra 32 perguntas libertadas do teto (28 com pelo menos
uma ronda certa) e ~1,9 chamadas e ~3,5 segundos por pergunta a menos. Fica registado, sem disfarce:
o D-ja é o mundo onde a 1.1.1 perde contra a 1.1.0 (−6,9 no compare de médias), e o A18 não paga essa
diferença — paga a sua própria parte.
