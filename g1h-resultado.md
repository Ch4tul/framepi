# G1h — o r110 outra vez, e a base outra vez: o −7 do árabe era uma tiragem baixa

Medido 12/12 22:13 → 13/12 00:53 UTC. Quatro rondas novas, todas com 235 respostas e todas a abrir a
mesma memória que a ronda que repetem (`p:0e25349649d28941` no C-ar, `p:96122a43b39d985f` no D-ja).

| ronda | o que é | mundo |
|---|---|---|
| `framepi-r110b` | a extensão da etiqueta 1.1.0 (`/root/fp-110`, `8286ee3` + o enxerto do `FB_PROJECT`), outra vez | C-ar e D-ja |
| `framepi-r111q2` | o mesmo código da base (`/root/fp-r111q`), outra vez | C-ar |

## O número que muda a leitura

**No C-ar, o mesmo código da base fez 60% numa ronda e 69% na outra** (`g1h-ruido-base-C-ar.md`:
+8,9 pontos, 95% +3,6 … +14,1, **PASS**). Uma única repetição do mesmo código com a mesma memória, à
temperatura 0, move **nove pontos** neste mundo. O `r111q` foi uma tiragem baixa, não uma queda.

Do lado de trás, o r110 repetiu quase igual: 67% → 69% (+2,2, 95% −4,0 … +8,4, INCONCLUSIVE).

| mundo | 1.1.0 | 1.1.0 repetida | base | base repetida |
|---|--:|--:|--:|--:|
| C-ar | 67 | **69** | 60 | **69** |
| D-ja | 71 | **71** | 65 | — |

## Com duas rodadas de cada lado

`bench/runner/mean-compare.py` — cada grupo vale a média das duas rondas do seu lado, bootstrap de
2 000 como o `compare` do bench (`g1h-media-C-ar.md`):

> (r110 + r110b) 68% → (r111q + r111q2) 65%: **−3,6 pontos (95% −7,7 … +0,7, 196 grupos) → INCONCLUSIVE**

Continua a haver uma queda no ponto estimado, mas o intervalo atravessa o zero e **não se pode
atribuir nada a nenhuma mudança do `src` com estas perguntas**.

## As perdas estáveis: duas perguntas

`bench/runner/stable-losses.py` (`g1h-perdas-C-ar.md`), o teste que a tua regra manda correr:

| | |
|---|--:|
| perguntas com resultado nas quatro rondas | 234 |
| **mudam entre duas rondas do mesmo código** | **51** |
| estáveis (os dois lados concordam dentro de si) | 183 |
| **perdas estáveis** (as duas 1.1.0 acertam, as duas bases erram) | **2** |
| espelho (as duas bases acertam, as duas 1.1.0 erram) | 1 |

As duas perdas estáveis são `F3.035@end` e `T2.111@end`, e as duas morrem da mesma maneira: classe
`FORMAT` com `capped: calls` — **estouraram o tecto de 24 chamadas antes de escreverem `ANSWER:`**.
Uma delas nem foi cortada na 1.1.0; na base foi. Não há ali uma mudança de comportamento da memória,
há perguntas no limite do tecto.

## O tecto: a coluna nova separa o giro da memória

O `framebench compare` e o `score` passaram a trazer, ao lado do placar, quantas perguntas bateram no
tecto de 24 chamadas e **o mesmo placar sem elas** (a coluna pedida na linha do framebench-2; fica
em `bench/framebench/report.py`, com o check no `selftest`). Os quatro pares desta corrida:

| par | placar inteiro | **sem as cortadas** |
|---|---|---|
| C-ar · r110 × r110b | 67 → 69 (+2,2) | **88 → 89** |
| C-ar · r111q × r111q2 (mesmo código) | 60 → 69 (**+8,9**) | **84 → 88** |
| D-ja · r110 × r110b | 71 → 71 (+0,7) | **90 → 87** |
| D-ja · r110b × r111q | 71 → 65 (**−5,9, FAIL**) | **87 → 88** |

**E o A9, acabado (`g1s-vs-q.md`):** sem o aviso, `r111q` × `r111s` deu **+4,9 (−1,5 … +11,3, PASS)** e
as cortadas caíram de 53 para 43. Mas a base repetiu-se a si mesma em +8,9 no mesmo mundo, e **sem as
perguntas cortadas a diferença é 84% → 85%** — o A9 muda *quem* gasta as 24 chamadas, não o que a
memória sabe. O que fica dele é o que ele sempre prometeu: ~7 perguntas a menos a espiralar no vazio
(43 contra a média de 50 das duas rondas da base), não pontos.

Duas coisas aqui, e as duas importam:

1. **A queda que sobra no D-ja é o tecto.** Com as perguntas cortadas fora, o `r110b × r111q` passa de
   −5,9 (FAIL) para **+1**. Não é a memória a responder pior: são perguntas que gastaram as 24 chamadas
   e chegaram sem `ANSWER:` — o `FORMAT` que as pontua como resposta errada.
2. **O ruído também é em parte o tecto.** A repetição da base no C-ar cai de +8,9 para +4 quando as
   cortadas saem: metade do que parecia sinal era giro. Ainda resta ruído, mas o tecto é a maior parte.

| mundo | cortadas 1.1.0 | 1.1.0 repetida | base | base repetida |
|---|--:|--:|--:|--:|
| C-ar | 44 (19%) | 45 (19%) | 53 (23%) | 47 (20%) |
| D-ja | 42 (18%) | 40 (17%) | 52 (22%) | — |

A base corta ~+3 pontos percentuais de perguntas no C-ar e +4 no D-ja. É o único sinal que aparece dos
dois lados repetidos — e é dele que trata a coluna, não do `FORMAT` escondido na tabela por dimensão.

## O que fica excluído, com o número ao lado

| coisa | teste | resultado |
|---|---|---|
| a parte 1 (regras fora do protocolo) | r111p → r111q (G1f) | **+1,1 (−2,0 … +4,3)** — dentro do ruído, fica |
| o radical do japonês | r111q → r111u, só D-ja (G1u) | **+1,0 (−3,9 … +5,7)** — excluído |
| o A9 (não repetir a mesma busca) | `r111s`, completo: 235/235 | `r111q` × `r111s`: **60% → 65% (+4,9, 95% −1,5 … +11,3, PASS)**; cortadas **53 → 43**; **sem as cortadas: 84% → 85%** |
| o A15 (save tolerante) | 9 avisos em 940 (G1f) | não morde no bench |
| o ambiente | `g1g-ambiente.md` | o `llama-server` é o mesmo processo há 5 d 9 h; nunca reiniciou, as flags são as que serviram o r110 |

## O que eu digo ao critério

O G1c pede `r111q → r111r ≥ +4,5`. Isso não se mede com uma ronda de cada lado: **o ruído de uma
repetição é de ±9 no C-ar e ±5 no D-ja**. Ou o critério passa a comparar médias de duas rondas
(o `mean-compare.py` já o faz), ou não há julgamento possível — a própria palavra "ruído", que o
critério usa, tem hoje uma medida: **é maior do que a margem de 3 pontos**.
