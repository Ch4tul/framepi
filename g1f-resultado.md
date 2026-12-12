# G1f — a base da 1.1.1 (`111-q` = main + A15, com as duas regras) ainda perde

Corrida 2026-12-11, **06:35:21 → 09:55:36 UTC** (3 h 20, `runs/g1f-drive.sh`), um llama.cpp
(`--parallel 1`), `avalon/qwen3.8-flash-next-avalon` atrás do `runs/nothink-proxy.py` (18081),
temperatura 0. Replays: as 235 perguntas do meio e do fim sobre a memória da calibração, 4 mundos,
**940 respostas**.

A corrida valida-se sozinha desta vez: o `runs/g1f-drive.sh` lê o `project` do `meta.json` a seguir a
cada replay e **pára** se ele não existir, e antes de comparar exige que todas as rondas do mundo
tenham o mesmo `project`. Passado: A-en `p:bf3ec6c0675c0b78`, B-pt `p:41f87247a30e5a07`,
C-ar `p:0e25349649d28941`, D-ja `p:96122a43b39d985f` — iguais aos do r110 e do r111p.
`check-runs`: turnos 195/194/196/197, `cut_lines=0`, `sessions_with_reasoning=0/259`, sem `cannot
resume`. `npm test` 114/114, smoke 23 ok, `tsc` limpo.

## O que decide (`g1f-memoria.md`, 784 grupos)

> framepi-r110 → framepi-r111q: Overall 72% → 68%: **−3,4 pontos (95%: −6,4 … −0,3) → FAIL**

O critério do G1f (`docs/GOAL-1.1.1.md`): o intervalo passa por zero ou fica acima. **Não passa.**
E o outro lado da mesma corrida:

> framepi-r111p → framepi-r111q: Overall 67% → 68%: **+1,1 (95%: −2,0 … +4,3) → PASS**

| mundo | 1.1.0 (r110) | parte 1 (r111p) | **base sem a parte 1 (r111q)** | r110 → r111q |
|---|--:|--:|--:|--:|
| A-en | 78% | 75% | **76%** | −2 |
| B-pt | 72% | 70% | **72%** | 0 |
| C-ar | 67% | 63% | **60%** | −7 |
| D-ja | 71% | 61% | **65%** | −6 |

(`framebench score --world`, média das dimensões, grupo-estrito; no pacote em `score-<mundo>.txt`.)

## O que isto diz da parte 1 — e é menos do que o revisor leu

Pôr as duas frases de volta vale **+1,1 pontos**, com o intervalo a atravessar o zero. O ruído do
replay, medido com o mesmo código contra si mesmo (`g1-ruido.md`: r111 × r111b), é **−2,5
(−6,1 … +0,7)**. Logo:

- **não se pode afirmar que a queda de 4,5 do A13 era a parte 1** — o G1f mede o contrário do que a
  leitura de ontem previa: tirar as duas regras custa ~1 ponto, não 4,5;
- o que resta entre a etiqueta 1.1.0 e a `111-q` — A9, o radical japonês, A15 — **carrega 3,4
  pontos**, que é o número que falha o critério;
- e as duas coisas que mudam de sinal por mundo (C-ar −7 com as regras de volta, D-ja +4) dizem que
  estamos a olhar para o ruído com a resolução errada.

## Onde a perda está: não é a abstenção, é o teto de chamadas

Os erros do I1 (abstenção) **são todos `FORMAT`, em todas as rondas e todos os mundos** — e `FORMAT`
aqui é o teto de 24 chamadas por mensagem, não o embrulho da resposta (a linha `ANSWER:` que não
chegou a ser escrita; `runs/ESTADO.md`, correção do `FORMAT`). As abstenções erradas mal se mexem.

