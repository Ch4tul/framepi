# Plano final da 1.1.1: do fim dos rivais ao release

**Começa agora: a fila do G3 terminou em 16/12, com a parte 2 do pacote.** Ela começou depois que o B-pt dos rivais e o full no A-en terminaram (os rivais de C-ar e D-ja foram cortados em 16/12: nenhum deles muda decisão, e o `search` desses idiomas roda agora na fase G, vizinho da 1.1.1). Este arquivo substitui o `prompt-g3-111.md`, o `prompt-ajuste.md` e o adendo. Anexos:
- `spec-1.1.1.md` → `docs/spec-1.1.1.md`;
- `goal.md`, `backlog-framepi.md`, `backlog-1.1.2.md`, `backlog-1.1.3-empresa.md` → `plans/` (ver fase L1);
- `auditoria-codigo.md` e `grafo.svg` (a auditoria de código, com as listas de duplicação, morto e números mágicos) → `plans/reviews/`.

**Por que mudou.** Duas revisões independentes, uma de direção e uma de código, rodaram em 15/12. As duas estão em `review/` e eu conferi o que elas acharam. Daqui saem:
- um ajuste no A18;
- 5 bugs reais;
- um G3 intercalado com regra de decisão escrita antes;
- **uma limpeza grande do código antes do G3**, para o release medir e publicar o código limpo e a 1.1.2 já nascer sobre ele.

## Antes da fase C: uma pendência do G3

O `g3-dirty.diff` diz, no texto, que nenhum arquivo rastreado do bench estava modificado. Mas o próprio diff mostra `bench/runner/pi-run.ts | 11 +++++++++--`, um arquivo rastreado com 9 linhas a mais e 2 a menos. Mande:
- o diff completo desse arquivo;
- se ele já estava assim durante as rodadas `framepi-110`/`framepi-111` (horário de modificação, reflog);
- o que ele muda.

Se for só a gravação dos commits no `meta.json`, commite-o antes da fase C. Se mudar algo do que o agente vê ou de como as perguntas rodam, me avise antes de seguir.

## As fases e os portões

| Fase | O quê | Quem usa o servidor | Portão para seguir |
|---|---|---|---|
| **C** | comportamento: A18 por ato de trabalho, 5 bugs, `FRAMEPI_CONTEXT` → tag `1.1.1-rc` | a IA | testes + `tsc` + a simulação C4 |
| **V** | conferência do texto novo do fechamento (`r111c`), ~2–3 h | GPU (a IA parada) | critério da fase V |
| **R** | rede de segurança: transcrições-ouro do `1.1.1-rc` | a IA (CPU) | determinismo + cobertura ≥ 85% das linhas de `src/` |
| **L** | limpeza estrutural, em 5 etapas | a IA | **saída idêntica byte a byte à ouro** em cada etapa |
| **G0** | o A18 em tarefa longa, num Pi filho | GPU, ~1 h | nenhum fechamento indevido |
| **G** | G3 intercalado | GPU | regra de decisão pré-registrada |

A ordem importa: o comportamento fecha (C e V) antes de a ouro ser gerada (R), e a limpeza (L) só mexe em estrutura.

Se algum portão falhar, **pare e me mande o que falhou**. Não contorne.

---

## Fase C — comportamento (na `111-rel`; os itens marcados também na `111-ab`)

**C1. A18 por ato de trabalho** (também na `111-ab`).
- **A regra.** A contagem de buscas zera numa mensagem do usuário ou numa chamada de `edit`/`write`. `read`, `bash`, `framepi_remember` e qualquer outra ferramenta não zeram. Com 11 buscas desde o último ato de trabalho, fecha.
- **Os textos, literais e inteiros** (nada de constante concatenada com pontuação):
  - com notas: `no more searches for now. What your searches found, most often first:` + a lista + `You have searched enough: answer from this and the block, or say you don't know.`
  - vazio: `no more searches for now. Your searches found nothing: answer from the block, or say you don't know.`
  - chamadas seguintes: `no more searches for now: answer from what you have, or say you don't know.`
- **Testes**, que comparam com **a string literal**:
  - 11 buscas seguidas fecham;
  - busca × 10, `bash`, busca fecha;
  - busca × 10, `edit`, busca × 10 não fecha;
  - uma mensagem nova reabre;
  - o fechamento só lista as notas desde o último ato de trabalho.

