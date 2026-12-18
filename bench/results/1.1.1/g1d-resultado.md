# G1d — a revisão do A13 não recupera a queda (candidata `111-rc2` = `5cc2942` + `a13-rev.diff`)

Corrida 2026-12-10, 05:45 → 09:15 UTC (`runs/g1d-drive.sh`), um llama.cpp (`--parallel 1`),
`avalon/qwen3.8-flash-next-avalon` atrás do `runs/nothink-proxy.py` (18081), temperatura 0.
São **replays**: `--replay runs/<mundo>/framepi` copia a memória, o log, as tarefas e o workspace da
rodada da calibração e refaz as 235 perguntas do meio e do fim, sem viver os dias. Verificado: os
três replays de cada mundo abriram o **mesmo `project`** (`p:bf3ec6c0…`, `p:41f87247…`,
`p:0e253496…`, `p:96122a43…`), por isso r110, r111 e r111r responderam sobre a mesma memória e a
diferença é só o código à hora de responder.

## O que decide (`g1d-memoria.md`, 784 grupos, os 4 mundos juntos)

> framepi-r110 → framepi-r111r: Overall 72% → 67%: **−4,5 pontos (95%: −7,7 … −1,1) → FAIL**

O critério do G1d (`goal.md`): o intervalo de 95% passa por zero ou fica acima. **Não passa**: está
inteiro abaixo de zero. Contra a candidata do G1 (`g1d-vs-r111.md`): **+0,6 (95% −2,7 … +3,9)** —
a revisão quase não recuperou nada dos −5,1 do G1.

| mundo | 1.1.0 replay (r110) | 1.1.1 (r111) | 1.1.1 revisada (r111r) | r110 → r111r |
|---|--:|--:|--:|--:|
| A-en | 78% | 79% | **74%** | −4 |
| B-pt | 72% | 65% | **69%** | −3 |
| C-ar | 67% | 58% | **64%** | −3 |
| D-ja | 71% | 64% | **62%** | −9 |

A revisão deu aos dois mundos que tinham caído mais (B-pt +4, C-ar +6 face à r111) e tirou aos dois
que estavam bem (A-en −5, D-ja −2). Nenhum mundo acima do −5 do critério; o D-ja passa-o.

## Os números por ronda (`g1d-numeros.tsv`, totais dos 4 mundos)

| | cortadas no teto | `FALSE_UNKNOWN` | perguntas com `when`/`as_of` | chamadas/pergunta (média) | respostas do recall com `(all N with` |
|---|--:|--:|--:|--:|--:|
| r110 (1.1.0) | **112** | **22** | **146** | 5,23 | 0 |
| r111 (1.1.1, G1) | 160 | 36 | 231 | 6,47 | 0 |
| **r111r (revisada)** | **160** | **34** | **193** | 6,04 | **952** |
| critério | ≤ 130 | ≤ 26 | perto de 146 | — | — |

A régua do ruído do G1, para ler estas diferenças: o mesmo código outra vez (r111b) fez **71**
cortadas no D-ja onde a r111 fez 58, e à temperatura de uso (r111t) fez 54 com 19 `FALSE_UNKNOWN`.
Ou seja, ±13 cortadas por mundo e ±7 abstenções erradas são ruído; o que aqui não é ruído é o
total das cortadas não ter descido **nada** (160 → 160) e os `FALSE_UNKNOWN` continuarem 12 acima
da 1.1.0 (34 contra 22), com o A-en a subir 7 → 10.

## O que a revisão mudou de facto, e o que não explicou

Mudou, e vê-se nas chamadas (`g1d-calls.jsonl`):

- nenhuma resposta traz `matches:`; o conjunto fechado aparece como `(all N with …)` em 952
  respostas do recall (A-en 135, B-pt 200, C-ar 377, D-ja 240);
- a caça à data arrefece: perguntas com `when`/`as_of` de 231 para **193** (a 1.1.0 fez 146);
- as chamadas por pergunta descem um pouco (A-en 3,36→3,11; B-pt 4,94→3,94; C-ar 8,77→8,23;
  D-ja 8,79→8,88).

Mas a queda não era só daquilo. As perguntas cortadas não baixaram — e são elas que levam as
perdas: 63 das 83 perguntas perdidas morreram no teto, sem escrever resposta — e as dimensões que se movem são
as mesmas do G1: **F2 −9, F3 −10, F4 −7, M2 −12, I1 −14**, com I2 +5 e I4 +0. Nenhuma dimensão é
pior sozinha depois de Holm (o mais perto é F2 p = 0,62 e F4 p = 0,96): o que cai é a média, e o
intervalo da média está abaixo de zero em ambos os G1 (−8,2…−1,9) e G1d (−7,7…−1,1).

Nas perguntas que a 1.1.0 acertou e a revisada errou (**83** no total, `g1d-sessions.tsv`, com as
sessões dos dois lados), 63 saem com a classe `FORMAT` — e **as 63 têm `capped_r111r=True`**. No G1
era igual: das 69 `FORMAT`, 69 cortadas. **`FORMAT` aqui não é a resposta mal embrulhada: é o teto
de chamadas.** O modelo girou até às 24 chamadas e nunca escreveu a linha `ANSWER:`, por isso o
scorer não tinha `ANSWER:` para classificar e pôs `FORMAT`. O que perde estas perguntas é o giro, e
o giro não baixou (160 → 160). As perdas que são resposta são outras: **15 `FALSE_UNKNOWN`**, 3
`OTHER`, 1 `HEDGE`, 1 `HYPOTHESIS`.

Uma coisa visível nas fixtures regravadas e que vale rever: dentro de um conjunto fechado, um grupo
de versões sai mais-nova-primeiro, o que se sobrepõe à ordem "mais antiga primeiro" quando há muitas
notas da mesma relação a diferir por um valor (três `task(owner=ana, due=2026-12)` com
`note=one|two|three` tornam-se "versões" de uma coisa e saem `#51 #50 #49`, com dias). É a regra
escrita, mas três tarefas distintas como versões de uma só não é um facto — é uma escolha.

## O que o `goal.md` já diz para este caso

> Se o `compare` empatar, o A13 revisado entra; se perder de novo, o A13 sai da 1.1.1 inteiro e a
> parte 1 (tirar as regras) vai sozinha para um G1 próprio.

Perdeu de novo, com o intervalo abaixo de zero nos dois testes. O caminho escrito é: **o A13 sai da
1.1.1 inteiro**, e a parte 1 — tirar as duas regras de busca do protocolo e da descrição do recall —
vai sozinha para um G1 próprio, que é a única parte que nunca esteve em causa (é texto, não
resposta). As peças que ficam de fora e que podem voltar cada uma ao seu teste: o conjunto fechado
(A13.3), o dia nas versões (A13.5), as dicas no fim do pedido (A13.6).

## Sanidade (`g1d-check-runs.txt`)

235 respostas nos 4 mundos, `cut_lines` 0, `sessions_with_reasoning` 0/259 em todos, zero
`cannot resume`, mensagens máximas de 5 723 / 2 446 / 1 445 / 2 036 caracteres, nenhuma resposta
para além do tecto de 24 chamadas dado antes de o tecto existir.
