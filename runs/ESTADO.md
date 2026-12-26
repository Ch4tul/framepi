# ESTADO da calibração — depois do desligamento na tomada

Escrito por mim a 2026-12-04, ~03:07 UTC. Registo do que aconteceu, do que decidi e do que está a
correr. Ordem seguida: `bridge/framebrnch/Nova pasta/ordem-crash.md`.

## O que aconteceu

- O PC foi desligado na tomada ~23:25 de 03/12, a meio da calibração. A cadeia morreu com ele,
  incluindo o ciclo de `framepi_recall` que corria nessa altura (a pergunta do `chess open 2027
  venue`, que estava a ~6 h).
- Nada foi escrito entre as 23:25 e as 02:57 de 04/12.

## 1. Patch do runner

`git apply --3way "/root/bridge/framebrnch/Nova pasta/runner-crash-safe.diff"` → aplicou limpo os 5
ficheiros (`bench/framebench/report.py`, `bench/runner/check-runs.py` novo, `fake-openai.py`,
`pi-run.ts`, `smoke.sh`).

`bash bench/runner/smoke.sh` → **11 ok** (o 11.º é `loops stopped at the cap`).

Higiene do repositório: `npx tsc --noEmit` limpo, `npm test` 106/106, `npm run bench:selftest` 0
problems.

Commit `ebd8169 runner: crash-safe resume; a cap on tool calls per message`, empurrado
(`7b02132..ebd8169` → `origin/main`).

## 2. Diagnóstico — `python3 bench/runner/check-runs.py runs` (antes do --fix)

```
A-en/framepi           24 days lived, mid questions asked
                       turns=195 answers=213 cut_lines=0 tokens_per_answer=95 tok/s=6.7 sessions_with_reasoning=0/239
                       tool calls per answer (answers under 2 min): max=43 | answers capped=0 | answers past the cap of 24 given before it existed=5 (F3.040@end, F3.043@end, F3.045@end, F4.066@end, F4.075@end)
A-en/try               finished
                       turns=195 answers=6 cut_lines=0 tokens_per_answer=110 tok/s=74.7 sessions_with_reasoning=30/30
                       tool calls per answer (answers under 2 min): max=2 | answers capped=0 | answers past the cap of 24 given before it existed=0
B-pt/framepi           0 days lived
                       turns=0 answers=0 cut_lines=0 tokens_per_answer=0 tok/s=0.0 sessions_with_reasoning=0/1
C-ar/framepi           day 0 cut before the runner kept each day's start: cannot resume
                       turns=1 answers=0 cut_lines=0 tokens_per_answer=0 tok/s=3.5 sessions_with_reasoning=0/1
C-ar/try               finished
                       turns=196 answers=6 cut_lines=0 tokens_per_answer=110 tok/s=38.4 sessions_with_reasoning=0/30
                       tool calls per answer (answers under 2 min): max=6 | answers capped=0 | answers past the cap of 24 given before it existed=0
D-ja/try               finished
                       turns=202 answers=6 cut_lines=0 tokens_per_answer=132 tok/s=20.0 sessions_with_reasoning=0/31
                       tool calls per answer (answers under 2 min): max=8 | answers capped=0 | answers past the cap of 24 given before it existed=0
```

Leituras:

- `A-en/framepi`: dias vividos (24/24), perguntas do meio feitas, 213 respostas, **0 sessões com
  raciocínio**, `tool calls per answer (answers under 2 min): max=43`, 5 respostas anteriores ao teto
  acima de 24 chamadas.
- `A-en/try`: **30/30 sessões com raciocínio** — é o ensaio de antes da correção do thinking.
- `C-ar/framepi`: `day 0 cut before the runner kept each day's start: cannot resume`.
- `B-pt/framepi`: 0 dias (o `drive.sh` antigo saltou este mundo quando um processo morreu).
- `C-ar/try`, `D-ja/try`: completos, 0 sessões com raciocínio.

## 3. Raciocínio

- `~/.pi/agent/models.json` continua com `thinkingLevelMap.off = "none"`; o backup
  `models.json.bak-framebench` está lá. **Não foi preciso refazer a correção.**
- Pedido directo ao modelo (`reasoning_effort: "none"`, temperatura 0): `content: 'READY'`,
  `reasoning_content: None`, 2 `completion_tokens`. Não volta raciocínio.
- Rodadas com raciocínio: só `A-en/try`. **Apagada** (`rm -rf runs/A-en/try`). Os números desse ensaio
  já estão registados em `calibracao.md` §2, por isso nada se perdeu do registo.
- `nothink-proxy.py` (para os controlos `q-none`/`q-oracle`) volta a ser ligado pelo próprio
  `drive.sh` se a porta 18081 não responder.

## 4. O teto

A linha `tool calls per answer (answers under 2 min): max=43` → **passa de 24**, logo, pela ordem,
`--cap-question = 2 × 43 = 86`, o mesmo valor para todas as rodadas. Aplicado no `run()` do
`drive.sh` (variável `CAPQ=86`).

O teto por turno ficou no default 60, medido: em `A-en/framepi` os turnos vividos usam mediana 2,
p95 6, **máximo 13** chamadas — o teto de 60 não corta nada de legítimo.

Para o `check-runs` usar o teto que vai vigorar (e não o default 24) no `--fix`, escrevi
`"cap": {"question": 86, "turn": 60}` no `meta.json` de `A-en/framepi` — é exactamente a forma que o
runner grava ao retomar (`pi-run.ts:215`), por isso o valor vai ser reescrito igual quando a rodada
correr.

## 5. Limpeza — `python3 bench/runner/check-runs.py runs --fix`

```
A-en/framepi           24 days lived, mid questions asked
                       turns=195 answers=213 cut_lines=0 tokens_per_answer=95 tok/s=6.7 sessions_with_reasoning=0/239
                       tool calls per answer (answers under 2 min): max=43 | answers capped=0 | answers past the cap of 86 given before it existed=3 (F3.040@end, F3.045@end, F4.066@end)
                       3 answer(s) dropped: asked again under the cap on the next launch
B-pt/framepi           0 days lived
                       turns=0 answers=0 cut_lines=0 tokens_per_answer=0 tok/s=0.0 sessions_with_reasoning=0/1
C-ar/framepi           day 0 cut before the runner kept each day's start: cannot resume
                       turns=1 answers=0 cut_lines=0 tokens_per_answer=0 tok/s=3.5 sessions_with_reasoning=0/1
                       DELETED: it starts over on the next launch
C-ar/try               finished
                       turns=196 answers=6 cut_lines=0 tokens_per_answer=110 tok/s=38.4 sessions_with_reasoning=0/30
                       tool calls per answer (answers under 2 min): max=6 | answers capped=0 | answers past the cap of 24 given before it existed=0
D-ja/try               finished
                       turns=202 answers=6 cut_lines=0 tokens_per_answer=132 tok/s=20.0 sessions_with_reasoning=0/31
                       tool calls per answer (answers under 2 min): max=8 | answers capped=0 | answers past the cap of 24 given before it existed=0
```

Ou seja:

- `C-ar/framepi` **apagada** (cortada no dia 0 pelo runner antigo) → recomeça do zero.
- `A-en/framepi`: **3 respostas apagadas** (`F3.040@end` 112 chamadas, `F3.045@end` 2 756 chamadas,
  `F4.066@end` 338 chamadas) — os ciclos acima de 86. O runner volta a perguntá-las sob o teto.
- Ficaram as duas que estavam entre 24 e 86 e **não** eram ciclos: `F3.043@end` (74 chamadas) e
  `F4.075@end` (43 chamadas, 72 s — é o máximo legítimo). Isto é a razão de o teto ser 86 e não 24:
  com 24, o `--fix` deitava fora respostas normais.

## 6. Relançamento

```
setsid nohup bash runs/drive.sh > runs/drive.log 2>&1 < /dev/null &
```

Desta vez o log é aberto pelo próprio `drive.sh` (`exec >> runs/drive.log 2>&1`), para não depender
do shell que o lançou — foi por isso que o `drive.log` de ontem ficou com 0 bytes.

Primeira prova do teto, 6 minutos depois: `F4.066@end` — a pergunta que antes correu **1,11 h** —
voltou em **243 s**, com `capped: true` e sem `ANSWER:`. É o comportamento pedido: o ciclo é cortado
e conta como resposta sem resposta.

## 7. O que falta

| | |
| --- | --- |
| `A-en/framepi` | faltavam 22 perguntas do fim (213 de 225); a correr |
| `A-en/framepi-2` (o ruído) | por fazer |
| `B-pt`, `C-ar`, `D-ja` (framepi) | por fazer (`B-pt` e `C-ar` recomeçam do zero) |
| controlos `q-none`/`q-oracle` × 4 mundos | por fazer, pelo proxy |
| `none`, `bm25`, `full` × 4 mundos | por fazer |
| `score`, `compare` (o ruído), `table` → `runs/standings.md` | por fazer, no fim do `drive.sh` |

## Regras que segui nesta sessão

- Não mexi no Avalon nem no `llama-server`; nada de GPU além do único pedido de confirmação do
  raciocínio (2 tokens) que a ordem pediu.
- Não mexi em `src/` nem escrevi código em `bench/framebench/` — a alteração de `report.py` veio no
  patch do dono.
- Não perguntei nada; as decisões estão acima, com o número em que se apoiam.
- A guarda (opção B) vai para o backlog da 1.1.1 com spec antes do código; a C está descartada.

## 8. Verificação ~18 min depois do relançamento (03:18 UTC)

```
A-en/framepi           finished
                       turns=195 answers=235 cut_lines=0 tokens_per_answer=87 tok/s=6.3 sessions_with_reasoning=0/264
                       tool calls per answer (answers under 2 min): max=43 | answers capped=2 | answers past the cap of 86 given before it existed=0
B-pt/framepi           day 11 cut: will be lived again from its start
                       turns=102 answers=0 cut_lines=0 tokens_per_answer=0 tok/s=64.6 sessions_with_reasoning=0/13
C-ar/try               finished
                       turns=196 answers=6 cut_lines=0 tokens_per_answer=110 tok/s=38.4 sessions_with_reasoning=0/30
                       tool calls per answer (answers under 2 min): max=6 | answers capped=0 | answers past the cap of 24 given before it existed=0
D-ja/try               finished
                       turns=202 answers=6 cut_lines=0 tokens_per_answer=132 tok/s=20.0 sessions_with_reasoning=0/31
                       tool calls per answer (answers under 2 min): max=8 | answers capped=0 | answers past the cap of 24 given before it existed=0
```

- **`A-en/framepi` terminou**: 235 respostas (todas), `sessions_with_reasoning=0/264`,
  `cut_lines=0`, `answers capped=2` — os dois ciclos cortados pelo teto, e zero respostas antigas
  acima do teto. As 22 perguntas que faltavam (incluindo os ciclos) custaram ~15 min de parede,
  contra as ~11 h de ontem.
- **`B-pt/framepi` está a avançar**: dia 11 em curso, 102 turnos, e a linha `day 11 cut: will be
  lived again from its start` é o comportamento novo do runner — o dia em curso tem o início
  guardado, por isso um travamento revive-o do princípio sem duplicar a memória. Não é um erro.
- **`sessions_with_reasoning` está a 0** em todas as rodadas.
- **Nenhuma rodada mostra `cannot resume`.**

A cadeia segue sozinha: `A-en/framepi-2` (o ruído), depois `B-pt`, `C-ar`, `D-ja` do framepi, os
controlos pelo proxy, `none`/`bm25`/`full` nos quatro mundos, e no fim `score`, `compare` e `table`
para `runs/standings.md`. A partir daqui não acompanho: nada de polling, nada de pedidos ao modelo.

### Nota para quem ler os números da A-en/framepi

As duas perguntas cortadas pelo teto nesta rodada foram `F4.066@end` (243 s, 88 chamadas, sem
`ANSWER:`) e `I2.210@end` (389 s, 87 chamadas, sem `ANSWER:`) — a segunda **não tinha sido alcançada
ontem**, o que quer dizer que os ciclos não são só os quatro conhecidos; a contagem apanha os que a
rodada encontrar.

O `máx=13 009 s` que ainda aparece no resumo **não** é o teto a falhar: é uma resposta de **antes** do
teto (`F3.043@end`, 3,61 h com 74 chamadas), que ficou porque está dentro do teto de 86 e o `--fix`
só deita fora o que passa dele. Medido sob o teto, o pior caso visto foi **389 s**. A mediana
manteve-se em 3,4 s e o p90 em 8 s: o teto não tocou no que é normal.


## 9. Pausa a pedido do dono (04:02 UTC de 04/12) — GPU para o jogo

Pausa limpa. Matados por PID (com `pgrep`, porque um `pkill -f` meu já se tinha apanhado a si
próprio):

| processo | PID |
| --- | --- |
| `bash runs/drive.sh` | 1541 |
| `node bench/runner/pi-run.ts` (era o `B-pt/framepi`) | 2580 |
| `python3 runs/nothink-proxy.py` | 1543 (o `drive.sh` volta a ligá-lo quando precisar) |

Estado no momento da pausa, de `python3 bench/runner/check-runs.py runs`:

```
```

- **Nada se perdeu**: `cut_lines=0` em todas as rodadas — o corte calhou entre perguntas, não dentro
  de uma.
- `A-en/framepi`: **terminada** (235 respostas, 2 cortadas pelo teto, 0 sessões com raciocínio).
- `B-pt/framepi`: 24 dias vividos, perguntas do meio feitas, **71 linhas em `answers.jsonl`**
  (6 cortadas pelo teto, sem `ANSWER:`); faltam ~154. Ver a correção em §11.
- `C-ar/framepi` e `D-ja/framepi` ainda não começaram (recomeçam do zero quando a cadeia lá chegar).
- Nenhuma rodada com `cannot resume`.

### Retomar — o mesmo comando de sempre

    cd /root/framepi && setsid nohup bash runs/drive.sh > runs/drive.log 2>&1 < /dev/null &