**C2. Os 5 bugs da auditoria de código.** Cada um com um teste que falhava antes.
1. **Hashes velhos depois do fechamento** (`recall.ts:110`, `extension.ts:303`). `recall()` devolve o que imprimiu, e vazio quando só responde texto. Também na `111-ab`.
2. **`request.: answer`** (`recall.ts:49,59`): resolvido pelos textos literais do C1. O teste de hoje (`test/recall.test.ts:144`) compara a constante com ela mesma e sai. Também na `111-ab`.
3. **O save leniente corrompe texto fora do BMP** (`lenient.ts:115-123`): o índice conta code points e o `slice` conta UTF-16. Corte sobre `[...t]` calculado uma vez. Testes com CJK Ext-B (`𠀀`) e emoji.
4. **Rótulo de contexto com caixa no comando e sem caixa na tool** (`extension.ts:344` × `:193`): um `contextNamed(word)` com `COLLATE NOCASE`, usado pelos dois.
5. **`npm run fixtures` destrói 10 testes:** o script sai do `package.json`, e as fixtures viram dados congelados.

**C3. `FRAMEPI_CONTEXT`.** Uma variável só: um valor `p:…` vale como está. O `FB_PROJECT` continua lido como apelido, e o runner dá os dois.

**C4. Simulação do contador (CPU).** Para cada sessão do `r111a`, `r111a2`, `r111b` e `r111b2` (C-ar e D-ja) e das 940 respostas da calibração:
- simule o contador antigo e o novo sobre a sequência de ferramentas;
- liste toda resposta do `framepi_recall` que mudaria (fecha em outra chamada, ou reabre).

`C-ar M2.158` (G6b) e `D-ja M2.147` (G6) alternam `bash` e busca: com a regra de `edit`/`write`, não devem mudar. Se alguma mudar por outro motivo, pare.

**C5.** `npm test`, `tsc` e o smoke do bench. Commit na `111-rel`: **`1.1.1-rc`** (tag local). Esse commit fixa o comportamento da 1.1.1: daqui até o release, nada muda o que o framepi responde.

---

## Fase V — o texto novo do fechamento (GPU, ~2–3 h)

`framepi-r111c`, uma rodada por mundo, só nas perguntas do G6b (77 no C-ar e 67 no D-ja), com `--replay`. A branch é a `111-ab` com C1 e C2.1–2: sem o B3, como no G6b, para comparar.

**Critério, contra `r111b` e `r111b2`:**
- cortadas no máximo iguais à maior das duas;
- acertos no mínimo iguais ao menor dos dois.

Se falhar, pare: o comportamento ainda pode mudar, e só depois dele fixado é que a ouro (fase R) é gerada.

---

## Fase R — a rede de segurança (transcrições-ouro, só CPU)

A limpeza da fase L mexe em muito código. O que garante que nada mudou não é o bench, que é ruidoso, caro e precisa de GPU: é rodar **as mesmas entradas reais** pelo código antes e depois e comparar as saídas byte a byte.

**R1. `tools/golden.ts`.** Usa o host falso do Pi que os testes já têm (`test/extension.test.ts`) e reproduz sessões gravadas **sem LLM**:
- para cada mundo, abre uma memória vazia;
- percorre as sessões em ordem: mensagem do usuário (`before_agent_start` → o bloco), cada chamada de ferramenta do framepi com os argumentos gravados, os resultados das outras ferramentas (alimentam a trilha), e `agent_settled`;
- o relógio vem dos timestamps gravados.

**Grava, em ordem, toda saída do framepi:**
- o bloco de cada pedido;
- a resposta de cada tool, com `details`;
- os checks;
- o texto do `/framepi` no fim de cada mundo.

O modelo não roda. As chamadas dele são repetidas como foram gravadas, mesmo que a saída agora seja outra: o que importa é que as duas versões do código recebam as mesmas entradas.

**R2. As entradas:**
- as rodadas vividas do framepi na calibração (4 mundos do framebench-1, com as tarefas);
- as rodadas vividas `framepi-110` do framebench-2 (10 mundos);
- as sessões de replay do G6 e do G6b.

