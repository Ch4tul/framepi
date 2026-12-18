# Classificação — o placar core (sem o M3)

Margem 0.03; veredicto de não inferioridade com o método do bench (média das diferenças por dimensão, bootstrap 2 000, Holm).

Placar **como no compare do g3** (grupo a grupo, dimensões com o mesmo peso). O `core`
(sem o M3) vai a seguir, entre parênteses, porque é o que o `table` do bench usa entre
sistemas diferentes. O comando dos intervalos é o `report.compare` do bench, o mesmo do
`framebench compare`, com a margem dada.

| sistema | A-en | B-pt | os juntos |
|---|--:|--:|--:|
| **q-none** | 13.5 (14.4) | 36.0 (35.1) | **24.7** (24.7) · média de 2 |
| **q-bm25** | 69.6 (67.5) | 66.1 (65.0) | **67.8** (66.2) · média de 2 |
| **q-search** | 74.0 (73.9) | 73.7 (78.6) | **73.8** (76.3) · média de 2 |
| **q-full** | 78.9 (78.6) | – | **78.9** (78.6) · média de 1 |
| **framepi-110** | 79.7 (79.5) | 80.1 (79.8) | **79.9** (79.7) · média de 2 |
| **framepi-111** | 81.5 (81.4) | 81.8 (80.6) | **81.7** (81.0) · média de 2 |

## `framepi-111` contra o rival de busca

| mundo | placar do rival | placar do framepi | diferença | 95% | veredicto |
|---|--:|--:|--:|---|---|
| A-en | 73.9 | 81.4 | +7.5 | +1 … +13 | **PASS** |
| B-pt | 78.6 | 80.6 | +2.0 | -5 … +9 | **INCONCLUSIVE** |

### O mesmo compare com o placar todo (com o M3, como no g3)

| mundo | placar do rival | placar do framepi | diferença | 95% | veredicto |
|---|--:|--:|--:|---|---|
| A-en | 74.0 | 81.5 | +7.6 | +2 … +13 | **PASS** |
| B-pt | 73.7 | 81.8 | +8.1 | +2 … +15 | **PASS** |

### Os juntos
| **os 2 juntos** | 76.3 | 81.0 | +4.7 | -0 … +10 | **PASS** |

Dimensões em que o framepi é **melhor** / **pior** (Holm p<0,05):  · nenhuma dimensão pior
