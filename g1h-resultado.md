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

## O tecto, que é a única coisa que se moveu de forma consistente

| mundo | cortadas 1.1.0 | cortadas 1.1.0 repetida | cortadas base | cortadas base repetida |
|---|--:|--:|--:|--:|
| C-ar | 44 (19%) | 45 (19%) | 53 (23%) | 47 (20%) |
| D-ja | 42 (18%) | 40 (17%) | 52 (22%) | — |

A base corta ~+3 pontos percentuais de perguntas no C-ar e +4 no D-ja. É pouco, é o único sinal que
aparece dos dois lados repetidos, e é onde o framebench-2 devia pôr uma coluna própria em vez de o
`FORMAT` esconder.

## O que fica excluído, com o número ao lado

| coisa | teste | resultado |
|---|---|---|
| a parte 1 (regras fora do protocolo) | r111p → r111q (G1f) | **+1,1 (−2,0 … +4,3)** — dentro do ruído, fica |
| o radical do japonês | r111q → r111u, só D-ja (G1u) | **+1,0 (−3,9 … +5,7)** — excluído |
| o A9 (não repetir a mesma busca) | `r111s`, parado aos 188/235 | 20% de cortadas contra 23% da base, 7,87 chamadas por pergunta contra 8,46 — **sem o A9 a modelo repete buscas vazias (25 sessões com 3+) mas não explode**; não pontuei, o directório é `framepi-r111s-parcial` |
| o A15 (save tolerante) | 9 avisos em 940 (G1f) | não morde no bench |
| o ambiente | `g1g-ambiente.md` | o `llama-server` é o mesmo processo há 5 d 9 h; nunca reiniciou, as flags são as que serviram o r110 |

## O que eu digo ao critério

O G1c pede `r111q → r111r ≥ +4,5`. Isso não se mede com uma ronda de cada lado: **o ruído de uma
repetição é de ±9 no C-ar e ±5 no D-ja**. Ou o critério passa a comparar médias de duas rondas
(o `mean-compare.py` já o faz), ou não há julgamento possível — a própria palavra "ruído", que o
critério usa, tem hoje uma medida: **é maior do que a margem de 3 pontos**.