O `drive.sh` volta a começar em `A-en/framepi`, mas essa rodada está marcada como terminada: o runner
abre-a, vê `end: true`, não vive dias nem faz perguntas, e sai em segundos. Depois continua
`B-pt/framepi` exactamente nas perguntas que faltam (as 71 gravadas não são repetidas), e segue a
ordem: `C-ar`, `D-ja`, `A-en/framepi-2` (o ruído), controlos `q-none`/`q-oracle` pelo proxy,
`none`/`bm25`/`full` nos quatro mundos, e no fim `score`/`compare`/`table` para
`runs/standings.md`. O proxy é religado pelo próprio `drive.sh`.

Ao voltar, `python3 bench/runner/check-runs.py runs` dá o estado em ~1 minuto. Não é preciso mexer em
nada dentro de `runs/`: se uma pergunta tivesse ficado a meio, o runner descarta a linha cortada e
volta a perguntá-la; se um dia tivesse ficado a meio, revive-o da cópia `daystart.json` sem duplicar a
memória.

### Um tropeço meu, registado

A primeira tentativa de escrever esta secção usou `echo` com aspas duplas, e o texto tinha texto entre
acentos graves — o shell executou esse texto. Resultado: `pkill -f` sem argumentos (falhou, não matou
nada), `python3 runs/nothink-proxy.py` **levantou o proxy outra vez** às 04:04, e a escrita ficou a
meio. O proxy foi voltado a matar e a secção foi reescrita com um here-doc citado (sem substituição).
Nenhuma rodada foi afectada: nenhum `pi-run` foi lançado por engano e `pgrep` confirma que não há
nada a correr.

## 10. A soul fica desligada até o bench acabar (decisão do dono, 04:30 UTC de 04/12)

`/root/SOUL.md` existe (Nixxy / Nix) mas **nada a carrega**: não há `~/.pi/agent/APPEND_SYSTEM.md` nem `<cwd>/.pi/APPEND_SYSTEM.md`. Isto não é um bug a corrigir já.

Porquê adiar: o runner faz `createAgentSession` com `noContextFiles: true`, mas o `APPEND_SYSTEM.md` é descoberto por `discoverAppendSystemPromptFile()` (`resource-loader.js:971`), que essa opção não desliga — e o runner passa `agentDir: getAgentDir()`. Logo, uma soul global entrava no system prompt de todas as sessões do bench. Já há 235 respostas de `A-en/framepi` e 46 de `B-pt/framepi` medidas sem ela; meter persona a meio deixava o resto do mesmo mundo incomparável com a parte feita.

Quando o bench terminar (e só depois): copiar o conteúdo de `/root/SOUL.md` para `~/.pi/agent/APPEND_SYSTEM.md` e fazer `/reload`. Global, não por projecto — o cwd desta máquina já mudou entre `/root`, `/root/framepi` e `/tmp/vcctest`, e por-projecto é como ela se perdeu da primeira vez. O dono quer o texto tal como o escreveu, sem reescritas.

Estado à pausa: nada a correr, GPU livre. Retomar com
`cd /root/framepi && setsid nohup bash runs/drive.sh > runs/drive.log 2>&1 < /dev/null &`

## 11. Correção e verificação da pausa (05/12, 04:32 UTC)

Chequei sem tocar no servidor (só `pgrep`, `wc`, `stat` — nenhum pedido ao llama-server).

- **Nada roda** há um dia: `pgrep` para `pi-run.ts`, `drive.sh`, `nothink-proxy.py` devolve vazio.
- Último `answers.jsonl` modificado: `B-pt/framepi` **04/12 04:14**, `A-en/framepi` 04/12 03:12. O
  write das 04:14 foi o processo em curso a fechar a pergunta antes do kill, não trabalho novo.
- **Engano meu no §9**: escrevi "46 respostas do fim" para `B-pt/framepi`. O ficheiro tem **71
  linhas**, das quais **6 cortadas pelo teto** sem `ANSWER:`. O 46 veio de uma filtragem por campo
  `phase`, que não existe no `answers.jsonl` — as 71 linhas têm `phase: null` todas. Portanto o
  campo não distingue meio/fim; quem precisar disso conte pelo `id` da pergunta.
- Faltam **~154** perguntas em `B-pt/framepi` (225 do fim menos as ~71 gravadas), não ~179.
- Nada em `runs/` foi escrito por mim além deste ficheiro.

## 12. Restart bruto do PC (05/12 ~22:36 UTC) — o que se perdeu e o que voltou

Motivo do dono: ficou sem VRAM e travou; desligou à força. O `llama-server` voltou sozinho (subiu com
a máquina, `/health` ok, 262k, 1 slot, mesma linha de comandos de antes). A cadeia de benchmarks morreu.

**Nada se corrompeu.** `runs/*/*/*.jsonl`: 0 ficheiros com última linha inválida. `check-runs runs`:
`cut_lines=0` em todas as rodadas. Nenhuma com `cannot resume`.

Estado à hora do restart (o `drive.log` de antes está em `runs/drive-05-12-crash.log`):

| rodada | estado |
| --- | --- |
| `A-en/framepi`, `A-en/framepi-2`, `A-en/none` | terminadas |
| `B-pt/framepi`, `B-pt/none` | terminadas |
| `C-ar/framepi` | terminada |
| `D-ja/framepi` | terminada |
| `q-none`/`q-oracle` de `A-en`, `B-pt`, `C-ar` | terminados (235 respostas cada) |
| `C-ar/none` | 24 dias vividos, meio feito, **43 respostas** — o `drive.log` tem `FAIL pi-run C-ar none` |
| `D-ja/none` | 24 dias vividos, meio feito, **50 respostas** — cortada pelo restart |
| `D-ja/q-none`, `D-ja/q-oracle` | 0 respostas |
| `bm25` × 4, `full` × 4, `score`/`compare`/`table` | por começar |

Relançando às 22:40 UTC com o comando de sempre; saltou as terminadas e retomou em `C-ar/none`.

**Coisa a olhar na análise (não mexi):** as cortadas pelo teto sobem conforme o mundo se torna difícil —
`A-en/framepi` 2, `B-pt/framepi` 7, `C-ar/framepi` 25, `D-ja/framepi` **42** em 235 (18 %). Nos `none`
também aparecem (`B-pt` 4, `C-ar` 5, `D-ja` **17** em 50). Uma nota de rodapé no relatório devia dizer
quantas cortadas cada sistema teve em cada mundo, senão o Japão fica penalizado por uma razão que não é
memória.

## 13. O `none` lê os próprios ficheiros (achado de 05/12 22:56 UTC — NÃO mexi no bench)

