# Classificação — o placar core (sem o M3)

Margem 0.03; veredicto de não inferioridade com o método do bench (média das diferenças por dimensão, bootstrap 2 000, Holm).

Placar **como no compare do g3** (grupo a grupo, dimensões com o mesmo peso). O `core`
(sem o M3) vai a seguir, entre parênteses, porque é o que o `table` do bench usa entre
sistemas diferentes. O comando dos intervalos é o `report.compare` do bench, o mesmo do
`framebench compare`, com a margem dada.

| sistema | A-en | C-ar | D-ja | os juntos |
|---|--:|--:|--:|--:|
| **q-none** | 13.5 (14.4) | – | – | **13.5** (14.4) · média de 1 |
| **q-bm25** | 69.6 (67.5) | – | – | **69.6** (67.5) · média de 1 |
| **q-search** | 74.0 (73.9) | – | – | **74.0** (73.9) · média de 1 |
| **q-full** | 78.9 (78.6) | – | – | **78.9** (78.6) · média de 1 |
| **framepi-110** | 79.7 (79.5) | 69.4 (67.9) | 60.2 (58.1) | **69.8** (68.5) · média de 3 |
| **framepi-111** | 81.5 (81.4) | 69.7 (67.7) | 79.4 (78.5) | **76.9** (75.9) · média de 3 |

## `framepi-111` contra o rival de busca

| mundo | placar do rival | placar do framepi | diferença | 95% | veredicto |
|---|--:|--:|--:|---|---|
| A-en | – | – | – | falta uma ronda | – |
| C-ar | – | – | – | falta uma ronda | – |
| D-ja | – | – | – | falta uma ronda | – |

### O mesmo compare com o placar todo (com o M3, como no g3)

| mundo | placar do rival | placar do framepi | diferença | 95% | veredicto |
|---|--:|--:|--:|---|---|

### Os juntos
