# G1e — a parte 1 do A13 sozinha (`111-p` = `main` + `da13668` + A15)

Corrida 2026-12-11, **01:34:46 → 05:33:58 UTC** (3 h 59, `runs/g1e-drive.sh`), um llama.cpp
(`--parallel 1`), `avalon/qwen3.8-flash-next-avalon` atrás do `runs/nothink-proxy.py` (18081),
temperatura 0. São **replays**: `--replay runs/<mundo>/framepi` refaz as 235 perguntas do meio e do
fim sobre a memória da calibração, sem viver os dias. **940 respostas** (235 × 4 mundos).

A corrida anterior (09:xx de 10/12) foi apagada e não conta: o `pi-run.ts` da main não nomeava a
memória (`FB_PROJECT`), o replay abriu uma memória vazia e marcou −59. Verificado nesta:
`meta.json` de cada mundo traz `project` (`p:bf3ec6c0…`, `p:41f87247…`, `p:0e253496…`,
`p:96122a43…`), igual ao do r110. A check que apanha isto está na smoke (`1e4231e`), e o runner com
ela foi levado para a `111-p` no `b7deddc`. `check-runs`: turnos 195/194/196/197, `cut_lines=0`,
`sessions_with_reasoning=0/259`, nenhum `cannot resume`.

## O que decide (`g1e-memoria.md`, 784 grupos, os 4 mundos juntos)

> framepi-r110 → framepi-r111p: Overall 72% → 67%: **−4,5 pontos (95%: −7,6 … −1,2) → FAIL**

O critério do G1e (`docs/GOAL-1.1.1.md:70`): o intervalo de 95% passa por zero ou fica acima; um
empate basta. **Não passa** — está inteiro abaixo de zero, e é o mesmo número do G1d.
Contra a candidata revisada (`g1e-vs-r111r.md`, r111r × r111p): **+0,0 (95% −2,9 … +2,9) → PASS**.

| mundo | 1.1.0 (r110) | 1.1.1 com o A13 (r111) | 1.1.1 revisada (r111r) | **main + parte 1 + A15 (r111p)** | r110 → r111p |
|---|--:|--:|--:|--:|--:|
| A-en | 78% | 79% | 74% | **75%** | −3 |
| B-pt | 72% | 65% | 69% | **70%** | −2 |
| C-ar | 67% | 58% | 64% | **63%** | −4 |
| D-ja | 71% | 64% | 62% | **61%** | −10 |

(Percentagens do `framebench score --world`, média das dimensões, grupo-estrito — os mesmos
números do G1 para a r110/r111/r111r. Estão no pacote em `score-<mundo>.txt`, por esta ordem.)

## As dimensões (r110 → r111p)

Cairam: **I1 abstenção −21** (64→43), **M4 −17**, **F3 multi-hop −13**, **F2 actualizações −11**,
**I4 interferência −9**, A2 −8, F4 −7. Subiram: F1 +4, T2 +5, I2 +5, M3 +6. **Nenhuma dimensão é
pior com p de Holm < 0,05** (o mais baixo é F2 com 0,06), e nenhuma sobe com p < 0,05. O veredicto
vem todo do geral.

## A aterragem da mudança — o texto saiu, o giro não

`g1e-numeros.tsv` e a contagem nas sessões das perguntas (`runs/<mundo>/<ronda>/qsessions`):

| | r110 | r111 | r111r | **r111p** |
|---|--:|--:|--:|--:|
| linhas `matches:` | 0 | 4517 | 0 | **0** |
| respostas `(all N com …)` | 0 | 0 | 952 | **0** |
| respostas `nothing.` | 465 | 442 | 567 | **629** |
| perguntas que procuram com `when`/`as_of` | 146 | 231 | 193 | **206** |
| chamadas por pergunta | 5,3 | 6,5 | 6,0 | **6,3** |
| respostas cortadas pelo teto | 112 | 160 | 160 | **162** |
| `FALSE_UNKNOWN` | 22 | 36 | 34 | **26** |

As duas regras saíram do texto e vê-se: zero `matches:`, zero `(all `. O efeito é **mais giro**,
não menos — chamadas por pergunta a subir face à r111r, `nothing.` +62, perguntas com data +13,
cortadas 162. O `FALSE_UNKNOWN` aproxima-se da 1.1.0 (26 contra 22) mas as cortadas não descem.

O **A15 quase não foi exercido**, como o `goal.md` dizia: `read as saved except` aparece **4 vezes
nas 940 respostas** (0 A-en, 0 B-pt, 1 C-ar, 3 D-ja) e nenhuma mensagem passou os 16 000
caracteres. Quem mede o A15 é o G3.

