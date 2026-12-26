# G — a 1.1.1 contra a árvore de trás

Regra pré-registrada (`plans/plano-1.1.1-final.md`, fase G):

- **A/A** — `framepi-110` × `framepi-110b`: o mesmo código duas vezes, a régua do ruído;
- **Veredito** — `framepi-110b` × `framepi-111c`;
- sai, com a ressalva escrita, se **(1)** as cortadas caem em **≥ 8 de 10** mundos **e**
  **(2)** a ponta de baixo do intervalo do veredito (10 mundos juntos) não fica abaixo
  da ponta de baixo do A/A.

O lado de trás **não é o tag `v1.1.0`**: é a árvore com que as rondas de trás foram
corridas — `8286ee3` (1.1.0 + runner + o B3 de 2026-12-03 + o A9) mais o enxerto do
runner (`FB_PROJECT`), que agora está commiteado em `bench/110b`. Dizer «a 1.1.0» seria
descrever uma árvore que nenhuma ronda correu.

## Por mundo

| mundo | grupos | A/A B−A (95%) | veredito B−A (95%) | cortadas trás → frente | caiu? |
|---|--:|---|---|---|---|
| A-en | 232 | +3.8 (-1.6 … +9.1) | +0.9 (-4.6 … +6.4) | 6 → 1 (282 / 282 respostas) | sim |
| B-pt | 232 | -2.6 (-8.8 … +3.8) | +5.8 (+0.4 … +11.5) | 16 → 2 (282 / 282 respostas) | sim |
| C-ar | 232 | -1.8 (-7.3 … +3.7) | +10.1 (+3.5 … +16.7) | 45 → 8 (282 / 282 respostas) | sim |
| D-ja | 232 | +2.7 (-3.3 … +8.6) | +9.7 (+2.9 … +16.6) | 62 → 15 (282 / 282 respostas) | sim |
| E-en | 232 | -0.4 (-6.6 … +5.4) | +1.2 (-3.8 … +6.7) | 11 → 1 (282 / 282 respostas) | sim |
| F-pt | 232 | -0.1 (-5.9 … +5.6) | +4.4 (-0.9 … +9.6) | 18 → 1 (282 / 282 respostas) | sim |
| G-ar | 232 | +5.6 (-0.7 … +12.4) | +2.8 (-4.1 … +9.6) | 37 → 8 (282 / 282 respostas) | sim |
| H-ja | 232 | -7.1 (-13.0 … -1.2) | +17.2 (+11.4 … +23.5) | 71 → 12 (282 / 282 respostas) | sim |
| I-en | 232 | -4.7 (-10.3 … +0.7) | -0.8 (-6.3 … +4.9) | 14 → 1 (282 / 282 respostas) | sim |

## Juntos: 9 mundo(s) — a régua conta 9 de 10

- **A/A**: 74.0% → 73.5% · -0.5 pontos (95%: -2.5 … +1.6) · 2088 grupos
- **Veredito**: 73.5% → 79.2% · +5.7 pontos (95%: +3.6 … +7.9) · 2088 grupos

## Os dois critérios

1. cortadas caem em ≥ 8 de 10 mundos: **9 caíram** (9 corridos) — PASS
2. ponta de baixo do veredito (+3.6) ≥ ponta de baixo do A/A (-2.5): PASS

**Veredito: ainda não decidido: faltam rondas, e a régua conta mundos.**



## Critério 3 — contra o `search` (`q-search-b`, sem framepi)

- **`framepi-111c` − `q-search-b`** em A-en, C-ar, D-ja juntos: 71.4% → 78.2% · +6.9 pontos (95%: +2.9 … +10.6) · 696 grupos

- A-en: +13.1 (95% +7.8 … +18.5), cortadas 14 → 1
- C-ar: +7.0 (95% +0.9 … +13.3), cortadas 26 → 8
- D-ja: +0.5 (95% -6.6 … +7.1), cortadas 27 → 15

3. `framepi-111c` fica acima do `search` (ponta de baixo > 0): PASS

## Proveniência de cada ronda

| mundo | ronda | commit framepi | bench | servidor há | começou | acabou | pausado |
|---|---|---|---|--:|---|---|--:|
| A-en | framepi-110b | da61fb3 | 05319f6 | 5036 s | 2026-12-20T22:22:02 | 2026-12-20T23:12:59 | 0 s |
| A-en | framepi-111c | b260094+untracked | 05319f6 | 5005 s | 2026-12-20T22:21:31 | 2026-12-20T22:22:01 | 0 s |
| B-pt | framepi-110b | da61fb3 | 05319f6 | 15538 s | 2026-12-21T01:17:05 | 2026-12-21T02:32:33 | 0 s |
| B-pt | framepi-111c | b260094+untracked | 05319f6 | 20067 s | 2026-12-21T02:32:34 | 2026-12-21T03:41:26 | 0 s |
| C-ar | framepi-110b | da61fb3 | 05319f6 | 30373 s | 2026-12-21T05:24:18 | 2026-12-21T06:47:47 | 0 s |
| C-ar | framepi-111c | b260094+untracked | 05319f6 | 24201 s | 2026-12-21T03:41:27 | 2026-12-21T05:24:17 | 0 s |
| D-ja | framepi-110b | da61fb3 | cb0765a | 1945 s | 2026-12-24T14:07:46 | 2026-12-24T15:34:22 | 0 s |
| D-ja | framepi-111c | b260094+untracked | 0b457ee | 7143 s | 2026-12-24T15:34:24 | 2026-12-24T17:26:48 | 0 s |
| E-en | framepi-110b | da61fb3 | 0b457ee | 33628 s | 2026-12-24T22:55:48 | 2026-12-24T23:57:57 | 0 s |
| E-en | framepi-111c | b260094+untracked | 0b457ee | 29595 s | 2026-12-24T21:48:36 | 2026-12-24T22:55:47 | 0 s |
| F-pt | framepi-110b | da61fb3 | 0b457ee | 37357 s | 2026-12-24T23:57:58 | 2026-12-25T01:12:40 | 0 s |
| F-pt | framepi-111c | b260094+untracked | 0b457ee | 41840 s | 2026-12-25T01:12:41 | 2026-12-25T02:42:55 | 0 s |
| G-ar | framepi-110b | da61fb3 | 0b457ee | 53862 s | 2026-12-25T04:33:03 | 2026-12-25T06:02:54 | 0 s |
| G-ar | framepi-111c | b260094+untracked | 0b457ee | 47255 s | 2026-12-25T02:42:56 | 2026-12-25T04:33:01 | 0 s |
| H-ja | framepi-110b | da61fb3 | 0b457ee | 59255 s | 2026-12-25T06:02:56 | 2026-12-25T07:57:07 | 0 s |
| H-ja | framepi-111c | b260094+untracked | 0b457ee | 66107 s | 2026-12-25T07:57:08 | 2026-12-25T09:48:40 | 0 s |
| I-en | framepi-110b | da61fb3 | 0b457ee | 76385 s | 2026-12-25T10:48:26 | 2026-12-25T12:00:52 | 0 s |
| I-en | framepi-111c | b260094+untracked | 0b457ee | 72800 s | 2026-12-25T09:48:41 | 2026-12-25T10:48:24 | 0 s |

