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
| A-en | 232 | +3.8 (-1.8 … +9.1) | +0.9 (-4.4 … +6.2) | 6 → 1 (282 / 282 respostas) | sim |
| B-pt | 232 | -2.6 (-8.7 … +3.7) | +5.8 (-0.3 … +12.1) | 16 → 2 (282 / 282 respostas) | sim |
| C-ar | 232 | -1.8 (-7.3 … +3.7) | +10.1 (+2.9 … +16.5) | 45 → 8 (282 / 282 respostas) | sim |

## Juntos: 3 mundo(s) — a régua conta 3 de 10

- **A/A**: 76.4% → 76.2% · -0.2 pontos (95%: -3.7 … +3.2) · 696 grupos
- **Veredito**: 76.2% → 81.8% · +5.6 pontos (95%: +2.0 … +9.2) · 696 grupos

## Os dois critérios

1. cortadas caem em ≥ 8 de 10 mundos: **3 caíram** (3 corridos) — ainda não decide
2. ponta de baixo do veredito (+2.0) ≥ ponta de baixo do A/A (-3.7): PASS

**Veredito: ainda não decidido: faltam rondas, e a régua conta mundos.**
VEREDITO: NAO_DECIDIDO

## Proveniência de cada ronda

| mundo | ronda | commit framepi | bench | servidor há | começou | acabou | pausado |
|---|---|---|---|--:|---|---|--:|
| A-en | framepi-110b | da61fb3 | 05319f6 | 5036 s | 2026-12-20T22:22:02 | 2026-12-20T23:12:59 | 0 s |
| A-en | framepi-111c | b260094+untracked | 05319f6 | 5005 s | 2026-12-20T22:21:31 | 2026-12-20T22:22:01 | 0 s |
| B-pt | framepi-110b | da61fb3 | 05319f6 | 15538 s | 2026-12-21T01:17:05 | 2026-12-21T02:32:33 | 0 s |
| B-pt | framepi-111c | b260094+untracked | 05319f6 | 20067 s | 2026-12-21T02:32:34 | 2026-12-21T03:41:26 | 0 s |
| C-ar | framepi-110b | da61fb3 | 05319f6 | 30373 s | 2026-12-21T05:24:18 | 2026-12-21T06:47:47 | 0 s |
| C-ar | framepi-111c | b260094+untracked | 05319f6 | 24201 s | 2026-12-21T03:41:27 | 2026-12-21T05:24:17 | 0 s |

