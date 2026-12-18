# Classificação — o placar core (sem o M3)

Margem 0.03; veredicto de não inferioridade com o método do bench (média das diferenças por dimensão, bootstrap 2 000, Holm).

Placar **como no compare do g3** (grupo a grupo, dimensões com o mesmo peso). O `core`
(sem o M3) vai a seguir, entre parênteses, porque é o que o `table` do bench usa entre
sistemas diferentes. O comando dos intervalos é o `report.compare` do bench, o mesmo do
`framebench compare`, com a margem dada.

| sistema | A-en | os juntos |
|---|--:|--:|
| **q-none** | 13.5 (14.4) | **13.5** (14.4) |
| **q-bm25** | 69.6 (67.5) | **69.6** (67.5) |
| **q-search** | 74.0 (73.9) | **74.0** (73.9) |
| **framepi-110** | 79.7 (79.5) | **79.7** (79.5) |
| **framepi-111** | 81.5 (81.4) | **81.5** (81.4) |

## `framepi-111` contra o rival de busca

| mundo | placar do rival | placar do framepi | diferença | 95% | veredicto |
|---|--:|--:|--:|---|---|
| A-en | 73.9 | 81.4 | +7.5 | +1 … +14 | **PASS** |

### O mesmo compare com o placar todo (com o M3, como no g3)

| mundo | placar do rival | placar do framepi | diferença | 95% | veredicto |
|---|--:|--:|--:|---|---|
| A-en | 74.0 | 81.5 | +7.6 | +2 … +14 | **PASS** |

### Os juntos
| **os 1 juntos** | 73.9 | 81.4 | +7.5 | +1 … +14 | **PASS** |

Dimensões em que o framepi é **melhor** / **pior** (Holm p<0,05):  · nenhuma dimensão pior