## Correccção (11/12, 06:22) — a queda é a parte 1, não o tronco

Escrevi acima que os 4,5 pontos pertenciam ao tronco depois da etiqueta. **Está errado, e a check é
de três linhas:**

```
$ for r in v1.1.0 main 111-rc 111-rc2 111-p; do git grep -c "Not in the block" $r -- src/pi/protocol.ts; done
v1.1.0: 1    main: 1    111-rc: 0    111-rc2: 0    111-p: 0
```

As duas frases de busca **saíram nos três braços**: o A13 tirou-as quando entrou, a revisão não as
pôs de volta, e a `111-p` cortou-as de propósito. O que os três têm em comum, para além do tronco, é
a **parte 1** — e é com ela que a queda coincide. Só tinha comparado a máquina do recall (`matches:`,
cobertura, conjunto fechado) e a lista de commits, sem olhar para o texto fixo.

O tronco também não se defende pelos números: o A9 disparou **4 vezes em 940 respostas**
(`nothing (same search as before).` no `g1d-calls.jsonl`: 1 no A-en, 3 no C-ar), o radical japonês só
age em japonês (o `learn.ts` acrescenta o mapa J; nenhuma terminação mudou) e mesmo assim A-en, B-pt
e C-ar caíram, e o `dbce79b` não muda comportamento.

Fica a leitura do revisor: **a regra não começava a espiral, terminava-a.** «uma vez mais com outras
palavras, e então «não sei»» é o que fecha a busca de uma pergunta sem resposta; sem ela o modelo
rebusca para sempre — I1 −21, `nothing.` 465 → 629, cortadas 112 → 162, perguntas com data 146 → 206.
**A parte 1 sai, as duas frases ficam no PROTOCOL e na descrição do recall como na 1.1.0, e o B1+B2
não as pode cortar.** O resto do A13 era neutro.

## O que a `111-p` era, para registo

Em `src/`, `v1.1.0..111-p` são quatro commits:

| commit | o que faz |
|---|---|
| `171874c` | japonês: verbo conjugado acha a regra (radical kanji + kana) — `learn.ts` +84 |
| `dbce79b` | três helpers marcados como o que são, para os testes |
| `930f387` | **A9**: uma busca que não achou nada, refeita, diz isso — `recall.ts` +22 |
| `da13668` | a parte 1 (−140 caracteres no PROTOCOL, −145 na descrição do recall) + **A15** (`lenient.ts` +209) |

Não tem a máquina do A13 no recall (cobertura, conjunto fechado, datas) nem o A17, A18, A19, A20 —
esses estão na `111-rc`/`111-rc2`. Marca 73%, o mesmo que a candidata com tudo. Os três braços do
1.1.1 — r111 (A13 inteiro), r111r (revisada), r111p (sem a máquina, com as duas regras cortadas) —
estão a ±0,6 uns dos outros e todos 4,5 a 5,4 abaixo da etiqueta. **O único comportamento que os
três partilham e a 1.1.0 não tem é a ausência das duas frases.**

O **A15** continuou quase sem ser exercido (4 avisos em 940) e é igual em `111-p` e `111-q`, por isso
não interfere no G1f; quem o mede é o G3.

## O que se corre agora — o G1f, e os bissects não correm

Abaixo estava a propor dois bissects do tronco (`111-s` sem o A9, `111-u` sem o radical, ~8 h).
**Não correm.** O **G1f** (~3,5 h) mede a base sem a parte 1 e dá ao G1c e ao G1b o ponto de partida
de que precisam:

- **`111-q`** = main (A9 + radical) + **A15** + `FB_PROJECT` + o runner e a smoke com a checagem da
  memória (`b7deddc`), **com o PROTOCOL e a `RECALL_DESCRIPTION` da main** — as duas regras intactas.
  Em `src/` são dois ficheiros sobre a main: `lenient.ts` (+209) e `extension.ts` (+30). `npm test`
  114/114; smoke 23 ok.
- **`framepi-r111q`** nos 4 mundos, temperatura 0, proxy 18081, `meta.json` com o `project`.
- **r110 × r111q** decide; **r111p × r111q** é o efeito da parte 1 isolada.
- **Critério:** o intervalo de 95% passa por zero ou fica acima. Empata → a base está limpa e o G1c e
  o G1b comparam contra o `r111q`. Perde → aí sim um bissect, começando pelo radical japonês **só no
  D-ja** (~1 h), o único item do tronco capaz de mexer num mundo inteiro.

**Não lanzo a 1.1.1 enquanto o geral não passar por zero contra a 1.1.0.**
