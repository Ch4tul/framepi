# G1 — a 1.1.1 responde pior às mesmas perguntas sobre a mesma memória

Corrida: 9-10/12/2026, `runs/r111-drive.sh` + `runs/r111-noise.sh` + `runs/r111-temp.sh`, um
llama.cpp (`--parallel 1`), modelo `avalon/qwen3.8-flash-next-avalon` atrás do
`runs/nothink-proxy.py` (18081). Tudo são **replays**: `--replay runs/<mundo>/framepi` copia a
memória (`memory-mid`, `memory-end`), o log, as tarefas e o workspace da rodada da calibração e
volta a fazer as 235 perguntas do meio e do fim. Não se vivem dias: o que muda é só o código à
hora de responder. Perguntas do meio sobre a memória do meio, as do fim sobre a final, nos dois
lados (`bench/runner/pi-run.ts:640`).

| sistema | código | temperatura |
|---|---|--:|
| `framepi` | 1.1.0, vivido (a calibração) | 0 |
| `framepi-r110` | 1.1.0 (`8286ee3` + `FB_PROJECT` enxertado no worktree do bench) | 0 |
| `framepi-r111` | 1.1.1 candidate (`5cc2942`, A13 + A15) | 0 |
| `framepi-r111b` | 1.1.1 candidate, outra vez — a régua | 0 |
| `framepi-r111t` | 1.1.1 candidate à temperatura do uso (1,0 — o pi nunca manda temperatura) | 1,0 |

## O resultado

`g1-memoria.md` — 1.1.0 → 1.1.1, 4 mundos, 784 grupos:

> Overall 72% → 67%: **−5,1 pontos (95%: −8,2 … −1,9)** → **FAIL**

Nenhuma dimensão é pior sozinha depois de Holm (todos os p = 1,00); o que cai é a média. As maiores
quedas por dimensão: I1 abstenção −18, F3 multi-hop −13, A2 preferências −12, I4 interferência −9,
M1 −7, M2 −8; sobem M4 +8 e I2 +2.

Mundo a mundo, `runs/<mundo>/score-r111.txt` (vivido / 1.1.0 no replay / 1.1.1 no replay):

| mundo | 1.1.0 vivido | 1.1.0 replay | 1.1.1 replay | 1.1.0→1.1.1 |
|---|--:|--:|--:|--:|
| A-en | 78% | 78% | 79% | **+1** |
| B-pt | 68% | 72% | 65% | **−7** |
| C-ar | 69% | 67% | 58% | **−9** |
| D-ja | 68% | 71% | 64% | **−7** |

## As duas réguas do ruído

| comparação | resultado |
|---|---|
| `g1-ruido.md` — 1.1.1 → 1.1.1 outra vez, temp 0 (392 grupos) | **−2,5 (95%: −6,0 … +0,8)** |
| `g1-temp.md` — 1.1.1 → 1.1.1 à temperatura de uso (392 grupos) | **+1,5 (95%: −3,0 … +6,3)** |

O mesmo código, na mesma memória, move-se 2,5-4 pontos entre duas rondas e o intervalo de uma
comparação destas é ±6. Ainda assim, o −5,1 do 1.1.1 tem o intervalo **inteiro** abaixo de zero
(−8,2 … −1,9) e é maior do que o ruído observado nas duas réguas: **a 1.1.1 perde**, não é jogo de
uma ronda. A dúvida honesta é o tamanho, não o sinal.

## O control: o replay não favorece ninguém

O `framepi-r110` é a 1.1.0 a responder às mesmas perguntas sobre a mesma memória; comparado com a
mesma 1.1.0 *vivida*, mexe −2 … +4 (média +1,3). Logo o replay não puxa a nota para cima nem para
baixo, e a diferença do par r110/r111 é mesmo do código.

## Sanidade (`g1-check-runs.txt`)

Turnos a subir nos mundos novos (195/197 no A-en e D-ja do r111t), `sessions_with_reasoning` 0 em
todos, zero `cannot resume`, nenhuma mensagem acima do tecto nos runs novos (máximo 5 723 e 2 036
caracteres). Os valores acima de 16 000 que aparecem no ficheiro são de runs antigos, anteriores ao
tecto de ferramentas.

## O que fica por explicar

A queda não está numa dimensão; está em todo o lado e é pior nos mundos não-ingleses (C-ar −9,
D-ja −7, B-pt −7; A-en +1). As hipóteses, por ordem do que mexe no responder:

1. **A15 (o guarda tolerante)** — `docs/A15-LENIENT-SAVE`: notas a mais no bloco podem tapar as
   certas. Não devia mexer no responder, mas o `qmem` copiado é o da 1.1.0, por isso o que muda é
   só a leitura.
2. **A13 (o bloco que viaja)** — `docs/BACKLOG.md`, A13: menos chamadas de ferramenta
   por resposta (6 s/pergunta no r111t contra 10 s no r111), o que também muda o que o modelo vê.
3. **A ordem dos termos / conserto do `framepi_recall`** (`7080611`, "a word that points is not a
   label") — é o que mais provavelmente explica a diferença por idioma.

Próximo passo sugerido: pegar nas perguntas que o r110 acertou e o r111 errou (são ~40 nos 4 mundos)
e ver o que o bloco de cada uma continha nos dois lados — o `qsessions` está guardado, por isso é
comparável mensagem a mensagem sem correr nada.