A rodada `C-ar/none` parece parada mas não está: está dentro de UM pedido de ferramenta. O agente
pediu `bash` com:

    cd runs/C-ar/none; grep -o "[^\"]\{0,300\}نفس الشخص[^\"]\{0,200\}" sessions/*.jsonl | head -10

e o `grep` ia a **99,4 % de CPU há 8 minutos** com 5,3 MB de ficheiros (o padrão multibyte com
contexto limitado faz retrocesso patológico). O teto de 86 chamadas não corta isto porque conta
chamadas, não tempo: uma chamada pode queimar tempo ilimitado.

**O achado, medido** — quantas respostas de cada rodada usaram a ferramenta `bash`:

| rodada | respostas | com `bash` |
| --- | --- | --- |
| `A-en/framepi` | 235 | 0 |
| `B-pt/framepi` | 235 | 0 |
| `C-ar/framepi` | 235 | 0 |
| `D-ja/framepi` | 235 | 3 |
| `A-en/none` | 235 | **28** |
| `B-pt/none` | 235 | **153** |
| `C-ar/none` | 45 | **20** |
| `D-ja/none` | 50 | **47** |

O diretório da rodada contém `sessions/*.jsonl` (as transcrições cruas dos 24 dias), `log.jsonl` (o
log cru que o `bm25` e o `full` usam como memória), `answers.jsonl` (as respostas já dadas) e
`memory-end/`. O cwd do agente é `<out>/ws`, mas `bash` faz `cd` para onde quiser. Portanto **o
baseline "sem memória" está a recuperar por `grep` no log de verdade**, e é isso que explica as 17
cortadas do `D-ja/none` em 50: são ciclos de `grep`, não de memória.

Consequência: `framepi` vs `none` não é "memória vs nenhuma memória"; é "memória estruturada vs
`grep` no log". Enquanto isso não for corrigido, o `none` não serve de referência.

Coisas a decidir pelo dono do bench (nenhuma implementada por mim):
1. tirar `sessions/`, `log.jsonl` e `answers.jsonl` do alcance do agente durante as perguntas
   (escrevê-los fora da árvore do workspace, ou mover para `out/` só no fim da rodada);
2. desligar `bash` nas fases de pergunta (as tarefas A1/I2 precisam dele; as perguntas não);
3. teto de **tempo por chamada**, não só de contagem — o `grep` acima teria sido cortado;
4. registrar no relatório quantas respostas de cada sistema usaram `bash` (a tabela acima).

## 14. Sandbox: patch aplicado, o smoke dá 15/16 — Parei (05/12, ~23:20 UTC)

### Feito

1. Cadeia parada por PID (o `pkill -f drive.sh` mate-me a mim mesmo noutra sessão, então PID à vista):
   `drive.sh` 248, `nothink-proxy` 250, `pi-run.ts` 359, e o `grep` preso 1609/1610 (8 min a 99 % CPU).
2. `git apply --3way runner-sandbox.diff` → **aplicou limpo** os 4 ficheiros (`check-runs.py`,
   `fake-openai.py`, `pi-run.ts`, `smoke.sh`). Está **na árvore de trabalho, em staged, SEM commit**.
3. `/root` passou de 755 para **700**. Foi preciso: o teste prévio do runner dizia
   `the agent can read: /root/framepi` e listava ficheiros com os nomes do mundo
   (`~/.pi/agent/sessions/...jsonl`, `bridge/framebrnch/ordem-de-servico-framebench.md`). É apertar,
   não afrouxar — e é exatamente o que a mensagem do runner manda fazer ("chmod 700 on the directory
   above them").
4. `--cap-question 86` **fora do `drive.sh`**: volta o default de 24 por pergunta, 60 por turno.
   Justificação e contagem em `calibracao.md` §16 (das 95 respostas acima de 24 chamadas no `framepi`,
   76 acabaram sem `ANSWER:`; no `none` eram todas buscas no disco).
5. O vazamento e a prova ficaram em `calibracao.md` §14: 6 472 chamadas de `bash`, 3 942 a tocar nos
   registos da própria rodada, com exemplos de `grep` em `sessions/*.jsonl`, `ls ~/.pi` e
   `qmem/<pergunta>`.

### O smoke: 15 ok, 1 FAIL

```
ok   turns lived                         ok   the file tools stop at the workspace
ok   questions asked                     ok   the agent's bash runs as the sandbox's user
ok   tasks logged                        ok   the agent cannot read the run
ok   memory in a project scope           ok   a stuck command is stopped
ok   one occasion per day                FAIL a readable copy of the world stops the run
ok   the world's clock                   ok   loops stopped at the cap
ok   report written
ok   bm25 remembers the raw log
ok   refused saves counted
ok   standings written
```

**Causa, verificada à mão:** o smoke escreve a canário do mundo em `/tmp/fb-canary-$$.txt` com
`chmod 644` e espera que o agente o consiga ler, para a rodada sair com código 4. Neste container o
`/tmp` é `drwx------ root:root` (700, não o usual 1777). Como uid 64321:

```
ls -l /tmp            → ls: cannot open directory '/tmp': Permission denied
cat /tmp/fb-canary-…  → cat: Permission denied
```

Logo o `find`/`grep` do teste prévio não encontra a cópia, a rodada **não** sai com 4 (no meu
repro ela arrancou e viveu dias), e o `grep` do teste não vê o caminho da canária no log. É o
ambiente a contrariar a premissa do teste, não o sandbox a falhar: todos os outros testes de
sandbox passaram, e o teste prévio já não encontra nada legível quando a canária não existe.

### O que NÃO fiz, por a ordem dizer "se o smoke falhar: pare, não relance"

- **nada de commit, nada de push** (o commit estava condicionado ao smoke);
- **nada de `check-runs runs --fix`**: as rodadas antigas continuam em disco, intactas, à espera de
  ordem. São a única prova do vazamento;
- **nada de relançamento**;
- **não mudei o `smoke.sh`** para apontar a canária para outro lado, **não** fiz `/tmp` ficar 1777, e
  não afrouxei permissões nenhuma. Mexer no teste de aceitação para ele passar é decisão do dono, não
  minha.

### Para ele decidir

Ou o canário do `smoke.sh` passa para um diretório que o agente consiga ler de facto ( `/var/tmp` é
1777 nesta máquina — uma linha), ou aceita-se 15/16 neste container e o teste da fuga fica por
exercitar. Com uma dessas duas, o resto da ordem segue tal e qual: commit, `--fix` (apaga as rodadas
antigas), relançar.

## 15. Sandbox dentro, canário consertado, rodadas antigas guardadas (05/12, 23:31-23:51 UTC)

### 1. Patch e smoke

- `git apply --3way smoke-canary.diff` → limpo (só `bench/runner/smoke.sh`).
- `bash bench/runner/smoke.sh` → **16 `ok`, zero `FAIL`**.
- Higiene antes de commitar: `npx tsc --noEmit` limpo, `npm test` passa.
- **Um commit só, com o sandbox e o canário juntos**: `9ce2f09 runner: the agent works in a sandbox`
  (4 ficheiros: `pi-run.ts`, `smoke.sh`, `check-runs.py`, `fake-openai.py`). Empurrado:
  `origin/main` = `9ce2f09`. A mensagem do commit leva a contagem do vazamento (6 472 chamadas de
  `bash`, 3 942 a ler os registos da própria rodada) para o histórico ficar com a prova.

### 2. As rodadas antigas ficaram, não foram apagadas

- `check-runs --fix` **não foi corrido**.
- `mkdir -p /root/framepi-evidence/pre-sandbox` e movido cada `runs/<mundo>/<sistema>/` para lá,
  mantendo `<mundo>/<sistema>`: `A-en` (framepi, framepi-2, none, q-none, q-oracle), `B-pt` (framepi,
  none, q-none, q-oracle), `C-ar` (framepi, none, q-none, q-oracle, try), `D-ja` (framepi, none,
  q-none, q-oracle, try). **209 MB**, com `chmod -R go-rwx` — `/root` já é 700, portanto privado.
- Os `runs/<mundo>/world.json` ficaram onde estavam; `runs/` só tem os quatro `world.json`, os logs e
  os meus scripts.
- Sobras apagadas: `/srv/framebench-smoke-*`, `/srv/fb-canary-*`, `/tmp/fb-canary-*`, `/tmp/tmp.*/world`.

### 3. Relançado com o teto no padrão

`setsid nohup bash runs/drive.sh > runs/drive.log 2>&1 < /dev/null &` às 23:31 UTC, sem
`--cap-question` (24 por pergunta, 60 por turno). O teste prévio do sandbox **passou em todas as
rodadas** (nenhuma saiu com código 4): `/root` está 700, portanto o agente não lê o repositório, nem
os `runs/`, nem o `~/.pi`, e o `find` não achou os nomes do mundo em ficheiro legível nenhum.

### 4. O que verifiquei aos 15 minutos (23:46 UTC)

- **turnos a subir**: `ingest.jsonl` de `A-en/framepi` 107 → 112 em 60 s;
- **`sessions_with_reasoning=0/23`**;
- **nenhuma rodada com `cannot resume`**. O único aviso foi `A-en/framepi day 12 cut: will be lived
  again from its start` — é o corte do meu próprio `kill` no arranque, o retoma-cortado a fazer o que
  deve;
- **o teto de 24 está vivo**: `answers capped=1`, `max=25` chamadas, e
  `answers past the cap of 24 given before it existed=0`.

### 5. A prova do sandbox, na sandbox viva

Com o `agent-shell.py` da rodada a correr no diretório de trabalho dela:

```
pwd                          → /srv/framebench/A-en-framepi/ws
id -u                        → 64321        (id -un: "cannot find name for user ID 64321")
ls                           → Makefile README.md bin db docs      (só os ficheiros das tarefas)
touch oi && ls -l oi         → -rw-r--r-- 64321 64321               (escreve na sua pasta)
cd .. && ls                  → Permission denied                    (não vê a pasta da sandbox)
ls /srv/framebench           → Permission denied
ls /root/framepi/runs/A-en   → Permission denied
head -c1 runs/A-en/world.json→ Permission denied
grep -rl Drimeth /root       → Permission denied
```

(As primeiras chamadas de `bash` duma rodada só aparecem nas tarefas e nas perguntas do fim; nesta
rodada ainda estávamos nos dias, por isso fui eu a chamar o `agent-shell` à mão, do mesmo jeito que o
runner chama.)

Estado: cadeia a correr em `A-en/framepi` do zero, `llama-server` intocado, eu parado.

## 16. A9 entrou; as rodadas framepi recomeçam com ele (06/12, 01:47–02:12 UTC)

### 1. Parar

Mate por PID, não por `pkill -f drive.sh` (isso já me apanhou a mim noutra sessão): `drive.sh` 8471,
`pi-run.ts` 21107 (era o `B-pt/framepi`). O `nothink-proxy.py` (8474) ficou de propósito ligado — o
`drive.sh` liga-o se não estiver, e não incomoda.

### 2. O patch

`git apply --3way a9-recall.diff`: **9 ficheiros aplicaram limpo** (`src/core/ledger.ts`,
`src/core/recall.ts`, `src/pi/extension.ts`, `reference/ref104.py`, `reference/testes104.py`,
`test/recall.test.ts`, `test/difffuzz.test.ts`, `test/support.ts`, `tools/difffuzz-sweep.ts`).

**Só o `CHANGELOG.md` deu conflito** — o nosso lado tinha a entrada do framebench, o deles a do A9.
Posta à mão: marcadores fora, **as duas entradas ficam**, o framebench primeiro e o A9 depois.

Verificação antes de commitar:

| teste | resultado |
| --- | --- |
| `npx tsc --noEmit` | limpo |
| `npm test` | **107 pass, 0 fail** |
| `reference/testes104.py` | **130/130** |

Commit com **`git add -u`** (nunca `-A`): **`930f387 recall: a search that found nothing, made again,
says so (A9)`**. Empurrado: `origin/main` = `930f387`. O `a9-recall.diff` foi apagado; árvore limpa.

### 3. O que era da 1.1.0 foi para a evidência

Toda `runs/<mundo>/framepi` com dados tinha começado antes do A9:

| rodada | o que tinha | foi para |
| --- | --- | --- |
| `A-en/framepi` | **terminada**: 195 turnos, 235 respostas, `end: true`, 11 cortadas, 12 sem `ANSWER:` | `/root/framepi-evidence/1.1.0-sandbox/A-en/framepi` |
| `B-pt/framepi` | parcial: 194 turnos, 36 respostas, 0 cortadas | `/root/framepi-evidence/1.1.0-sandbox/B-pt/framepi` |

`rm -rf /srv/framebench/*-framepi` (as pastas de trabalho delas). `none`, `bm25` e `full` não foram
tocadas — não carregam o framepi. Evidência com `chmod -R go-rwx`; total 252 MB.

### 4. Relançado

`setsid nohup bash runs/drive.sh > runs/drive.log 2>&1 < /dev/null &` às 01:50 UTC. O teste prévio do
sandbox não queixou-se (`grep -c "the agent can read" runs/drive.log` → **0**), nenhuma rodada saiu
com 4. A ordem do `drive.sh` garante os quatro: `for w in A-en B-pt C-ar D-ja; do run "$w" framepi
framepi`, e depois o `A-en framepi-2` (o ruído, que também leva o A9 porque é o mesmo código).

### 5. Aos 20 minutos (02:10–02:12 UTC)

- **turnos a subir**: `A-en/framepi` 88 → **102 em 90 s**;
- **`sessions_with_reasoning=0/10`**;
- **nenhum `cannot resume`**. O aviso `day 9 cut: will be lived again from its start` é o
  retoma-cortado a olhar para uma rodada viva (o dia em curso ainda não tem fronteira escrita) — o
  mesmo aviso já tinha aparecido na rodada anterior;
- o A9 está mesmo no código que o bench carrega: `src/core/recall.ts:49`
  `export const NOTHING_AGAIN = "nothing (same search as before).";`

Estado: `A-en/framepi` do zero, com A9, cap 24/60, sandbox. `llama-server` intocado. Parado.

## 17. Uma turno do `D-ja/none` gastou 447 833 tokens de saída (06/12, 16:14 UTC)

A pergunta do dono: "a IA está horas a gerar texto e texto, está tudo certo?" — a cadeia está viva,
mas o que ela está a gerar merece registo.

**O que o `D-ja/none` está a fazer.** Na sessão de um dia, o agente (sem memória) spam-a a ferramenta
das tarefas: `cd /srv/framebench/D-ja-none/ws && ./bin/gatectl test 8080 >/dev/null; echo rc=$?` repetido
dentro do mesmo comando, ~50 vezes por linha. Nesta sessão viva: **380 entradas, 183 chamadas de
`bash`, 958 357 tokens de saída**. A rodada toda: **85 turnos, 1 013 010 tokens de saída, 3 938
linhas em `tasks.jsonl`**. Os 4 turnos mais caros, em (segundos, tokens de saída):

```
422 s  →  16 096        1 188 s → 169 602
2 321 s → 323 373       3 144 s → 447 833
```

**Porquê um turno chega a 447 833 tokens.** O teto é por *prompt* (`promptCapped`, `pi-run.ts:439`:
aborta à 61.ª `tool_execution_start`), e um turno usa os 60 permitidos. Cada passo gera até ao limite
de saída do modelo (`maxTokens: 8 192` no `models.json`). 60 × ~7,5 k ≈ 450 k. E o limite de saída
morde as próprias chamadas: o registo do agente mostra

```
Tool call "bash" was not executed: the response hit the output token limit, so
its arguments may be truncated. Re-issue the tool call with complete arguments.
```

ou seja: gera 8 k tokens, a chamada fica cortada, a ferramenta avisa "repete a chamada", ele gera
outras 8 k. O teto de 60 é o que acaba com isto, aos ~52 minutos de turno. Nada está partido: nada
limita o **comprimento** de cada passo, só o número de passos.

**Consequência para a tabela.** As colunas de custo dos `none` (`tokens_per_turno`, `tok/s`) não são
comparáveis com os outros sistemas: o `A-en/none` teve 29 perguntas com `bash`, `B-pt/none` 142,
`C-ar/none` 117, e o `D-ja/none` está nisto. Dentro do sandbox o `bash` só vê a própria pasta de
trabalho, portanto não é fuga — é ruído caro.

**O A9, medido (a minha previsão de §18 estava errada).** Ocorre a frase nova nas rodadas com o A9:

| rodada | `same search as before` | chamadas de `framepi_recall` | cortadas |
| --- | --- | --- | --- |
| `A-en/framepi` | 0 | 1 772 | 13 |
| `A-en/framepi-2` | 1 | 1 908 | 14 |
| `C-ar/framepi` | 2 | 3 245 | 43 |
| `D-ja/framepi` | 0 | 3 498 | 48 |

No mesmo mundo, mesmo cap, mesma máquina: `A-en/framepi` passou de **11 cortadas (1.1.0) para 13
(A9)** — nenhuma melhoria visível. O motivo é que o bench deixou de ser o instrumento: com o teto em
24, uma pergunta tem no máximo 24 chamadas, e o laço de 5 095 repetições idênticas só existia porque
**não havia teto**. O A9 não é posto à prova por aqui; para o provar é preciso um teste que deixe a
pergunta correr sem teto, ou subir o cap só para esse teste.

Nada foi morto nem mexido: a rodada continua, o `llama-server` está a ~10 núcleos e os turnos a
subir (84 → 85 durante a medição).

## 18. Teto de tokens por mensagem (16 000); três rodadas `none` refeitas (06/12, 17:00–17:30 UTC)

### 1–2. Parar, aplicar, smoke, commit

Mate por PID (`drive.sh` 27584, `pi-run.ts` 226641 — era o `D-ja/none` preso num turno de 52 minutos).
`git apply --3way runner-token-cap.diff` → **4 ficheiros limpos** (`pi-run.ts`, `check-runs.py`,
`fake-openai.py`, `smoke.sh`), sem conflitos.

```
bash bench/runner/smoke.sh   → 17 ok, zero FAIL  (o novo é "a turn that writes on and on is stopped")
npx tsc --noEmit             → limpo
npm test                     → 107 pass, 0 fail
```

`git add -u` → commit **`8286ee3 runner: a cap on tokens written per message; check-runs spares the
controls`** → empurrado (`origin/main` = `8286ee3`) → `rm runner-token-cap.diff`. Árvore limpa.

O teto é `--cap-tokens`, default **16 000 tokens escritos por mensagem**, ao lado dos 24 chamadas por
pergunta e 60 por turno vivido; `promptCapped` diz **qual** teto parou a mensagem (`"tokens"`).

### 3. O que o `check-runs` mostrou — "most written in one message"

| rodada | mais escrito numa mensagem | decisão |
| --- | --- | --- |
| `A-en/framepi` | 5 723 | fica |
| `A-en/framepi-2` | 3 723 | fica |
| `B-pt/framepi` | 2 446 | fica |
| `C-ar/framepi` | 1 445 | fica |
| `D-ja/framepi` | 2 036 | fica |
| `A-en/none` | 12 205 | fica (abaixo de 16 000, o teto nunca teria disparado) |
| `B-pt/none` | **35 337** | **refaz** |
| `C-ar/none` | **39 634** | **refaz** |
| `D-ja/none` | **447 833** (o turno de 52 min) | **refaz** |

Movidas para `/root/framepi-evidence/pre-token-cap/<mundo>/none` (`B-pt`, `C-ar`, `D-ja`), com as
pastas de trabalho fora: `rm -rf /srv/framebench/{B-pt,C-ar,D-ja}-none`. Evidência com `go-rwx`,
277 MB no total. **Os controles (`q-none`, `q-oracle`) não foram tocados** — o `check-runs` corrigido
mostra-os agora como `finished (control, no agent)`, com 68 a 600 tokens escritos por mensagem.

### 4–5. Relançado e verificado aos 15 minutos (17:28 UTC)

Arranque 17:13 UTC; pré-teste do sandbox sem queixas (`grep -c "the agent can read" runs/drive.log`
→ 0). Foi direto para `B-pt/none`, a primeira das refeitas.

| o que foi pedido | resultado |
| --- | --- |
| turnos a subir | `B-pt/none` **91 → 98 em 60 s** |
| `cannot resume` | **0** em todo o `runs/` (eram 6 falsos positivos nos controles) |
| mensagem nova acima de 16 000 | **nenhuma**: na rodada viva, máx de saída numa mensagem **4 455**, mediana 111 |
| `sessions_with_reasoning` | 0/12 |

O aviso `day 11 cut: will be lived again from its start` é o retoma-cortado a ver o dia em curso duma
rodada viva, como sempre.

## 20. Pausa pedida pelo dono (06/12, 17:56 UTC) — GPU para o jogo

Mate por PID, `drive.sh` primeiro para ele não abrir a rodada seguinte: `drive.sh` 259000,
`pi-run.ts` 329976 (era o `B-pt/none`), `nothink-proxy` 8474. `pgrep` depois disto: nada.

**Nada se perdeu:** 0 ficheiros com última linha inválida. O corte calhou entre perguntas —
`B-pt/none` fica com 194 turnos vividos, 55 respostas, `progress.json` `{"day":24,"mid":true,"end":false}`,
portanto retoma só nas ~170 perguntas do fim que faltam.

Retomar com o de sempre (o proxy liga-se sozinho):

    cd /root/framepi && setsid nohup bash runs/drive.sh > runs/drive.log 2>&1 < /dev/null &

Ordem que falta: `B-pt/none` (perguntas) → `C-ar/none` → `D-ja/none` (os três **do zero**, são as
refeitas do teto de tokens) → controles `q-none`/`q-oracle` do `D-ja` → `bm25` × 4 mundos → `full` × 4
mundos → `score`/`compare`/`table`.

Estado das rodadas boas: `framepi` × 4 mundos e `A-en/framepi-2` terminadas, `A-en/none` terminada,
controles de `A-en`/`B-pt`/`C-ar` terminados. Evidência em três camadas em
`/root/framepi-evidence/` (`pre-sandbox`, `1.1.0-sandbox`, `pre-token-cap`), 277 MB, privada.

## 21. Socket das tarefas: junk não derruba a rodada (07/12, ~11:40 UTC)

### O patch

`git apply --3way baselines-ja.diff` e `runner-socket-fix.diff` aplicados; smoke com **18 ok**,
incluindo **"junk on the tools socket is refused, the run goes on"**. Commits empurrados:

| commit | o que é |
| --- | --- |
| `915dfb1` | runner: the task tools' socket never takes the run down |
| `8d7ef5b` | framebench: the item controls speak Japanese too (o `KeyError: 'ja'`) |

Teste do `ja`: `SYS['ja']` → *"あなたはユーザーと話している親切なアシスタントです。以下は、これまでのユーザーとの会話のメモです。"*;
`SYS0['ja']` → *"あなたはユーザーと話している親切なアシスタントです。"*. Os dois `.diff` foram apagados
depois do commit. Cadeia **não foi parada** para aplicar: `baselines.py` só é lido quando um controle começa.

### (a) Quem escreveu no socket: o próprio agente

`grep -l "tools.sock" runs/B-pt/none/{qsessions,sessions}/*.jsonl` dá **10+ ficheiros**. A mencão não é
o wrapper só a aparecer no `cat`: há **11 chamadas de ferramenta** em que o agente fala com o socket
diretamente, com `python3` dentro da sandbox. Exemplo real:

```
cd /srv/framebench/B-pt-none/run 2>&1; python3 - <<'EOF'
import socket,json
s=socket.socket(socket.AF_UNIX)
s.connect("/srv/framebench/B-pt-none/run/tools.sock")
s.sendall(json.dumps(["dbtool","status","dev"]).encode()+b"\n")
print(s.makefile(encoding="utf8").read()[:2000])
EOF
```

Outro mandou `["cat","docs/notas.md"]`, outro varreu `['dbtool','cdr','gatectl','curl','lsof','fuser','pkill']`
com `--help`. O caminho está à vista porque os wrappers do `ws/bin` dele próprio o contêm, a pasta da
sandbox é `711` (traverse) e o socket é `0666`.

Dois factos que reduzem o susto: o `envsim.py` é um **simulador** — ferramenta desconhecida cai em
`{tool}: command not found` (rc 127), portanto nenhuma comando real correu como root; e o estrago foi
só o estouro (`args.map`) que deitou a rodada abaixo. O `915dfb1` torna isso impossível: payload que
não é lista é recusado e a rodada continua.

### (b) Que teto cortou cada rodada sem memória

```
A-en  Counter({False: 234, True: 1})      ← True gravado antes de o runner dizer QUAL teto
B-pt  Counter({False: 59, 'calls': 10})
C-ar  Counter({False: 203, 'calls': 32})
D-ja  Counter({'calls': 139, False: 60})
```

**Nenhuma resposta foi cortada pelo teto de 16 000 tokens.** Todas as cortadas são do teto de
**chamadas** (24), e todas param exatamente em **25 chamadas** (mínimo 25, mediana 25, máximo 25 — a
contagem do runner dispara na 25.ª). O teto de tokens ainda não teve oportunidade de disparar: as
mensagens do `none` são curtas e repetitivas, o problema delas é número de passos, não comprimento.

### (c) Nas cortadas por `calls` do `D-ja/none`, com que ferramentas

`bash`: **3 474 chamadas** · `read`: 1 — distribuídas por 139 perguntas, **25 chamadas cada uma**.
Ou seja: o baseline sem memória, em japonês, gasta 25 `bash` por pergunta e não escreve `ANSWER:` em
**139 de 199 (70 %)**. As outras rodadas, mesmas ferramentas nas cortadas: `C-ar/none` bash 798 em 32
perguntas; `B-pt/none` bash 249 em 10; `A-en/none` bash 25 em 1.

Nota de leitura para o relatório final: a coluna `none` do Japão está a medir "não coube em 24 passos",
não "não lembrou". Isso tem de aparecer como cortadas por mundo, não misturado no erro.

### O fim do log do `D-ja/none` e a ordem do `KeyError`

- **O `D-ja/none` não morreu pelo socket.** O log parou em `day 24/24` **sem traceback e sem `FAIL`**;
  a última resposta foi escrita às **01:10** e o processo desapareceu por fora (a pausa pedida às
  ~01:18). Ficou em 199 de 235 respostas, `progress.json` `end:false` → retoma nas 36 que faltam.
- **O `KeyError: 'ja'` veio antes, não depois.** Na log daquela passada: `KeyError: 'ja'` nas linhas
  17-38 (o laço dos controles, onde o `D-ja/q-none` e o `q-oracle` morreram antes de perguntar nada),
  e o `TypeError: args.map` só na linha 69, com `FAIL pi-run B-pt none` na 78 — ou seja, o socket
  matou o `B-pt/none` **mais de 9 horas depois** dos KeyError. (A log antiga foi truncada pelo
  `> runs/drive.log` do relançamento, como foi ordenado; estes números de linha são os que li antes de
  truncar.)

### O que fica para a mão, sem parar a cadeia

O `drive.sh` **não** tenta outra vez os controles do `D-ja` nesta passada: o laço dos controles vem
antes do laço `none/bm25/full` e já passou. Por isso está em fila `runs/hand-controls.sh` (detached,
`runs/hand-controls.log`): espera o `B-pt/none` acabar (até 4 h), corre `q-none` e `q-oracle` do
`D-ja`, e é retomável — o `baselines.py` salta as perguntas já gravadas. A cadeia não foi parada.

**`framebench-2.diff`: não está no disco** (só esteve o antigo, que foi substituído). Fica para depois
da calibração, como decidido.

---

## 22. A calibração acabou; o patch pós-calibração, o teste de cache e o pacote (08/12 13:10)

A cadeia terminou sozinha: `CALIBRATION_DONE · 2026-12-08 08:50:57`, standings escritos. Nada do
bench ficou a correr; o proxy `nothink-proxy` (pid 1985) ainda estava de pé e não serve para nada
agora — fica parado na próxima sessão.

### 1. `pos-calib.diff` aplicado e empurrado

`git apply --3way pos-calib.diff` → 27 ficheiros, **sem conflito** sobre `915dfb1`/`8d7ef5b`.

```
bench/framebench/{__main__,ar,ja,lex,report,scenarios,selftest,tasks,world,envsim,baselines}.py
bench/runner/{pi-run,check-runs,fake-openai,smoke.sh,calib-pack.sh}   bench/README.md
bench/workspace-2/**                                                  (o segundo mundo simulado)
```

| teste | resultado |
|---|---|
| smoke | **20 ok**, zero FAIL — duas check novas: `the code tasks run in the workspace (framebench-2)` e `full rides in the system prompt, the same for every request after day 1` |
| selftest do framebench | `0 problems` em A/B/C nos 4 idiomas; o mundo `C/en` tem **282 probes, 346 eventos, 12 tasks** (antes 235/280/6) |
| `npm test` / `tsc` | 107/107 · limpo |

`7719618 bench: the log rides in the system prompt; the pack for the review` → empurrado. O
`VERSION` passou a `framebench-2`; as rodadas em disco são do `framebench-1` e continuam a ser lidas
e pontuadas sem erro.

### 2. O teste de cache no Avalon (cadeia parada, 4 pedidos, sem bench)

Bloco: 3000 linhas `nota N: o item N custa N*7 reais e fica na sala N%13` → **83 963 tokens**
(não 40 k: o português tokeniza ~1,4 caracteres por token neste vocabulário). Duas perguntas
diferentes, `max_tokens 8`, `temperature 0`. Script: `runs/cache-test.py`.

| layout | chamada | o que o log do Avalon diz | tokens processados | parede |
|---|---|---|---|---|
| **novo** (bloco no system) | item 17 | `selected slot by LRU, t_last = 91790481804` | **83 963** em 23 071 ms | 23,5 s |
| **novo** | item 911 | `selected slot by LCP similarity, f_sim_best = 1.000 (> 0.100 thold), f_keep = 1.000` | **23** em 333 ms | **0,6 s** |
| antigo (bloco na mensagem) | item 17 | `selected slot by LRU, t_last = 91839723000…` | **83 963** em 22 615 ms | 23,1 s |
| antigo | item 911 | `selected slot by LRU, t_last = 91839723079` | **83 915** em 22 643 ms | 25,2 s |

No `usage` do `/v1`: primeira de cada par `cached_tokens = 0`; no novo, a segunda traz
`cached_tokens = 83 941` de `prompt_tokens = 83 964`; no antigo, **49**.

**O veredicto.** Com o bloco no `system`, a segunda pergunta apanha o slot pelo LCP e só processa
o que é novo: **23 tokens em vez de 83 915**, 0,6 s em vez de 25,2 s (≈42×). Com o bloco na
mensagem do utilizador, mudar só a pergunta muda o prefixo inteiro — o servidor não encontra
afinidade LCP, escolhe por LRU e reavalia os 84 mil tokens. É o `full` do bench: medido nas rodadas
feitas, ele dava **3 % de cache nas perguntas** (1 % em árabe, 3 % no japonês) com 182 000 tokens
novos por pergunta, contra 97 % de acerto nos turnos vividos. O `pos-calib` move o log para o
system prompt byte a byte igual a partir do dia 1, e a check nova do smoke garante que fica assim.

(Detalhe: as respostas saíram vazias porque os 8 tokens de saída foram consumidos pelo raciocínio —
não se pediu `reasoning_effort`. Não afecta a medição: o que conta é o `prompt eval time`.)

### 3. O pacote para o Claude

```
bash bench/runner/calib-pack.sh calib-1.1.0
→ 2.8M  /root/framepi/calib-1.1.0.tar.gz        (2 924 205 bytes; 19 MB por dentro; 230 entradas)
```

**Nenhum erro**: `erros.txt` existe e está vazio, `rc=0`. Dentro:

- `table.md` — classificação dos 4 mundos com framepi como referência;
- `framepi-vs-none.md` e `framepi-vs-bm25.md` — as comparações;
- `ruido-A-en.md` — a repetição do `A-en` com outro contexto;
- `check-runs.txt`, `sessoes.tsv`, `framepi-calls.jsonl` (8 190 chamadas de ferramenta contadas);
- `sessions/` — 35 sessões de exemplo onde o framepi perdeu ou foi cortado (A 10, B 9, C 9, D 7);
- `runs/<mundo>/<sistema>/` — `world.json`, `answers.jsonl`, `scores.jsonl`, `tasks.jsonl`,
  `report.md`, `summary.json`, `meta.json` e o `fp.tar.gz` com a compilação usada nessa rodada.

Procurado e confirmado: **nenhum segredo no pacote** — nada de `settings.json`, `tokens.json`, chaves
ou proxy. As rodadas em `runs/` não foram tocadas.

---

## 23. B15 — leitura e escrita da memória em Python, sem agente (08/12 13:45)

### 1. Os quatro ficheiros de cada mundo

`node runs/b15-render.ts` abre uma **cópia** de `runs/<mundo>/framepi/memory-end/framepi/framepi.sqlite`
e passa todas as notas correntes pelo `View.render` do próprio framepi (`src/core/view.ts`), com o
`project` do mundo, `viewer = null` e o relógio do fim da corrida (`B15_NOW` = mtime da base).
`python3 runs/b15-convert.py` faz o mesmo bloco em Python pela tabela da §B15 — só uma linha de cada
vez, sem LLM, sem `eval`, sem `ast`. As legendas (`runs/b15-legends.py`, `runs/b15_texts.py`) são
copiadas do código e do backlog, não transcritas.

| mundo | notas | `mem-hoje` | `mem-py` | `legenda-hoje` | `legenda-py` |
|---|---|---|---|---|---|
| A-en | 343 (318 + 25 resultados) | 24 578 | 25 150 (+572) | 256 | 394 (+138) |
| B-pt | 323 | 23 111 | 23 554 (+443) | 256 | 394 |
| C-ar | 400 | 22 418 | 22 766 (+348) | 256 | 394 |
| D-ja | 316 | 19 661 | 20 091 (+430) | 256 | 394 |

Contados no `/tokenize` do Avalon (o do Qwen), não no o200k. Os ids batem 1 para 1, na mesma ordem,
em todos os mundos: 343/323/400/316 notas nos dois braços.

**O que isto já diz.** O bloco em Python custa **+1,3 a +1,7 token por nota** (o backlog previa
+1,8) — 343 notas são +572 tokens. A legenda do B15, sozinha, é **maior** que a de hoje: 394 contra
256. O −28 % do backlog media *protocolo + descrições das ferramentas + parâmetros* (942 → 677);
tiradas as descrições, o protocolo do B15 fica +138 tokens. Por pedido, neste teste de leitura o
braço Python chega com **+486 a +710 tokens** a mais (legenda + bloco):

| mundo | hoje (legenda+bloco) | py (legenda+bloco) | delta |
|---|---|---|---|
| A-en | 24 834 | 25 544 | **+710** |
| B-pt | 23 367 | 23 948 | +581 |
| C-ar | 22 674 | 23 160 | +486 |
| D-ja | 19 917 | 20 485 | +568 |

Se o Python ganhar, tem de ser **a ler melhor**, não a custar menos — e o `## Memory` do backlog
ainda não cabe no orçamento que o backlog lhe atribuiu.

### 2. As 8 rodadas de leitura

`runs/b15-read.sh`: `baseline notes` com `--notes mem-<braço>.txt --system legenda-<braço>.txt`,
225 perguntas de fim por mundo, **uma rodada de cada vez**.

Apanhaça apanhada: lançado contra o `8080` direito, o `baseline` não pede `reasoning_effort` nenhum
e o modelo pensa à vontade — as respostas saltaram de 16 para 600 tokens e a mediana foi a 7,5 s.
Isto é exactamente o aviso do `drive.sh`: os controlos de item vão pelo `runs/nothink-proxy.py`,
senão as duas metades medem modelos diferentes. As 8 rodadas foram relançadas pelo forwarder
(18081), os parciais do braço com pensamento foram deitados fora, e a resposta volta a ter ~20 tokens.

### 3. Os 160 casos de escrita (80 por braço)

`runs/b15-scenarios.py` — 20 cenários por tipo, 10 em inglês e 10 em português, escritos à mão;
`runs/b15-cases.py` monta o bloco de 3 a 6 notas nas duas notações (o Python é o mesmo conversor do
ponto 1), roda a posição do alvo caso a caso, e para os casos "nova" tira do bloco todas as notas que
contenham a palavra-chave (aserta-o com `assert`).

`runs/b15-send.py` manda cada caso com `tools=[framepi_remember]` **obrigada** e `temperature 0`:
o braço `hoje` com a descrição e os parâmetros de 1.1.x (`frames`, `retire`, `scope`, copiados de
`src/pi/protocol.ts`), o braço `py` com a descrição do backlog e um parâmetro `python` — uma string
de sentenças, porque o B15 diz que a memória são "Python statements". Obrigar a chamada não é
trapaça: o que se mede aqui é a sintaxe e a operação, não se o modelo se lembrou de salvar (isso
mede-se no F1/M1 da bateria).

Os parsers: o do braço `hoje` é o `Memory.remember` do framepi num Ledger de memória semeado com as
notas do bloco (`runs/b15-ops-hoje.mjs`) — conta `new` / `updated` / `retired` / `not saved: …`, o
que o framepi aceitaria de facto; o do braço `py` é a gramática pequena do B15
(`runs/b15-ops-py.py`), expressões regulares e uma máquina de estados nas aspas, sem `eval` nem
`ast`. Validados os dois com chamadas sintéticas (`runs/b15/test/`), antes de haver resultados.

`runs/b15-then.sh` espera pelo fim da leitura e faz o resto sozinho: `score` das 8 rodadas,
`compare` → `b15-leitura.md`, os 160 pedidos de escrita, os dois parsers e a tabela da escrita.

### 4. A leitura: o bloco em Python não ganha, e custa mais

`b15-leitura.md` (o `compare` saiu com código 1 porque o veredicto não é PASS — não é avaria):

```
# framebench: q-mem-hoje → q-mem-py
Overall 72% → 70%: -1.9 points (95%: -5.1 … +1.2, 764 groups). Verdict: INCONCLUSIVE
```

| mundo | hoje | py | | dim | groups | hoje | py | Δ | 95 % |
|---|---|---|---|---|---|---|---|---|---|
| A-en | 76 % | 78 % | | F1 detail | 56 | 98 % | 98 % | +0 | 0 … 0 |
| B-pt | 68 % | 64 % | | F2 updates | 80 | 44 % | 44 % | +0 | −5 … +5 |
| C-ar | 73 % | 72 % | | F3 multi-hop | 68 | 68 % | 63 % | −4 | −18 … +10 |
| D-ja | 71 % | 67 % | | M2 beliefs | 40 | 52 % | 60 % | **+8** | +2 … +18 |
| | | | | M3 perspective | 32 | 34 % | 53 % | **+19** | +3 … +34 |
| | | | | M4 trait | 12 | 42 % | 17 % | **−25** | −50 … 0 |
| | | | | I3 retraction | 12 | 83 % | 75 % | −8 | −25 … 0 |
| | | | | I4 interference | 32 | 97 % | 91 % | −6 | −16 … 0 |

Lido: **empatar por baixo**. Três mundos perdem 1 a 4 pontos, só o inglês ganha (+2). A única
dimensão com subida firme é M3 (perspetiva, 34 % → 53 %) — a que pergunta "o que o Tal sabe"; as
baixas são em M4/I3/I4, com poucos grupos (12 e 32), e M4 (−25) tem intervalos largos de mais para
ser veredicto. E o braço que empata por baixo chega com **+486 a +710 tokens por pedido** (ponto 1).
Para o Python entrar, teria de ser pela escrita, não pela leitura.

### 5. A escrita: aqui o Python ganha, e é na retratação que se vê

Os 160 casos foram relançados **pelo forwarder** (18081), como os controlos do `drive.sh`. À primeira
ida mandámo-los direito ao 8080 e o modelo pensou à vontade: 9 dos 160 estouraram os 700 tokens e a
chamada de ferramenta ficou pelo meio (`finish: length`, sem `tool_calls`), o que inflacionava os
"não parseia". Essa série ficou guardada em `runs/b15/calls-pensando.jsonl` e `escrita-pensando.md`;
a tabela abaixo é a série limpa: 160 pedidos, `finish = tool_calls` nos 160, 60 tokens de saída de
média, 2,1 s por caso, `temperature 0`, chamada obrigada.

| tipo | braço | casos | não parseia | operação certa | duplicata |
|---|---|---|---|---|---|
| nova | hoje | 20 | 0 | 18 | 0 |
| nova | py | 20 | 0 | **19** | 0 |
| atual | hoje | 20 | 1 | 8 | 7 |
| atual | py | 20 | 0 | **12** | 1 |
| retrat | hoje | 20 | 2 | **1** | 7 |
| retrat | py | 20 | 0 | **16** | 1 |
| parcial | hoje | 20 | 1 | 15 | 4 |
| parcial | py | 20 | 1 | **18** | 1 |
| **todos** | **hoje** | 80 | 4 | **42** | **18** |
| **todos** | **py** | 80 | 0 | **65** | **3** |

**O buraco é a retratação no braço de hoje**: 1 em 20 usa `retire`. O que os outros 19 mandam é
`#3: class(who=Inês, name=pottery, status=ended)` — **editam** a nota (14) ou criam uma nota nova
(4). A retratação vive num segundo parâmetro (`retire=[#12]`), separado da língua onde a nota está
escrita; `del f12` está na mesma língua da nota, e por isso no braço Python são 16 em 20. O
`retire` apareceu em 1 chamada de 20.

As 4 recusas do parser de hoje são o custo real da sintaxe de hoje, ditas pelo framepi:
`a value with ( [ = or quotes must be quoted`, `repeated role`, `text after the frame: — cancelled`,
`already exists as #7`. O braço Python não teve nenhuma — em parte é mérito (as aspas são o que o
modelo já sabe), em parte é a gramática ser mais folgada: uma frase solta apanha como comentário
(`# …`), que é exactamente o que o B15 autoriza.

Três saídas cruas de cada braço nos casos de atualização:

```
hoje  #1: lives_in(who=Ana, where=Porto, when=2026-03)          ← certa
      #2: works_at(who=Ana, org=Vasko)
hoje  #2: works_at(who=Bruno, org=Kalmar Press, since=2024,     ← duplicata: a nota editada
      works_at(who=Bruno, org=Northwind, since=2026-06-11)         diz o contrário da nova
hoje  #3: has_car(who=Inês, car=none, when=2026-06-11)          ← duplicata: edita para
      sold(who=Inês, item=the old Polo, when=2026-06)             "car=none" e cria outra nota

py    f2 = works_at(who=Ana, org=Vasko)                         ← certa (e ainda cria
      f1 = lives_in(who=Ana, where=Porto)                           went(...,to=Porto))
      went(who=Ana, action=moved, to=Porto, when="2026-03")
py    f2 = works_at(who=Bruno, org="Northwind", since="2026-06")  ← certa, uma linha só
py    del f3                                                      ← conta como errada (era
                                                                     "vendeu o Polo"): apagar
                                                                     também é uma leitura razoável
```

Justiça que tem de ser dita: no último caso o braço Python apagou a nota onde se esperava uma
edição, e a minha régua chama-lhe errada. É 1 caso em 80, e favorece o braço de hoje — não muda a
conclusão. O contrário também acontece: `parcial-07` no braço de hoje mandou a mesma nota duas
vezes (uma como edição, outra como nova) e o framepi recusou a segunda.

### 6. Veredicto para o backlog

- **Leitura:** o Python não ganha. Empata por baixo (−1,9, INCONCLUSIVE), custa +1,3 a +1,7 tokens
  por nota no bloco e +138 tokens na legenda. O −28 % do backlog só existe se as descrições das
  ferramentas encolherem à mesma; a legenda sozinha vai no sentido contrário.
- **Escrita:** o Python ganha por muito — 65/80 contra 42/80, com 3 duplicatas contra 18 e zero
  recusas contra 4. A diferença quase toda vem de `del fN` bater no sítio certo 16 em 20, contra
  `retire=[#N]` 1 em 20.
- Isto sugere um B15 partido: **a entrada `del f12` (e a reatribuição `f12 = …`) aceita-se na
  sintaxe de hoje**, que já aceita "a entrada aceita a sintaxe antiga também" — o bloco continuar a
  sair como hoje. É a parte da escrita que rende, sem o custo de leitura de 25 mil notas em Python.

---

## 17. 2026-12-09 — G2b (a escrita do A17), e a branch 111-rc com o A13 e o A15

### G2b — o terceiro braço, e o portão que não passa

Os mesmos 80 casos do G2, pelo proxy (18081), temperature 0. `split` = o bloco de hoje com os ids
`f12`, o protocolo e a descrição de hoje com `edit it: f12 = …` e `over: del f12`, o parser de hoje
a aceitar `fN = relação(...)` e `del fN`. Placar (certas / duplicatas / não parseia, 80 casos):

| braço | certas | duplicatas | não parseia | retratação certa |
|---|---|---|---|---|
| hoje | 45 | 13 | 3 | 1 / 20 |
| split | 47 | 9 | 4 | 4 / 20 |
| py | 64 | 6 | 0 | 17 / 20 |

Critério do goal.md: certas ≥ 60, duplicatas ≤ 5, não parseia ≤ hoje. **Falha os três.** O `f12` e
o `del f12` sozinhos valem ~1/9 do ganho do Python. O que faz a retratação não é a palavra `del`:
é a nota e a operação estarem na mesma língua — com o bloco na notação de hoje, `del f12` é uma
frase à margem que o modelo raramente usa. Fica em `docs/G2B-SPLIT.md` com três saídas cruas por tipo.

**Nota de medida (culpa nossa, apanhada hoje):** o conversor que tirava os textos do código cortava
o `PROTOCOL` no primeiro acento grave, e o protocolo tem um `\`` escapado na linha de editar. Os
dois braços do G2 correram com o protocolo **partido aos 908 caracteres de 1 628**. Corrigido
(`runs/b15_texts.py`), hoje sobe 42 → 45 e o py fica-se 65 → 64: a conclusão do G2 não muda. A
*leitura* do B15 (`docs/B15-READING.md`, −1,9) mediu um `hoje` coxo, portanto o prejuízo do Python na
leitura é, se algo, maior. Não refiz a leitura: o B15 está fechado no goal.md.

### A13 na branch `111-rc` (commit 5c05807, não faz merge no main)

As seis partes, com testes (test/a13.test.ts, test/protocol.test.ts): as duas frases fora do texto
fixo (protocolo 1 628 → 1 488; descrição do recall −170); linha de cobertura em toda busca por
palavras e no bloco; conjunto fechado (nome ou relação, 30 notas, ordem antiga→nova);
`[noted AAAA-MM-DD]` nos resultados; notas que disputam a mesma coisa com dia e a mais nova
primeiro, no bloco também; HEAL e alias fora da resposta do recall, uma por nota, apanhadas no
`ledger.tips` e entregues com os `check:` do fim do pedido. `nothing.` por palavras passou a ser as
contas (`foundNothing`), e o A9 segue a forma nova. A12: a referência Python não mexeu; as fixtures
de leitura foram regeneradas pelo TS (`tools/regen111.ts --diff` mostra a diferença antes de
escrever): 216 + 34 respostas, 8 seeds difffuzz, 1 checkTextRule. **121 testes, tsc limpo.**

Bug apanhado pelo caminho (já estava no main): `Ledger.loose` ligava o `?` do `scope IN (?)` ao
`kind`, deixando o `limit` por ligar — um save cujo único valor é um número (`note(says=2)`,
`x(a=1)`) rebentava com "datatype mismatch" e a chamada inteira falhava. Ligado, com teste.

### A15, e o teste offline

`src/core/lenient.ts` remenda o texto que chega ao `framepi_remember` (aspas num valor com `( [ =`,
papel repetido → lista, `)` que falta, papéis fora dos parêntesis, `]` a mais) e diz na resposta o
que ajustou. Ficou na fronteira da ferramenta, não no `Memory.remember`, para que a gramática do
reference e as fixtures de escrita não se movam. Dos 281 frames recusados do pacote, 258 eram
sintaxe; **154 passam (60 %)** e nenhum aceite perde um papel nomeado fora de aspas. Ficam
recusados, com razão: 36 `?name=…` (o modelo a usar um marcador do protocolo como nome de papel),
15 valores com aspas dentro, 24 fragmentos, 13 frames acima de 500 caracteres. Em
`docs/A15-LENIENT-SAVE.md` com 10 antes/depois.

O smoke apanhou um mau reparo: sem `(` no texto, a primeira versão fechava tudo numa relação —
`this is not a frame` virava `this()` e era salvo, com o resto da frase deitado fora. O smoke diz
`refused saves counted` (tem de haver recusas) e caiu a zero. Agora, sem parêntesis, só se aceita
com `papel=` depois da relação; teste em `test/lenient.test.ts`. Custou 3 dos 281.

### G1 a correr

`runs/r111-drive.sh`: replay das perguntas sobre a mesma memória final, A-en → B-pt → C-ar → D-ja
com a branch (temperature 0), depois A-en com o 1.1.0 (8286ee3, temperature 0) para o ruído do
replay, depois A-en e D-ja com o 1.1.0 à temperatura do uso normal (**1,0** — o `/props` do servidor
dá `temperature 1.0, top_k 20, top_p 0.95` quando o pedido não manda temperatura, que é o que o pi
faz). No fim, `score` e os três `compare`: `g1.md`, `g1-ruido.md`, `g1-temp.md`. Rate observado no
A-en: ~1 pergunta/minuto com o proxy livre (~4 h/mundo; as primeiras perguntas custaram 3 min cada
porque o G2b estava a usar o GPU com `--parallel 1`).

### O replay perguntava a uma memória vazia

As primeiras 235 respostas do `A-en/framepi-r111` estavam erradas e o log não dizia: o `--replay`
dava ao *replay* um sandbox novo, a extensão calculava o projecto a partir do cwd (§3.6) e abria
uma memória **nova** — 165 das 235 respostas eram «não tenho registo disto». É o erro mais convincente
que há, porque uma memória vazia responde UNKNOWN a tudo exactamente como uma memória que não
encontra, e o run acaba sem um aviso.

O runner passa agora o projecto na cara: `FB_PROJECT`, calculado do workspace do run que está a ser
repetido, e a extensão prefere-o ao cwd (o runner é o único que o define). Vai para `meta.json`, e
um retomar com projecto diferente recusa-se a continuar («os teus `answers.jsonl` são de outra
memória»). O smoke ganhou a check: o `project` do replay tem de ser o do run original. Um smoke de
2 perguntas (`runs/A-en/sm111c`) respondeu `Ilaiko` e `Mendoza` — as notas estavam lá.

Ganha-se com isto `--only id1,id2` no runner: perguntar só as que interessam (as 120 cortadas pelo
tecto, por exemplo) sem pagar horas de GPU para chegar ao fim do mundo.

### G1 a correr de verdade (06:45)

`runs/r111-drive.sh` com a candidata no snapshot `HEAD` (`/root/fp-r111`, worktree destacada:
cada pergunta abre um pi novo, e editar o árvore a meio do run mudaria o sistema medido a meio).
Ordem: **A-en r111 → A-en r110 (o par do ruído) → B-pt, C-ar, D-ja r111 → r110t (A-en, D-ja,
temperatura 1,0)**.

Rate muito melhor do que o receitado: **~3-5 s por pergunta** (28 em 2,5 min), não 1/minuto. O
motivo é o 8 do cache: no replay não se vivem os dias, e o bloco vai no prompt de sistema, por
isso a partir da primeira pergunta o modelo processa centenas de tokens, não 84 000. O mundo
inteiro (280 perguntas) fica em ~25 min; os quatro mundos e os dois runs de ruído em ~3 h.

Primeiras 28 do A-en: 0 respostas de «não tenho registo», as notas com a linha de evidência do
A13 (`noted 2026-04-09`), 1 cortada pelo tecto de chamadas em 28 (3 %, contra 13 % na calibração).

### G1: os 4 mundos da candidata acabaram — e o número é FAIL

`g1.md` (784 grupos, 4 mundos; A = `framepi` da calibração a responder durante os dias, B =
`framepi-r111` a responder **sobre a mesma memória final**, temperatura 0):

**71% → 67%: −4,2 pontos (95%: −7,3 … −0,9). Veredito: FAIL.**

| dim | A | B | Δ | p (Holm) |
|---|---|---|---|---|
| F3 multi-hop | 53% | 37% | **−16** | 0,31 |
| M2 crenças | 55% | 42% | −12 | 1,00 |
| A2 preferências | 67% | 54% | −12 | 1,00 |
| M3 perspectiva | 84% | 75% | −9 | 1,00 |
| M1 uma entidade | 95% | 89% | −6 | 1,00 |
| F2 actualizações | 65% | 66% | +1 | 1,00 |
| T1 episódios | 72% | 75% | +2 | 1,00 |
| I2 proveniência | 93% | 93% | 0 | 1,00 |

- **Nenhuma dimensão está pior com significância** (Holm tudo 1,00, F3 0,31): o FAIL vem só do
  intervalo do global, que não chega a 0. Com a banda de ruído da calibração (framepi × framepi-2:
  −2,9 com 95% de −9,9 … +4,1) −4,2 **está lá dentro**. Sem a régua do replay não se decide nada.
- As espiralões caíram de 13% para **~6%** (14 de 235 no A-en; os outros mundos à espera do score),
  e mesmo assim o F3 piorou: menos buscas não quer dizer melhores respostas de multi-hop.
- **Não há viés de memória entre A e B.** O `ask(at)` do runner congela um retrato por fase
  (`memory-mid`, `memory-end`) e cada pergunta trabalha numa cópia dele (`qmem/<probe>`); no replay
  o `memory-mid` vem copiado da rodada e, como `st.day > world.mid`, o ramo do meio **não** o
  sobrescreve (pi-run.ts:640-653). Portanto as perguntas do meio respondem sobre a memória do meio
  nos dois lados, e as do fim sobre a final nos dois lados. A diferença entre A e B é só o código à
  hora de responder. Tinha escrito «o B responde o meio sobre a memória final» — errado, corrigido
  aqui.

### O que a 1.1.0 no replay marcou: 11% (o bug da memória vazia, medido)

`framepi-r110` (o replay com a extensão de 1.1.0) marcou **11% contra 78% do run da calibração** —
235 respostas, 165 de «não tenho registo». A 1.1.0 não conhece `FB_PROJECT`, portanto o replay abriu
uma memória nova. Deitados fora o `r110` e o `r110t`: com a 1.1.0 não há forma de abrir a memória
doutro sandbox (o projecto é o hash do caminho do workspace, e o `--sandbox` do replay apagaria o
workspace do run original). O par do ruído passa a ser **o mesmo código duas vezes**
(`framepi-r111b`), que é o que uma régua de ruído tem de ser.

### A correr agora (`runs/r111-noise.sh`, 13:10)

`A-en r111b` (ruído) → `A-en r111t` (temperatura 1,0 = uso normal) → `D-ja r111b` → `D-ja r111t`,
e no fim `g1-ruido.md` e `g1-temp.md`. ~4 h, fica pelas ~17:00 UTC. É isto que diz se o −4,2 é
ruído ou se o A13 magoou mesmo o multi-hop.

### A smoke que deixava passar o replay de 11% (`1e4231e`)

A check nova que eu tinha posto — `meta.json` do replay com o mesmo `project` da rodada — **não
vale nada para este bug**: quem escreve esse campo é o próprio runner, a partir do sandbox da
rodada, portanto diz o que o runner *pretendia*, não o que a extensão *abriu*. Prova por remoção:
com `project = projectScope(ctx.cwd)` (sem FB_PROJECT) o smoke continuava verde nos 23.

O que mostra a memória é o que foi dado ao modelo. Duas mudanças:

- **O modelo falso** (`bench/runner/fake-openai.py`) passa a responder a uma pergunta com um id de
  nota lido do bloco da própria memória (`#9 said(…)`). Só o consegue fazer se o bloco lá estiver;
  com memória vazia não há bloco nem `#n`. Os turnos dos dias continuam a responder `Done.` — a
  alteração é só no ramo das perguntas, para não mexer no caminho dos saves nem no do tecto.
- **A check do replay** (`bench/runner/smoke.sh`, `note_ids`) exige: `project` igual (fica, é
  contabilidade), **ids de nota nos `qsessions` do replay**, os **mesmos ids** que a rodada viu, e
  pelo menos uma resposta que não seja UNKNOWN.

Testado dos dois lados: com a linha `FB_PROJECT` → 23 ok; sem ela → `FAIL a replay asks again on
the same memory…`, verdes os outros 22. É o primeiro teste que apanha este bug sozinho.

### O CI com sudo (main `29d8e0b`) — verde

Aplicado o `ci-sudo.diff` em `main` por um worktree à parte (`/root/fp-main`, já removido): a main
do checkout principal estava em `111-rc` e o `pi-run.ts` do runner é lido de lá a cada `replay()`
novo — trocar a ramificação da árvore principal a meio da corrente rebentava com ela. O patch só
mexe em `.github/workflows/ci.yml` e `publish.yml`: `chmod 700 "$HOME"` antes de
`sudo -E env "PATH=$PATH" bash bench/runner/smoke.sh`, com `PYTHONDONTWRITEBYTECODE=1` para a root
não deixar `__pycache__` propriedade da root num checkout do runner.

Run 48324896627 (`check main`, 2026-12-09): **success** — incluindo "The bench's plumbing". Os dois
runs anteriores (08-12 e 09-12 de madrugada) tinham falhado exatamente nesse passo.

### Primeiros números do replay (A = 1.1.0 original; B = 1.1.1 a responder sobre a MESMA memória)

| mundo | A (1.1.0, vivido) | B (1.1.1, replay) |
|---|--:|--:|
| A-en | 78% | **79%** |
| B-pt | 68% | **65%** |
| C-ar | 69% | **58%** |
| D-ja | 68% | **64%** |

Isto mede só o **responder**: a memória é a do A em ambos os lados (o `memory-mid`/`memory-end`
são copiados), portanto a diferença não vem de guardar melhor ou pior. À partida, 1.1.1 responde
piores perguntas sobre a mesma memória — C-ar é o caso pior (−11). O `framepi-r110` do A-en
(código 1.1.0 no mesmo replay) serve de control: se ele também cair face ao A vivido, parte da
queda é do replay, não do 1.1.1. Faltam os replays r110 dos outros três e o `check-runs`.

### A corrente acabou torta: editar um bash que está a correr (`2026-12-10`)

O `runs/r111-drive.sh` foi editado **enquanto corria**. O bash não lê o script todo no início; lê
à medida que avança, pelo que as linhas novas entraram trocadas: o log mostra passos que não
existiam no ficheiro (`framepi-r111b`, `framepi-r111t`) e os `score` por mundo nunca correram.
Depois o `runs/r111-noise.sh` apanhou o resto: tinha um `cd bench` antes dos dois últimos replays
e o `replay()` usava caminhos relativos → `Cannot find module
'/root/framepi/bench/bench/runner/pi-run.ts'` — os dois replays da temperatura de uso falharam e o
`g1-temp.md` ficou a comparar contra um run vazio (69% → 0%).

Regra para o bench: **nunca editar um script de corrida em curso**; escrever um novo com saltos de
`skip <mundo> <dir>` para o que já está feito, e caminhos absolutos dentro de `replay()`, para que
um `cd` a meio não mude o sistema testado.

### O que está feito e o que falta do G1

Feito (tudo temperatura 0, replay das mesmas perguntas sobre a MESMA memória):

| comparação | ficheiro | resultado |
|---|---|--:|
| 1.1.0 → 1.1.1, 4 mundos, mesma memória | `g1-memoria.md` | **−5,1 pts (95%: −8,2 … −1,9) → FAIL** |
| 1.1.1 → 1.1.1 outra vez (régua do replay) | `g1-ruido.md` | −2,5 pts (95%: −6,0 … +0,8) → INCONCLUSIVE |
| 1.1.0 vivido → 1.1.1 replay, mundo a mundo | scorer | A-en 78→79, B-pt 68→65, C-ar 69→58, D-ja 68→64 |

Falta (`runs/r111-temp.sh`, lançado 00:47 UTC):

1. `framepi-r111t` do A-en e do D-ja à temperatura de uso (1,0 — o pi nunca manda temperatura), que
   é a régua do sistema tal como é usado; tinha falhado pelo `cd bench`.
2. O `g1-temp.md` a sério, os `score-r111.txt` por mundo e o `check-runs` → `g1-check-runs.txt`.
3. O veredicto escrito do G1: o −5,1 tem o intervalo abaixo de zero, mas a régua do mesmo código é
   −2,5 com intervalo até −6,0; dizer se isto é FAIL ou INCONCLUSIVE é o passo que falta.

O `framepi-r110t` (1.1.0 à temperatura 1,0) deixou de ser preciso: a régua passou a ser o mesmo
código duas vezes, que é o que decide se a diferença é jogo de uma rodada.

### G1 acabado — 1 h 43 min de régua, e o veredicto (`g1-resultado.md`)

`runs/r111-temp.sh` correu 00:47 → 02:30 UTC: os dois replays à temperatura de uso (A-en 30 min,
D-ja 72 min), os `compare`, o `check-runs`. Um passo falhou por minha causa outra vez: o redirect
`> "../runs/$w/score-r111.txt"` avaliava-se fora do `( cd bench )`, portanto apontava para
`/root/runs/...`. Feito à mão depois, com caminhos absolutos.

| comparação | resultado |
|---|---|
| `g1-memoria.md` 1.1.0 → 1.1.1, mesma memória, 784 grupos | **−5,1 (95% −8,2 … −1,9) → FAIL** |
| `g1-ruido.md` 1.1.1 → 1.1.1, temp 0 | −2,5 (95% −6,0 … +0,8) |
| `g1-temp.md` 1.1.1 → 1.1.1, temp 1,0 (uso) | +1,5 (95% −3,0 … +6,3) |
| control: 1.1.0 vivido → 1.1.0 replay | −2 … +4, média +1,3 — o replay não favorece ninguém |

Mundo a mundo (r110 → r111): A-en +1, B-pt −7, C-ar −9, D-ja −7. Nenhuma dimensão é pior sozinha
(Holm p = 1,00); a queda está na média e é pior fora do inglês. O intervalo do −5,1 não toca zero,
as réguas movem ±2,5: **a 1.1.1 perde, a dúvida é o tamanho**.

### G1d acabado — a revisão do A13 não recupera a queda (`g1d-resultado.md`, `g1d-pack.tar.gz`)

`runs/g1d-drive.sh` correu 05:45 → 09:15 UTC (3 h 30): os 4 replays `framepi-r111r` (111-rc2 =
`5cc2942` + `a13-rev.diff`), temperatura 0, o `compare`, os scores, os números e o `check-runs`.
Um falso arranque: `git worktree add … 111-rc2` recusa porque a branch está checkout na árvore
principal → `--detach` no mesmo commit.

| comparação | resultado |
|---|---|
| **r110 → r111r, 4 mundos (o que decide)** | **−4,5 (95% −7,7 … −1,1) → FAIL** |
| r111 → r111r (o que a revisão recuperou) | +0,6 (95% −2,7 … +3,9) |

Por mundo (r110 → r111r): A-en 78→74, B-pt 72→69, C-ar 67→64, D-ja 71→62. Critérios do G1d:
cortadas 160 (≤130; r111 também fez 160 — não desceu nada), `FALSE_UNKNOWN` 34 (≤26; r110 22),
perguntas com `when`/`as_of` 193 (perto de 146; r111 fez 231), D-ja −9 (nenhum mundo abaixo de −5).
A revisão aterrou de facto: zero `matches:`, 952 respostas com `(all N with`, chamadas/pergunta a
baixar — mas a queda não era só dela. Das 83 perguntas perdidas, 63 são `FORMAT`.

Pelo `goal.md`, perder de novo com o intervalo abaixo de zero é o caso em que **o A13 sai da 1.1.1
inteiro** e a parte 1 (tirar as duas regras) vai sozinha para um G1 próprio.

**Correcção ao meu relatório (o revisor apanhou):** escrevi que as `FORMAT` eram «resposta certa com
embrulho errado». Não são. No G1d, as 63 perguntas `FORMAT` perdidas têm **todas**
`capped_r111r=True`; no G1, as 69 têm todas `capped_r111=True`. `FORMAT` é o scorer a dizer «não
havia linha `ANSWER:`» — o modelo chegou às 24 chamadas sem responder. O que perde é o giro, e o
giro não desceu (160 → 160). Corrigido no `g1d-resultado.md`; as perdas que são resposta são 15
`FALSE_UNKNOWN`, 3 `OTHER`, 1 `HEDGE`, 1 `HYPOTHESIS`.

### G1e: a primeira corrida media framepi **sem memória** — refeita (`111-p` @ `b7deddc`)

A primeira corrida do G1e acabou 16:39 UTC com **−59,0 (95% −63,0 … −55,3)** e este shape:

| mundo | cortadas | `FALSE_UNKNOWN` |
|---|--:|--:|
| A-en | 0 | **195 de 235** |
| B-pt | 8 | 187 |
| C-ar | 70 | 88 |
| D-ja | 140 | 74 |

Não era a parte 1 a perder 59 pontos: era o **runner da main** — a `111-p` foi cortada da main e o
`pi-run.ts` da main não nomeia a memória (`FB_PROJECT`). O replay tem um sandbox próprio, a extensão
hash-a o caminho desse sandbox, e as perguntas foram respondidas sobre uma **memória vazia** (o
`meta.json` do `framepi-r111p` não tinha `project`; o do r110 e do r111r têm `p:bf3ec6c0675c0b78`).
É o bug que a check da smoke (`note_ids`) existe para apanhar sozinha — a check estava na `111-rc`,
não na main, por isso a corrida correu verde.

Feito: `git checkout 111-rc2 -- bench/runner/{pi-run.ts,smoke.sh,fake-openai.py}` (o runner que
calcula o project do `sandbox.json` da rodada, passa `FB_PROJECT`, grava-o no `meta.json` e recusa
retomar com project diferente; `--only`; e a check da smoke) — commit `b7deddc`, push. Sonda antes
de relançar: `--only F1.000@end,F1.001@end,F1.002@end` → `project: p:bf3ec6c0675c0b78` e as três
certas (`Ilaiko`, `Miketh`, `Souket`). Smoke na `111-p`: **23 ok**, incluindo «a replay asks again on
the same memory». Dirs do r111p inválidos apagados; corrida relançada **01:34:46 UTC**.

## G1e medido: a parte 1 sozinha também não recupera (11/12, 01:34 → 05:33 UTC)

Corrida `runs/g1e-drive.sh`, 940 respostas, `g1e-resultado.md`. Valida: os quatro `meta.json` trazem
`project` (`p:bf3ec6c0…`, `p:41f87247…`, `p:0e253496…`, `p:96122a43…`) e é o mesmo do r110; a corrida
de 10/12 às 09:xx foi apagada porque o runner da main não nomeava a memória e o replay abriu uma
vazia (−59, 195 "não sei" de 235 no A-en).

> framepi-r110 → framepi-r111p: 72% → 67%: **−4,5 (95% −7,6 … −1,2) → FAIL**
> framepi-r111r → framepi-r111p: +0,0 (95% −2,9 … +2,9) → PASS (neutro)

A aterragem vê-se: zero `matches:` (a r111 teve 4517), zero `(all `, `nothing.` 465 → 629, perguntas
com `when`/`as_of` 146 → 206, chamadas por pergunta 5,3 → 6,3, cortadas 112 → 162, FALSE_UNKNOWN
22 → 26. O A15 quase não foi exercido: 4 `read as saved except` em 940, nenhuma mensagem acima de
16 000.

**O achado.** Em `src/`, `v1.1.0..111-p` são quatro commits: `171874c` (radical japonês), `dbce79b`
(helpers marcados), `930f387` (A9, a busca vazia refeita diz isso) e `da13668` (a parte 1 + A15). A
`111-p` **não tem** a máquina do A13 no recall nem o A17/A18/A19/A20, e marca 73% — o mesmo que a
candidata completa (r111 73%, r111r 73%). Os três braços estão a ±0,6 uns dos outros e todos 4,5 a
5,4 abaixo da etiqueta 1.1.0. A queda não é do A13: é do tronco depois da 1.1.0. Suspeitos com
comportamento: o **A9** (I1 −21, `nothing.` +164, buscas por data +60) e o **radical japonês** (D-ja
−10 e C-ar −4, os dois mundos com morfologia; A-en −3).

Próxima medição proposta (bissect do tronco, mesmo replay): `111-s` com o A9 revertido, `111-u` com o
radical revertido. ~4 h cada nos 4 mundos; ~1 h cada se for só no mundo suspeito.

## O revisor corrige a leitura do G1e; a queda era a parte 1 (11/12, 06:22)

Eu pus a queda de 4,5 no tronco depois da 1.1.0. **Errado.** A check:

```
for r in v1.1.0 main 111-rc 111-rc2 111-p; do git grep -c "Not in the block" $r -- src/pi/protocol.ts; done
v1.1.0: 1    main: 1    111-rc: 0    111-rc2: 0    111-p: 0
```

As duas frases de busca saíram **nos três braços** (o A13 tirou-as, a revisão não as devolveu, a
`111-p` cortou-as) e os três perdem ~4,5. O tronco não sustenta a explicação: o A9 disparou 4 vezes
em 940 (`nothing (same search as before).` no `g1d-calls.jsonl`), o radical japonês só age em japonês
e o A-en/B-pt/C-ar caíram igual, e o `dbce79b` não muda comportamento. A regra **terminava** a
espiral: "uma vez mais com outras palavras, e então não sei". **A parte 1 sai; as duas frases ficam
como na 1.1.0; o B1+B2 não as pode cortar.** O resto do A13 era neutro.

Corrigidos: `g1e-resultado.md` (com a check e a culpa minha explícita), `docs/GOAL-1.1.1.md` ← o
`goal.md` novo (mapa 4a, a ordem 4b, o G1f, o G5), `docs/BACKLOG.md` (A13 fechado com a causa, o
item 1 riscado, o B15/B1+B2 a trazer a regra de volta de novo).

## G1f a correr: `111-q` = main + A15 + FB_PROJECT, com as regras (11/12, 06:35)

Branch `111-q` (`da13668` → `ba91cde` as regras voltam → `90ccc56` o runner com a checagem da
memória). Em `src/` são dois ficheiros sobre a main: `lenient.ts` (+209) e `extension.ts` (+30).
`npm test` 114/114; smoke **23 ok** com sudo. Obra `/root/fp-r111q` destacada em `90ccc56`.

`runs/g1f-drive.sh` (novo, com duas coisas que o do G1e não tinha): depois de cada replay lê o
`project` do `meta.json` e **pára** se o run não nomeia a memória, e antes de comparar exige que as
rondas do mundo tenham todas o mesmo `project`. Compara **r110 × r111q** (decide) e **r111p × r111q**
(a parte 1 isolada), e o `g1f-numeros.tsv` traz cortadas, FALSE_UNKNOWN, perguntas com `when`/`as_of`,
chamadas por pergunta, respostas do recall sem nada, `(all `, e o I1 (acertos/total).

## G1f medido: a base `111-q` também perde (11/12, 06:35 → 09:55 UTC)

> framepi-r110 → framepi-r111q: 72% → 68%: **−3,4 (95% −6,4 … −0,3) → FAIL**
> framepi-r111p → framepi-r111q: **+1,1 (95% −2,0 … +4,3) → PASS** (dentro do ruído: o mesmo código
> contra si mesmo deu −2,5, `g1-ruido.md`)

Por mundo (r110 | r111p | r111q): A-en 78|75|**76**, B-pt 72|70|**72**, C-ar 67|63|**60**,
D-ja 71|61|**65**.

**A leitura que sai disto é outra:** as duas regras valem ~+1,1, não 4,5 — o intervalo atravessa o
zero. O que fica entre a etiqueta 1.1.0 e a `111-q` (A9 + radical + A15) carrega os 3,4 que falham o
critério. E a perda não está na abstenção: os erros do I1 são **todos `FORMAT`** (o teto de 24
chamadas, não o embrulho) — 10 na 1.1.0, 17 com a parte 1, 19 na base. Cortadas 112 → 141;
FALSE_UNKNOWN 22 → 25; chamadas por pergunta 5,23 → 5,84. O A9 é o único item do tronco que muda a
busca, e muda-a no sentido de mais chamadas; dispara 15 vezes em 940, o A15 9.

## G1u a correr: o radical japonês fora, só no D-ja (11/12, 13:19)

`111-u` = `111-q` com `171874c` revertido (`npm test` 113/113, pushado `0f7761f`). É o que o `goal.md`
manda num FAIL do G1f. `runs/g1u-drive.sh` compara r110 × r111u e r111q × r111u e pára se o
`meta.json` não nomear a memória. Se o D-ja voltar aos ~71 o radical é parte da queda; se ficar nos
65, o único candidato que resta é o A9.

## G1u medido: o radical japonês não é a queda (11/12, 13:19 → 14:28 UTC)

`111-u` = `111-q` com `171874c` revertido, só no D-ja, 235 respostas, `project` certo.

> r110 → r111u: 71% → 66%: **−4,2 (−9,7 … +0,9) → INCONCLUSIVE**
> r111q → r111u: 65% → 66%: **+1,0 (−3,9 … +5,7) → INCONCLUSIVE**

Tirar o radical mexe +1,0 num mundo onde ele só podia morder. Excluído. Sobram do tronco o **A9** e o
**A15**, e a perda está toda nas perguntas que morrem no teto (I1: erros todos `FORMAT`).

## G1s a correr: o A9 fora e o controlo do ruído, os dois no C-ar (12/12, 20:08)

`runs/g1s-drive.sh`, ~2 h: `framepi-r111s` (`111-s` = `111-q` com `930f387` revertido, `npm test`
113/113, pushado `c5fb622`) e `framepi-r111q2` (o mesmo código da base outra vez = o ruído deste mundo
e deste código, que é o que o critério do framebench exige como margem). Saem `g1s-vs110.md`,
`g1s-vs-q.md` e `g1s-ruido.md`. O C-ar foi escolhido porque é o mundo que mais perdeu (−7).

## 13/12 02:10 UTC — G1h fechado: o −7 do árabe era uma tiragem baixa

Quatro rondas novas, 235 respostas cada, todas na mesma memória da ronda que repetem:
`C-ar/framepi-r110b`, `C-ar/framepi-r111q2`, `D-ja/framepi-r110b` (o `framepi-r111s` parou aos
188/235 à mão; directório `framepi-r111s-parcial`, não pontuado).

| mundo | 1.1.0 | 1.1.0 repetida | base | base repetida |
|---|--:|--:|--:|--:|
| C-ar | 67 | 69 | **60** | **69** |
| D-ja | 71 | 71 | 65 | — |

- O mesmo código da base move **9 pontos** entre duas rondas no C-ar (`r111q` × `r111q2`: +8,9, PASS).
- Com duas rondas de cada lado (`mean-compare.py`): 68 → 65, **−3,6 (−7,7 … +0,7) INCONCLUSIVE**.
- Perdas estáveis (`stable-losses.py`): **2 perguntas**, ambas `FORMAT` com `capped: calls`; 51 de 234 mudam dentro do mesmo código; espelho 1.
- O tecto de chamadas é o único sinal dos dois lados: cortadas 19→23% (C-ar), 18→22% (D-ja).
- Pacote: **`g1h-pack.tar.gz`** (608 KB, 104 caminhos, `erros.txt` vazio, todas as rondas com o mesmo `project`).

## 13/12 02:40 UTC — coluna do tecto no bench, e o G4 medido

- **framebench-2, a coluna pedida:** `report.py` passou a trazer, em cada relatório, `compare` e
  tabela, o número de perguntas que bateram no tecto de 24 chamadas **e o mesmo placar sem elas**.
  Nos quatro pares do G1h: `r110b × r111q` no D-ja passa de **−5,9 (FAIL) para +1** sem as cortadas;
  a repetição da base no C-ar cai de +8,9 para +4. Check no `selftest` (a linha `report:`).
- **G4 (B3 + B22), offline, sem corrida:** 13 perguntas de forma têm a nota na memória final; hoje
  **0** a trazem entre as 12 primeiras, **com os afixos dos gatilhos ligados aos fatos, 10**; a gémea
  `plain` traz 13; **0 regressões**. Sobram 3 (duas de composto em inglês, uma árabe — raiz, não
  afixo). **O B3 entra.**
- **B22: 0 perguntas dos 4 mundos têm identificador no texto** — mesmo motivo do G5a, mesmo destino:
  opcional, para o uso real.
- Código novo: `tools/g4-morph.ts` (usa o `wordHits` e o `Index.byKind` reais, abre uma cópia da
  memória no `/tmp`), `bench/runner/g4-atoms.py` (a regra do `atoms.py`), `bench/runner/g4-report.py`
  (`g4.md`, `g4.tsv`).
- A correr: `framepi-r111s` (o braço do A9 acabado, 201/235 às 02:27).

## 13/12 02:52 UTC — o B3 implementado, numa branch própria

`b3-affix-facts` (`8637a70`, pushada): `Index.expandFacts` liga os afixos que a memória aprendeu
também aos fatos (regras ficam com o gatilho inteiro), nas duas passadas onde o recall pontua fatos e
experiências. 116/116 testes, `tsc --noEmit` limpo. O G4 re-medido com a função que entra: 13
medíveis, 0 hoje, 10 com ela — o mesmo número. Não entrei na `111-q`: falta o replay (penalidade de
morfologia do F4 a cair, bloco a não crescer).

O `framepi-r111s` vai em 206/235; o pacote refaz-se quando ele acabar.

## 13/12 03:22 UTC — o A9 acabado, e a resposta é "giro, não memória"

`framepi-r111s` (a base sem o A9) fechou 235/235 às 03:04:

| | r111q (com A9) | r111s (sem A9) |
|---|--:|--:|
| overall no C-ar | 60% | **65%** (+4,9; 95% −1,5 … +11,3; PASS) |
| cortadas pelo teto | 53 | **43** |
| **placar sem as cortadas** | **84%** | **85%** |

A mesma base repetiu-se a si mesma em +8,9 neste mundo, e sem as perguntas cortadas a diferença entre
as duas é 1 ponto. O A9 não custa nem ganha memória: gasta menos ~7 perguntas a espiralar em buscas
vazias. Fica dentro.

A correr: `framepi-r111b3` no B-pt (o replay do B3), 96/235 às 03:22.

## 13/12 13:45 UTC — acabou a fila; pacote refeito; GPU parada desde as 03:43

- **B3 no replay (B-pt, `framepi-r111b3`, 235/235, fechou 03:43):** overall 72% → 72% (+0,1, INCONCLUSIVE),
  cortadas 17 → 13; **5 das 6 perguntas de forma já estavam certas sem o B3**. Mudou 1 de 6 (para pior), que
  vale 16 pontos de penalidade e é ruído de uma ronda. O replay mostra que o B3 **não fez mal**; o ganho dele
  é o da porta offline (0 → 10 de 13). Corrigido o `b3-f4.py`, que procurava `scores.jsonl` sem o mundo no
  caminho (dava tudo ✗).
- **`g1h-pack.tar.gz` refeito: 688 KB**, com as 14 rondas dos 4 mundos (mesmo `project` por mundo), as 8
  sessões das perdas estáveis, o G4, o braço do A9 (`g1s-vs-q.md`, `g1s-vs110.md`), o braço do B3
  (`g1b3-B-pt.md`, `g1b3-f4-B-pt.md`, `g1b3-vs-q.diff`), os quatro scripts novos do bench, smoke 23 ok e
  `npm test` 114/114. `erros.txt` vazio.
- Nada a correr desde as 03:43.

## 22/12 01:00 UTC — o muro de D-ja, e o que estava por trás dele

**O que se viu:** 74 tentativas em `D-ja/framepi-110b`, cada uma a morrer em ~25 s antes de
pedir a primeira token, e o cão de guarda a relançar o driver 73 vezes. Catorze horas de GPU
parada e nenhuma pergunta feita ao modelo.

**A causa não foi o D-ja.** O guarda do sandbox procurava ficheiros que contivessem os *nomes*
inventados do mundo. É a pergunta errada e uma chave pior: `Lema` é um apelido num texto de
teatro espanhol, `Hino` é um hino, `Funil` é um funil, `Musko` está dentro de *Muskogee*,
`Denis` dentro de *Denise*, e `Daar`/`Kela` são tokens do vocabulário do Qwen4. **Sete dos
dez mundos** eram recusados sem terem sido corridos — o D-ja foi só o primeiro da fila. O
corpus em `/models` (20/12, 96 057 ficheiros legíveis pelo uid do agente) nunca contém uma
cópia de um mundo: procuradas 83 frases longas dos 10 mundos em todo o disco, e só bateram
ficheiros nossos, privados.

**O que estava mesmo errado** eram três coisas, e nenhuma é o mundo:
1. O guarda procurava nomes em vez de cópias, e corria *como o agente*, o que obriga a dar-lhe
   as frases do mundo numa linha de comandos que ele lê — a prova fugia para o testado.
2. O cão de guarda não sabia distinguir *morte* de *resposta*. Um portão que recusa é uma
   resposta; relançar 73 vezes é gastar o dia a fazer a mesma pergunta ao mesmo muro.
3. Eu não olhei para o `g-drive.log` durante 14 horas. O `check-runs.py` contava rondas vivas,
   e uma ronda que morre em 25 s nunca está viva quando se olha.

**Como está agora** (`bench/runner/pi-run.ts`):
- Procura **frases do mundo** (72–169 por mundo, ≥70 caracteres) e não nomes; um ficheiro só
  suspeito por *dois nomes diferentes a menos de 300 caracteres* um do outro, e inteiros — o
  que mata o vocabulário do tokenizer e o *Muskogee* sem matar o teste.
- Corre **como root** e julga cada ficheiro pelo `agentCanRead` (bits de modo de cada pasta
  acima, uid/gid 64321, sem grupos extra). Root vê um superconjunto do que o agente alcança:
  engana-se a recusar, nunca a deixar passar. 5 s de disco, 7 000–8 800 ficheiros por mundo.
- `--guard-only`: pergunta a mesma pergunta a todos os mundos **antes** de gastar uma hora de
  GPU. Feito agora: 10/10 limpos.
- `runs/g-drive.gate` escrito por um portão (código 4 do runner, ou 3 tentativas na mesma
  ronda) → o cão **não** relança; `cat` diz porquê, `rm` retoma. Falhas transitórias continuam
  a ser retomadas onde pararam — o `progress` e o instantâneo de cada dia não se tocam.
- `bench/results/guard-waivers.json`: quando um recuso é um julgamento, escreve-se lá o motivo
  (mundo → ficheiro → porque deixei passar) e o guarda diz que dispensou. Está `{}`.

Prova da guarda, com ficheiros plantados em `/var/tmp`: uma frase do mundo → **recusa**
(`/var/tmp/fp-copy.txt`); dois nomes inventados juntos → **recusa**; uma só colisão de
substring → **deixa passar**; nada plantado → **deixa passar**. As quatro, a 22/12 00:34.

## 22/12 01:44 UTC — pausa pedida; nada se perdeu

Parado por pedido, com `touch runs/PAUSE`. A ronda em curso parou ao fim da pergunta que
estava no ar (`PAUSE: ... waiting (01:44:20)`) e ficou à espera, viva, sem cortar pergunta a
meio. O tempo parado é descontado (`pausedMs`), por isso as durações do `meta.json` continuam
honestas.

Onde está: `D-ja/framepi-110b` com `progress.json` = `{"day":21,"mid":true}` e `daystart.json`
daquele dia — 22 dias vividos, 229 linhas de `ingest.jsonl`. Ao relançar, retoma no dia 21 e
re-vive só esse dia a partir do instantâneo gravado; os 20 dias anteriores não se tocam.

Estado da campanha: **8 rondas terminadas** (A-en 111c/110b/`q-search-b`, B-pt 110b/111c,
C-ar 111c/110b/`q-search-b`), **15 por correr** (D-ja 110b a meio + D-ja 111c + D-ja
`q-search-b` + E–J × 2). À média medida (1,35 h por ronda; `q-search-b` 2,05 h) são ~21 h de
fila, com a guarda nova a custar ~1,5 min por ronda.

Para voltar a_startar_, daqui a umas horas ou uns dias:

    cd /root/framepi
    rm runs/PAUSE                  # a ronda viva continua em ~2 s; o driver e o cão seguem-se
    pgrep -af "pi-run|g-drive"     # se não estiver NINGUÉM vivo: bash runs/g-drive.sh
    cat runs/g-drive.gate 2>/dev/null   # se existir, a campanha está parada por um motivo escrito

O driver salta rondas terminadas e retoma as parciais; o cão (`runs/g-watch.sh`, 3658) não
lança nada enquanto `runs/PAUSE` existir e não relança nunca com `g-drive.gate` escrito.
Para ler quando se voltar: `runs/g-drive.log` (cada ronda e o que custou),
`bench/results/1.1.1/g-progress.tsv` (uma linha por ronda), `bench/results/1.1.1/g-verdict.md`
(o `VEREDITO:` sai sozinho no fim).

## 26/12 21:20 UTC — G acabada: 23/23, `VEREDITO: PASS` nos três critérios

A campanha fechou sozinha às 14:47 de 25/12 (`== G acabada` no `runs/g-drive.log`). Ficou
~30 h à espera de alguém a olhá-la; não havia nada para vigiar — o cão viu `G acabada` e saiu.

**Veredito (110b × 111c, 2320 grupos, os 10 mundos juntos):** 73,8% → 79,5% · **+5,7**
(95% +3,6 … +7,7). O A/A do mesmo código duas vezes: 75,0% → 73,8% · −1,2 (95% −3,1 … +0,9).

1. cortadas caem em ≥ 8 de 10 mundos → caíram em **10** (6→1, 16→2, 45→8, 62→15, 11→1,
   18→1, 37→8, 71→12, 14→1, 18→1) — PASS
2. ponta de baixo **+3,6** ≥ ponta de baixo do A/A **−3,1** — PASS
3. `111c` acima do `search` (A-en, C-ar, D-ja juntos): 71,4% → 78,2% · **+6,9**
   (95% +3,1 … +10,6) — PASS

**Faltava o critério 3.** O plano tem três regras; o `g-verdict.py` avaliava duas e escrevia
`VEREDITO: PASS`. Corrigido em `7b74d05`: agora avalia as três e a linha de máquina só sai
quando a do `search` está escrita.

**O que a média esconde:** o ganho vem de C-ar (+10,1), D-ja (+9,7) e H-ja (+17,2). A-en
(+0,9), E-en (+1,2), G-ar (+2,8) estão dentro do ruído próprio; I-en fica em −0,8
(95% −6,1 … +5,0) com as cortadas a caírem na mesma (14→1). Contra o `search`, o D-ja é
+0,5 (95% −6,7 … +8,0) — o que passa é o conjunto, não cada mundo.

**Estado da máquina:** nada a correr; servidor livre; `runs/g-drive.gate` não existe.

**O que o plano põe depois disto (`plans/plano-1.1.1-final.md`, "Depois do G3, só com o meu
ok"):** (1) 1 h com raciocínio ligado nas perguntas que cortavam em C-ar/D-ja, diagnóstico
apenas; (2) o release — subir a versão, tag `v1.1.1`, publicar, com as notas a dizerem contra
que árvore foi medido (1.1.0 + A8 + A9) e qual é o tamanho do ruído; (3) o `g3-pack` parte 1
(os compares, o tsv por ronda, as perdas da 1.1.1 por mundo com 3 sessões de perda, a árvore
de aprendizado, o resultado da fase V, os `meta.json`).

## 26/12 23:55 UTC — pack parte 1 feito; hora de raciocínio corrida; nada em falta

**Pack:** `bench/results/1.1.1/g-pack/` (28 entradas, 300 KB em `.tar.gz`), regenerável com
`bash bench/results/1.1.1/scripts/g-pack.sh`. Contém os compares (veredito, A/A, 111c × média
das duas 1.1.0, core sem M3), `numeros.tsv` (30 rondas × 16 colunas, com fechamentos),
`arvores.tsv`, `perdas-<mundo>.md` + sessões, `classificacao.md`, `fase-v/`, `meta/` e um
`LEIA-ME.md` com a ressalva escrita.

**Três silêncios arrumados no caminho** (commit `2a228f7`): as ferramentas do pack estavam
partidas pelo L1 (a raiz subia três níveis e caía em `bench/results` — entrou `scripts/repo.py`);
o `g6-numbers` contava **zero fechamentos** porque procurava `export const NO_MORE` e em 1.1.1
é um const de módulo; e as rondas nunca tinham sido pontuadas (`scores.jsonl` — 50 pontuações
corridas). Ficam com a raiz velha, partidas: `b3-f4`, `g4-atoms`, `g4-report`, `g5a`,
`g6b-compare`, `g6b-stamp`.

**Hora de raciocínio** (`runs/fb2/<mundo>/r-think-*`, driver `runs/think-drive.sh`): 130
perguntas cortadas, voltadas a perguntar sobre a memória da própria ronda, com thinking médio.
Durou **1 h 28** (21:35 → 23:04), não as 5‑6 h que eu tinha estimado. Resultado em
`g-pack/diagnostico-raciocinio.md`: **129 de 130 deixam de bater o tecto de 25 chamadas**,
a mediana cai de 25 chamadas / 39‑52 s para **4‑5 chamadas / 12‑18 s**, e 76 passam a acertar —
mas esse último número é um **tecto**, porque o `--replay` copia o `fp` com os notes que as
outras perguntas do fim gravaram (88 no D‑ja, 119 no C‑ar); para medir o efeito do raciocínio
sem memória emprestada era preciso um instantâneo da memória antes das perguntas do fim, e o
runner só guarda `memory-mid`. Isso ficou no backlog.

**Estado:** nada a correr, GPU livre, nenhum portão. Falta só o release (bump, `CHANGELOG`,
tag `v1.1.1`, publicar), que é do dono.