**R3. A ouro.** `node tools/golden.ts --out golden/` no `1.1.1-rc`. Rode duas vezes e confira que as duas saídas são idênticas (determinismo). Se não forem, ache a fonte (relógio, ordem de `Map`, aleatório) e conserte antes de seguir.

**R4. Cobertura.** Rode a ouro com `c8` (ou `node --experimental-test-coverage`) e reporte o percentual de linhas de `src/` executadas. **Portão: ≥ 85%.** O que ficar fora vira caso de teste unitário antes da fase L.

**R5. O custo do bloco (achado da parte 2 do G3).** A 1.1.1-pre gastou menos tokens por pergunta (A-en 18,0k → 13,2k, B-pt 27,9k → 18,4k) e **mais por turno vivido** (A-en 20,1k → 25,3k, B-pt 29,5k → 36,2k, cerca de +25%). A suspeita é o B3 trazendo mais fatos para o bloco automático; o A15 aceitando mais saves também conta. Passe as mesmas entradas da ouro pela `fp-110` e pelo `1.1.1-rc` e compare, por pedido:
- os tokens do bloco (média, p90 e máximo);
- quantos fatos e quantas regras o bloco traz;
- quantos saves passam.

Não muda nada da 1.1.1. É para as notas do release dizerem o custo com a causa, e para a 1.1.2 decidir se o bloco precisa de teto.

---

## Fase L — a limpeza (da auditoria, `plans/reviews/auditoria-codigo.md`, seções 3, 4 e 7)

**Regra de cada etapa:**
- só estrutura, nenhuma mudança de comportamento;
- no fim: `npm test` (120+), `tsc` limpo e `golden` **idêntico à ouro do `1.1.1-rc`**;
- um commit por etapa;
- se a ouro mudar, reverta a etapa ou ache a causa. Nunca "atualize a ouro".

A ordem vai do mais seguro para o mais arriscado:

**L1. Higiene do repo.**
- Os 12 arquivos de resultado da raiz → `bench/results/1.1.1/`.
- Os scripts de experimento do `bench/runner` (`g1*`, `g4*`, `g5*`, `g6*`, `g6b*`…) → `bench/results/1.1.1/scripts/`. O `g6-numbers.py`, que já não roda, sai.
- As sondas soltas de `tools/` saem (ficam no histórico), exceto o `golden.ts`.
- `GOAL-1.1.1.md`, `BACKLOG.md` e os backlogs de versão → `plans/`, fora do pacote npm (`files` no `package.json`).
- A CI sem passos duplicados.
- **`docs/DECISIONS.md`, uma página:** os princípios (com o 1 revisto) e cada decisão da 1.1.1, com data, a evidência em uma linha e o link para o resultado. Substitui o vai e volta entre GOAL e BACKLOG para quem chega no repo.

**L2. A referência Python numa tag.**
- Crie a tag `reference-1.04` no commit atual.
- Tire da árvore `reference/`, `tools/oracle.py` e `difffuzz-sweep.ts`.
- As fixtures ficam como dados congelados e os testes que as usam continuam.
- `AGENTS.md` e README: uma regra só, "o TS é a referência de comportamento; as fixtures são dados congelados da 1.04".

**L3. Morto e duplicado** (as listas com arquivo e linha estão na auditoria, seção 4):
- `Ledger.applyOp`, `Ledger.externalNow`, `Index.triggerOf`, o parâmetro `ctx`/`inCtx` e os parâmetros que nunca recebem valor;
- as 8 lógicas duplicadas viram uma cada;
- um scanner só no `lenient.ts`;
- os wrappers que só repassam (`contextsLineCache`, `scopesOf`, `whenTest`/`sentenceTest`);
- os exports usados só no próprio arquivo deixam de ser exportados;
- números mágicos viram nomes em `config.ts`, cada um com uma linha de porquê (os 38 valores de `C`/`CPI` também);
- os idiomas repetidos viram um helper: a "raiz de" `path(x).at(-1)` (13×) e `tokens(endsOf(gate.user))` (4×);
- abstrações com uma implementação só: a `class Unavailable`, que nunca é capturada pelo tipo, sai; o `Core` + `wire()` remontado à mão em 7 testes vira um helper de teste;
- o `prepare()` por regra a cada `evoke` (818 por pedido) vira statement preparado uma vez. A saída é a mesma; é só custo.