| | r110 | r111 | r111r | r111p | **r111q** |
|---|--:|--:|--:|--:|--:|
| respostas cortadas pelo teto | 112 | 160 | 160 | 162 | **141** |
| `FALSE_UNKNOWN` | 22 | 36 | 34 | 26 | **25** |
| I1 certo (de 56) | 46 | 40 | 41 | 38 | **37** |
| I1 perdido por `FORMAT` | 10 | 15 | 15 | 17 | **19** |
| chamadas por pergunta | 5,23 | 6,46 | 6,04 | 6,26 | **5,84** |
| respostas do recall vazias | 406 | 383 | 508 | 570 | **510** |
| perguntas a buscar com `when`/`as_of` | 146 | 231 | 193 | 206 | **171** |

Ou seja: o geral não cai porque o modelo responda pior às perguntas que responde; cai porque
**mais perguntas acabam no teto sem resposta escrita** (112 → 141), e o I1 é a dimensão onde isso se
concentra (19 das 56 perguntas de abstenção morreram no teto). A regra de busca, presente ou
ausente, mexe pouco nesse número.

## O que a `111-q` tem que a 1.1.0 não tem, e o que dispara

Três itens em `src/`, e as contagens nas sessões das perguntas desta corrida:

| item | o que faz | onde dispara em 940 respostas |
|---|---|---|
| `930f387` **A9** | uma busca vazia repetida diz `nothing (same search as before).` em vez de `nothing.` | **15** (A-en 8, B-pt 0, C-ar 4, D-ja 3) |
| `171874c` radical japonês | um verbo conjugado acha a regra (radical kanji + kana aprendido) | só D-ja; nos outros mundos o caminho é o de antes |
| `da13668` **A15** | o save leniente | **9** avisos `read as saved except` (0, 1, 3, 5) |

O único dos três que muda o comportamento de busca é o **A9**, e muda-o exactamente no sentido de
**mais chamadas**: em vez de repetir a mesma busca vazia até ao teto, o modelo pára essa repetição e
começa a reescrever a pergunta. É coerente com 5,23 → 5,84 chamadas por pergunta e 112 → 141
cortadas. Não é prova — é o próximo braço.

## A correr agora, e o que proponho

**Corrido — o radical japonês não é** (`g1u-dja-vs110.md`, `g1u-dja-vs-q.md`; `runs/g1u-drive.sh`,
13:19 → 14:28 UTC, 235 respostas, `project` certo):

> r110 → **r111u** (D-ja, `111-q` sem o radical): 71% → 66%: **−4,2 (−9,7 … +0,9) → INCONCLUSIVE**
> r111q → **r111u** (D-ja): 65% → 66%: **+1,0 (−3,9 … +5,7) → INCONCLUSIVE**

Tirar o radical mexe **+1,0** num mundo onde ele só podia morder, e o intervalo vai do −4 ao +6. O
D-ja fica nos 65-66 com ele dentro ou fora, e continua ~5 abaixo da 1.1.0. **Está excluído.**

**A correr agora** (`runs/g1s-drive.sh`, 20:08 UTC, ~2 h, os dois no C-ar — o mundo que mais perdeu,
−7): `framepi-r111s` (`111-q` com o **A9** `930f387` revertido, `npm test` 113/113) e
`framepi-r111q2` (**o mesmo código da base outra vez**), que é o controlo que o próprio critério do
framebench pede — «a margem tem de exceder o que um sistema mostra contra si mesmo». O ruído medido
até agora (`g1-ruido.md`) é de 2 mundos e ±2,5; aqui mede-se para este mundo e este código. Saem
`g1s-vs110.md` (r110 × r111s), `g1s-vs-q.md` (r111q × r111s) e `g1s-ruido.md` (r111q × r111q2).

**Proposta (decisão do revisor, porque mexe no bench congelado):** com **15% das perguntas a acabar
no teto**, uma parte do score está a medir o instrumento, não a memória. Um braço de controlo com o
mesmo código e o teto a 40 chamadas, num mundo (~45 min), diria quanto do −3,4 é teto e quanto é
memória.

**Não lanzo a 1.1.1 enquanto o geral não passar por zero contra a 1.1.0.** A base `111-q` continua a
ser a base do G1c e do G1b, mas com este resultado o G1c não pode ser lançado como "texto a menos"
sem saber quanto do −3,4 é teto.