**L4. Comentários e prosa.**
- **Comentários:** em inglês, no presente, dizendo o porquê. Sem códigos de item (A15, G6b…) e sem ensaio de calibração; isso é do CHANGELOG e de `bench/results/`.
- **README e AGENTS:**
  - sem número sem fonte;
  - toda afirmação de resultado com link para o arquivo de resultado;
  - sem adjetivo de marketing.
- **CHANGELOG da 1.1.1:** A15, B3, A18 por ato de trabalho, A18b com o texto "for now", A7, A12, os 5 bugs, `FRAMEPI_CONTEXT`, o A9 removido e o princípio 1 revisto. **Não** anunciar o A9.

**L5. Estado explícito (a maior, com tempo limitado: 1 dia de trabalho seu).**
- Um objeto `Call` (projeto, sessão, agora, palavra do usuário, `direct`, `tainted`, `shown`, `commands`) passado como argumento, em vez dos 17 campos mutáveis do `Ledger` escritos de fora.
- As funções devolvem `{text, printed, came, …}` em vez de escrever no ledger.
- O orçamento do A18 vira um objeto `Budget` da extensão.
- O ciclo `Memory`↔`Recall` (o `momentText` trocado em `extension.ts:108`) vira uma chamada explícita da extensão.
- O SQL de fora do `ledger.ts` vira métodos de consulta do ledger.
- `extension.ts` se divide em `extension.ts` + `commands.ts`.
- `test/support.ts` deixa de reimplementar o `applyRun`.
- **As funções longas** se dividem pelo que fazem: o handler do `/framepi` (168 linhas, um subcomando por função), `rememberOne` (135: parse, portão, escrita, índice), `doEvoke` (113) e `search` (83).
- **Os nomes** ficam com um sentido cada:
  - os 7 nomes para "visto/usado" (`came`, `inUse`, `rulesInUse`, `printed`, `shown`, `seen`, `inContext`) viram os poucos que de fato são coisas diferentes, cada um documentado no tipo de retorno;
  - `textOf`, com 3 sentidos, vira 3 nomes;
  - as variáveis de uma letra maiúscula (`P, F, K, G, R, E, B, J`) e o `k` que ora é `Core` ora é índice ganham nome.

**Se em 1 dia a ouro não estiver idêntica, reverta a L5 inteira** e me mande o motivo: ela vai para a 1.1.4, e a 1.1.1 sai com L1–L4.

**L6. Fecho.** Commit final = **1.1.1 congelada**. Reporte:
- linhas de `src/` antes e depois;
- linhas de texto versionado antes e depois;
- cobertura da ouro;
- `git diff --stat 1.1.1-rc..HEAD`.

Depois, na ordem:
1. `git worktree remove /root/fp-111` (se existir);
2. `git worktree add /root/fp-111c <commit>`.

---

## Fase G0 — o A18 em tarefa longa de verdade (GPU, ~1 h, antes da fase G)

O bench só tem perguntas e tarefas curtas. Antes do G3, rode pelo runner, como uma rodada (você parada, o servidor só para isso), **um Pi filho** com a extensão da 1.1.1 congelada (`/root/fp-111c`) e `FRAMEPI_AGENT_DIR` apontando para uma pasta nova.

**Três tarefas longas de código,** cada uma esperando mais de 20 chamadas de ferramenta, num clone descartável do repo do framepi na tag `v1.1.0` (nunca nas árvores de verdade):
1. Uma limpeza do tipo L3 num arquivo: achar duplicação, unificar e rodar os testes.
2. Uma mudança que atravessa vários arquivos, como renomear um símbolo usado em 5 ou mais lugares e ajustar os testes.
3. Uma tarefa que precisa de memória: antes dela, uma sessão curta em que o usuário dita 3 convenções do projeto ("testes em `test/`, nomes em inglês, sem dependências novas"); depois, a tarefa em outra sessão, que só sai certa se o agente lembrar.

**O que contar:**
- quantos fechamentos dispararam e em qual chamada;
- **se algum disparou depois de um `edit`/`write` sem ter havido 11 buscas desde ele** (não pode);
- se alguma tarefa parou no meio por causa do fechamento;
- se a tarefa 3 usou as convenções;
- os tokens do bloco de memória a cada pedido ao longo de cada tarefa, e se o agente repetiu trechos ou citou memória sem ter sido pedido. O bench não tem sessão longa; isto é a primeira olhada barata.

**Portão:**
- nenhum fechamento indevido;
- nenhuma tarefa largada por causa dele.

Se falhar, pare e me mande as sessões.

## Fase G — G3 intercalado (GPU, ~2 dias)

**Rodadas vizinhas por mundo,** alternando a ordem: `framepi-111c` (`/root/fp-111c`) e `framepi-110b` (`/root/fp-110`).
- A ordem: A-en 111c → 110b, B-pt 110b → 111c, C-ar 111c → 110b, D-ja 110b → 111c, e assim até o J.
- **Intercalado é por rodada (um mundo inteiro), nunca por pergunta:** o G3 é vivido e cada versão escreve a sua memória.
- **O `search` de novo no A-en, no C-ar e no D-ja** (`q-search-b`), vizinho das rodadas da 1.1.1. O do A-en rodou dias atrás, e os do C-ar e do D-ja foram cortados da fila dos rivais.

**Antes de cada rodada:**
- confira `git -C <árvore> rev-parse HEAD` igual ao commit esperado **e nenhum arquivo rastreado modificado** (`git status --porcelain --untracked-files=no` vazio, a regra do `73fb88d`). Arquivos não rastreados, como o symlink `node_modules` do worktree, podem existir, mas vão listados no `meta.json`. Se o HEAD não bater, ou se houver arquivo rastreado modificado na árvore da extensão **ou na do bench**, não rode;
- grave no `meta.json` esse commit e o do bench, o tempo desde o último restart do llama-server e se a IA estava parada.

As pastas `framepi-111` (a 1.1.1-pre, `4fc3725-dirty`, rodada em sequência) ficam como estão e saem no pacote como resultado preliminar. O rótulo novo é `framepi-111c`, então o runner não as retoma.

**Regra de decisão (pré-registrada):**
- **A/A:** `110` × `110b`.
- **Veredito:** `110b` × `111c`, os 10 mundos juntos e por mundo.
- **Sai, com a ressalva escrita,** se:
  - as cortadas caem em ≥ 8 de 10 mundos;
  - **e** a ponta de baixo do intervalo de `110b` × `111c` fica ≥ à ponta de baixo do A/A.
- **Não sai** se o intervalo fica todo abaixo de zero, ou se a ponta de baixo fica abaixo da do A/A.
- **INCONCLUSIVE não vira mais rodadas.**
- **Contra o `search`:** `111c` − `q-search-b` acima de zero no A-en, no C-ar e no D-ja juntos. O `search` antigo (A-en e B-pt) sai como indicativo. Essa regra mudou por escrito em 16/12, antes da rodada, porque os rivais de C-ar e D-ja saíram da fila.

**O g3-pack.**
- **Parte 1, logo que a fase G terminar:**
  - os compares (veredito, A/A, a 1.1.1 contra a média das duas 1.1.0, por dimensão, o placar "core" sem o M3);
  - os números por rodada em tsv: placar, placar sem cortadas, cortadas, fechamentos e fechamentos certos, chamadas e segundos por pergunta, **tokens por pergunta e por turno vivido**, `FALSE_UNKNOWN`, I1 por classe, horas;
  - as perdas da 1.1.1 por mundo (certas na `110b`, erradas na `111c`, com o tipo de erro) e 3 sessões de perda por mundo;
  - a árvore de aprendizado de cada rodada;
  - o resultado da fase V;
  - os `meta.json`.
- **Parte 2:** a classificação contra os rivais.

---

## Depois do G3 (só com o meu ok)

1. **1 h com raciocínio ligado** nas perguntas que cortavam (C-ar e D-ja, 1.1.0 e 1.1.1). É diagnóstico e não decide nada da 1.1.1.
2. **Release:** o dono sobe a versão, cria a tag `v1.1.1` e publica. As notas dizem contra o que foi medido (1.1.0 + A8 + A9), o tamanho do ruído, o que passou dele e a troca entre cortadas e `FALSE_UNKNOWN`.
