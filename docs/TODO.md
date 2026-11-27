# framepi — checklist de implementação

> Isto é um rascunho de trabalho nosso. Não é texto para o usuário da extensão:
> quem instala lê `docs/protocol-1.04.txt` e `docs/note-1.04.md`.

## Estado (atualizado a cada passo)

| # | Arquivo | Estado |
|---|---|---|
| 1 | `docs/framepi-104.md` (port do protocolo) | **feito** — renomeado: `note-1.04.md` (a nota de uma página), `protocol-1.04.txt` (o que o LLM lê), `spec-1.04.md` (a spec comprada: 9 princípios + topologia + config + §8 expandido) |
| 2 | `docs/PI-API-CHECK.md` | **feito** — 18 perguntas, todas medidas, com a versão do pi (1.6.1), do node (24.22.3) e do SQLite (3.54.1) em que foram medidas. Q10 medido neste harness (`pi -e`); §5 traz a limitação do `.jsonl` de sessão ser por processo |
| 3 | `src/core/language.ts` | **feito** — 1403 tokens + 378 casos de norm + 10 frames + 8 casos de hash, todos batidos contra `reference/ref104.py` |
| 4 | `src/core/frames.ts`, `terms.ts`, `ledger.ts` | **feito** (passo 4a+4b) — gramática/forma canônica/hash (88 casos), termos do frame (20 frames + round-trip das condições), ledger (10 passos, `current`/`cites`/`fts`/`fts_vocab`, `as_of`, imutabilidade, `check`/`rebuild`) |
| 5a | `src/core/learn.ts`, `src/core/index.ts`, `src/core/config.ts` | **feito** — morfologia aprendida (`learn_affixes`/`same_word`/`word_hits`), gatilhos (`match_triggers`, `near_triggers`), `score`, `by_kind`/`count_set`/`relatives`, `df`, `_match` — 8 casos novos batidos contra ref104 (32/32) |
| 5b | `src/core/view.ts` | **feito** — `marks`, `sanitize`, `base_line`, `below` (orçamento de caracteres + `auto`), `render` (um renderizador, `printed`), `viewer`; 5 casos novos (37/37). **Não existe `expand` no ref104**: §5.6 é `path`/`children`/`subtree`/`below`/`render` |
| 8 | `src/core/recall.ts` (`recall`, `previous`, `by_example`, `by_period`, `as_of`, `evoke`/`_evoke`, `moment`, `rules_on_error`, `drop_in_use`) | **feito** — 41 chamadas de `recall` (id, palavra, frame com buracos, período, `as_of` por #N e por data, `as_ctx` permitido e recusado, os dois `invalid`, `give q or when`), 13 de `evoke` (gatilho cheio/meio, valores específicos por tipo, rodapé de quase, ⚠, `already above`, `N more rel(…)`) e 4 de `moment` batendo com o ref104; `moment` entrou no `remember` (hook `momentText`); **58/58** |
| 6a | `src/core/gate.ts` | **feito** — `RISKS`/`risk_of` (11 padrões, primeiro vence, `i`), `said_by_user` (frase que é pergunta não vale), `risk` (só com gatilho ou pai), `external_of`, `refused`; 5 casos × (25 riscos, 42 said, 24 external, 8 refused) = 42/42 |
| 6b | `src/core/gate.ts` (`program`/`bash_external`/`is_external`) | **feito** — 18 `program`, 33 `bash_external`, 11 `is_external` batidos; loopback local, `localhost.evil.com` **externo**, `systemctl restart ssh`/`/srv/ftp`/`ssh-keygen` locais, `--service HTTPS` externo (o programa é `https`) — 47/47 |
| 6c | `index.ts`: `similar`, `pattern`, `review`; `ledger.ts`: `editedPaths`, `p0` | **feito** — 310 probes de `similar` (4 ramos: `the scope`, `the spelling`, caminho, `the relation`, gatilho), 220 de `pattern`, `review` com dobra de falhas, `editedPaths`, `p0` — **52/52** |
| 6d | `ledger.ts`: `move` (§3.6) + `currentScope` | **feito** — raiz com ramo e resultado mudando de contexto juntos, `already exists there` cancelando o movimento inteiro, aposentado recusado, `since` e texto sobrevivendo à ida e volta, `check()` limpo depois; **63/63** |
| 6b | `src/core/trail.ts` (`in_ctx`, `request_focus`, `error_focus`, `derive`, `missed_by_request`, `learning_checks`, `check_text`, `contexts_line`, `CHECK`, `CPI`) | **feito** — trilha sintética (user/tool_call/tool_result/custom/compaction, `ctx`, `wrote`, `origin:'error'`) batendo com o ref104: seen/context/tainted por contexto, o foco (palavras do pedido + últimas 8 mensagens, tool result só pelo começo e fim), o que o checkpoint pede (`use:`/`missed:`/`lesson`/`long`/`full`, uma vez por corrida, só no fim com o intervalo), `check_text` com o bloco §6.5, a linha dos outros contextos; **62/62**. `_old_should_checkpoint`/`_old_checkpoint_message` ficaram mortos no ref104 e ficaram fora daqui |
| 7 | `src/core/learn.ts` | A — `known`/`learn_affixes`, `affix`, `is_doubling`, `words_of` com aprendizado incremental (10% do log) |
| 8 | `src/core/view.ts` | A — `format_lines`/`format_result`/`sanitize`/`cite_lines`/`seen_lines` (§5.7) |
| 9 | `src/core/memory.ts` (`remember`, `_retire`, `_validate`, `_remember_one`, `known_to`, `said_before`, `literal`) | **feito** — 43 chamadas batendo com o ref104: `new`, `already existed ×N`, `updated`, `back`, hint de similar, `pattern:`, `review:`, HEAL, `literal` (comando dito em prosa), cascade de aposentação com hint de undo, `now known to`, `edit refused`, `does not score`, recusa de contexto, limites por chamada e por corrida, avisos (gatilho curto, cita aposentado, risco, sentença, when em palavras) — **54/54**. Falta só o bloco de aprendizado (§7.3), que é do harness |
| 10 | `src/pi/` (`protocol.ts`, `scope.ts`, `entries.ts`, `extension.ts`) | **feito** — as duas ferramentas com a descrição exata e `details {hashes, rules, wrote}`; `session_start`/`session_shutdown`/`input`/`before_agent_start`/`tool_result`/`agent_settled` (nada de `context`, nada de mensagem própria); protocolo como seção constante do system prompt (Q4); bloco do pedido como `custom_message` com `details.hashes`; memória de erro dentro do resultado (2 por corrida); checks puxados dentro da resposta do `remember` e guardados no fim da corrida; `/framepi` e `/framepi rebuild`. **Medido no pi 1.6.1 em `--print`** (ver PI-API-CHECK §The port measured in Pi) |
| 11 | `test/fuzz.test.ts` (TP29) | **próximo** — o fuzz das garantias sobre o núcleo: operações aleatórias com semente, invariantes a cada passo (log só acresce, `check()` vazio, `stateAt` reproduz o estado em qualquer posição, hash de (escopo, texto canônico) não muda, aposentado não aparece ativo, nada volta de escopo fora do que o contexto vê) |
| 12 | TL2 (`sim104` adaptado ao port) e `docs/hf-dataset/` | A (fase B) — um ano de uso em 5 mundos contra a referência; o corpus de 1500 frames com a lista de anti-exemplos |

## O passo 5b já sabe (medido no fixture de 5a)

- **`near_triggers` só dispara com alternativa de várias palavras.** `trigger=[a, b]` vira uma
  condição com alternativas de UMA palavra cada; `half` exige `len(alt) > 1`. O que produz
  alternativa de duas palavras é a **string** dentro da lista aninhada:
  `trigger=[["alpha beta"], ["gamma delta"], echo]`. Foi assim que o fixture conseguiu o caso
  "quase": `alpha delta echo` não casa (#11 tem 3 condições, 1 cheia < `triggerHits`) mas aparece
  em `near`. Isso é o rodapé do bloco (§5.4), não um match.
- **Aprendizado tem de comprar alguma coisa:** `closed/closing` é `False` para memória fria e
  `True` depois de aprender. `test/tests` já é `True` frio (regra dos 2/3 do começo comum).
  `falha/falhou` é `True` pelos **começos** (`bb` do alfabeto latino = 5). Então o teste exige
  que exista par que só o aprendido liga.
- **Rasgo de script:** `unspaced` é Thai/Lao/Myanmar/Khmer/kana/Han. **Árabe e hebraico são
  espaçados** — aspas de caso com `مكتب`/`כתב` não exercitam o ramo de pares; com `ราคา` e `市場`
  exercitam (`market` achado dentro de `一個市場価格の` pelo ramo de pares).
- **`loose` usa `C.candidates`** — `src/core/config.ts` nasceu, a tabela inteira do §8 está lá.

## O que o passo 5 responde antes de escrever linha

- **§5.4** — `match_triggers` é em memória (regras são centenas). Com request, a regra só volta se
  algum hit vier do request; o histórico completa hits, nunca começa. Sem request (memória de erro),
  o foco decide. `score` tem as travas: `min_evidence`, `min_specificity`, teto de regra aposentada,
  teto de regra não-confiável.
- **§5.5** — `plan` é *template-free*: só o nome do role e um literal do texto. Se a regra não tem
  literal e `task_plan` está ligado, `ask` devolve a pergunta que trava a gravação (uma vez).
- **§5.6** — `expand`: raiz → um salteado por profundidade + filhos diretos de cada nível; folha →
  tudo; senão, o caminho da raiz até o mais fundo.
- **§5.8** — `build_query` e as três buscas: `search` (e o `search_similar` de 2 tokens por palavra),
  `related` (OR + boost de `based_on`/`parent` + `expand`), `fallback`.
- **O que a FTS5 faz e o que não faz** (P0 §2): `bm25` com pesos por coluna existe, mas a ordem da
  spec é de **campos** (confiável > aposentado, visto > não visto) e isso é pós-ordenamento nosso.
  `fts5vocab` tem `term`/`doc`/`cnt` e a busca de prefixo é `vocab.term LIKE ?` (o `fts.trigram`
  do §5.8 é um vocabulário separado, não uma tabela de busca).

## Método que a madrugada ensinou

- **Fixture de texto leva a entrada junto.** Um caso de `sanitize` bateu diferente por causa de um
  `\u2028` que virou byte bruto no arquivo do oracle — parecia divergência do port e era artefato de
  encoding. Agora o oracle despeja par `[entrada, saída]`; o teste não redigita string, ele recebe.
- **Id que não existe não é comportamento definido.** `render` com id de linha de reafirmação
  (op 2) quebra o `sanitize(None)` do ref104. O port lança erro próprio em vez de imprimir `#N
  undefined`; não se testa contra crash.
- **`marks` depende de `score`**, então `View` tem um `Index` dentro (import só desce:
  config ← language ← frames ← terms ← ledger ← learn ← index ← view).

## Handoff — o que falta e onde está no ref104 (linha aproximada)
> `similar`/`pattern`/`review` foram. O fixture `similar-golden` traz `inserts` (a sequência de
> gravações, com escopo/texto/alvo/dia) — o replay em TS não reimplementa a ordem, ele obedece.
> Lição: quando o fixture tem ordem, dumping da ordem > reconstrução no teste.


Nada disto precisa de decisão humana; é só trabalho. Para retomar: `cd /root/framepi`,
`npm test` (47/47), `npx tsc --noEmit`, `python3 tools/oracle.py` (regera os 5 fixtures).

| passo | função no ref104 | linha | o que já existe pra ela |
|---|---|---|---|
| 6c | `similar`, `pattern` | 790, 715 | `relatives`, `overlap`, `value_tokens`, `known`, `content_of` |
| 6c | `same_path` (path de *content*, §4.7) | ~800-830 | `leaves`, `diff`, `value_at` |
| 5c | `evoke` / `_evoke` (o bloco que vem sem pedido) | ~1010 | `match_triggers`, `near_triggers`, `loose`, `relatives`, `below`, `render`, `marks` |
| 5c | `recall`, `_by_example`, `_by_period`, `_as_of` | ~950 | `state_at`, `example_roles`, `value_fits`, `by_kind`, `count_set` |
| 5c | `plan` / `ask` / `program`(template-free) | ~830-880 | `roles`, `literal`, `when_words` |
| 9 | `remember` inteiro (gate + replies + resolve + forget + cascade) | ~900-950 | quase tudo do gate/ledger/index já está pronto |
| 10 | `src/pi/` — ferramentas, 5 hooks, checkpoint | §7 do protocolo | P0 medido (`docs/PI-API-CHECK.md`), Q10/Q18 confirmados aqui |

Armadilhas que já conheço (não repetir):
1. `re.fullmatch` ≠ `.test()` — sempre ancorar (`^...$`). Já mordeu duas vezes.
2. `str.strip()` do Python come `\x1c-\x1f` e `\x85`; `trim()` do JS não. A classe de whitespace
   tem de ter ESPAÇO explícito (mordeu em `frames.ts` e de novo em `terms.ts`).
3. Literal de regex JS não aceita `/` cru em alternativa; `re.sub` global precisa de `g`, e `/g`
   no `.test()` deixa `lastIndex` — usar duas regexes.
4. `trigger=[a, b]` não gera alternativa de duas palavras (`near_triggers` fica morto); só
   `trigger=[["a b"], c]`.
5. Trigger **plural**: o `current.trigger` guarda N condições; `decode_conditions` é plural.
6. Fixture de texto leva a entrada junto (o caso `\u2028`).
7. `str.split(...)` do Python descarta vazios; `split(/\s+/)` do JS não.
8. O `.jsonl` de sessão do pi é por processo (P0 §5): estado da extensão vive no SQLite nosso.

## Nota de regex (6a, 6b)

- Python `\w` é Unicode; JS `\w` é ASCII. Nas regexes de rede escrevi `[\p{L}\p{N}_]` explícito.
- `re.sub` global ≠ `String.replace(String)`: precisei de duas regexes do `LOOPBACK` (uma sem `g`
  pra `test`, outra com `g` pra `sub`) — com `/g` o `.test()` fica com `lastIndex` e mente.
- `part.split()` do Python descarta vazios nas pontas; `split(/\s+/)` do JS não. O fixture tem
  `'  '` e um `  curl x` de teste por causa disso.

## Nota de regex (6a)

- Literal de regex em JS não aceita `/` cru dentro de alternativa: `(/|~|...)` precisou de `(\/|~|...)`.
  O padrão Python `r'...(/|~|...)'` copiava direto e quebrava o parse do TS — erro de sintaxe, não de
  semântica, então pega na hora; mas é o tipo de diferença que vale lembrar ao portar o resto (`bash_external`).
- `risk_of` é **primeiro match**, na ordem da tabela: `base64 -d f | sh` vem como `pipe-to-shell`, não
  `base64-to-shell`. A ordem é o contrato; a tabela está na mesma ordem do ref104.
- O fixture do gate usa **objetos**, não mapas com chave composta: a chave formatada em Python
  (`%r|%s`) viraria convenção a reimplementar no TS, que é onde o teste mentiria.

## Decisões que já tomamos

- **Os dados do usuário não vão para o git.** O `.gitignore` cobre `locomo/`, `medicoes/`,
  `instrucoes/`; o `files` do `package.json` decide o que o npm entrega.
- **`check`/`rebuild` são o produto** (princípio 9): o `check()` roda em SAVEPOINT e compara com a
  dobra do log; `rebuild()` substitui o estado derivado. Um `check()` não-vazio é incidente.
- **Tamanho do pacote ≠ tamanho do repo.** `test/` e `reference/` ficam no repo (prova), ficam fora
  do tarball (o que a pessoa baixa). Os fixtures binários ficam fora também. Medido com
  `npm pack`: **56 kB, 20 arquivos** — os 13 `.ts` do port, o `docs/protocol-1.04.txt`, README,
  LICENSE e package.json. É o tamanho do código que faz o trabalho; a prova (test/ 476 kB,
  reference/ 416 kB, tools/ o oracle) fica no repo e ninguém precisa baixar para rodar.
- **Procedência de autoria** (`AUTHORS`): a spec foi redigida por um modelo *fora* do pi, sob
  direção humana; o código do port e a documentação derivada foram escritos pela implementação
  (que roda dentro do harness). As versões das ferramentas ficam no rodapé dos documentos que
  fazem afirmação verificável.

## Nota sobre os testes

- **`npm test` não precisa de Python.** Os fixtures são binários versionados
  (`test/fixtures/language-golden.json.gz`, `frames-golden.json.gz`, `ledger-golden.json.gz`),
  gerados uma vez por `python3 tools/oracle.py`. Isso serve de trava contra "consertar" o port
  ajustando o fixture.
- **Para regerar:** `python3 tools/oracle.py` (só stdlib). Imprime quantos casos escreveu.
- **Trava de ambiente:** se a versão do Unicode do Python difere da do fixture, `oracle.py` avisa —
  mas o teste em TS usa `String.prototype.normalize` (ICU do V8), que **não é** a UCD 15.0.0:
  por isso `test/language.test.ts` compara `isAlnum` caractere por caractere e a lista de
  "caracteres que o JS considera alfanuméricos e a UCD 15 não" é um resultado, não um ruído.

## Nota sobre os hooks (Q18, a pergunta que decide o produto)

Confirmado empírico neste harness: um `tool_result` de `isError:true` pode ser substituído por um
`custom_message` (texto meu, `isError:false`), o modelo cita o marcador que injetei e a sessão grava
o resultado **substituído**. Ou seja: memória de erro é possível. Mas o `getBranch()` mostra o
`customType` — uma leitura posterior sabe o que viu. E há uma limitação nova no P0 §5: o `.jsonl` de
sessão é por processo, então o estado da extensão precisa viver no SQLite nosso, não no transcript.

## O que o harness entrega, e onde isso foi medido

Dois probes, os dois reproduzíveis sem rede:

- `tools/p0-probe.ts` — carregado com `pi -e`, responde as perguntas do P0 §7.9 na
  extensão real.
- `tools/probe-compaction.ts` — SDK em processo (`createAgentSession` +
  `DefaultResourceLoader` + `SessionManager`) com a extensão do framepi e um modelo
  Anthropic falso em SSE. É o que fecha Q6 e Q13 (ver `docs/PI-API-CHECK.md`).

Coisas que só se descobrem assim e que hoje estão no código:

- **`agent_end` não é fim de turno.** A doc é explícita: depois dele podem vir retry,
  recuperação, retry de compactação ou mensagem na fila. A fronteira é
  `agent_settled`. Quem gravasse o turno em `agent_end` gravaria um turno que depois
  muda de forma.
- **`PI_CODING_AGENT_DIR` move o `agentDir`; o framepi ignorava.** A memória continuava
  em `~/.pi/agent/framepi`, então perfis relocados dividiam um banco — os contextos que
  §3.6 separa iam para o mesmo log. Agora `scope.ts` pergunta `getAgentDir()`;
  `FRAMEPI_AGENT_DIR` continua vencendo para teste. Está em `test/scope.test.ts`.
- **Compactar dentro de um turno é possível**, e o corte pode cair exatamente sobre uma
  `custom_message` do framepi. A trilha se lê de `getBranch()`, nunca de
  `session.messages`, por isso.

O que continua em aberto, e não dá para medir aqui: o **carry** de §7.6 (checks que não
foram pedidos no fim do run vêm na próxima requisição do mesmo contexto) precisa de uma
sessão que continua rodando, e o resumo que um modelo de verdade faz de um frame que
saiu da cauda mantida é do provedor da pessoa, não deste harness.

## O custo de contexto, medido (`npm run context`)

§8 dá orçamento para o bloco (quantos frames, quantas regras, quantos caracteres de
visão), mas não escreve o outro lado da conta: o protocolo que vai em toda requisição e
as duas ferramentas que o modelo tem diante dele. `tools/context-probe.ts` mede com o
**estimador do próprio pi** (`estimateTokens`, chars ÷ 4) — o mesmo número contra o qual
a compactação decide. Nesta máquina, com os fixtures:

| | |
|---|---|
| protocolo | 407 tok, pagos em toda requisição |
| as duas ferramentas | 473 tok (nome + descrição + schema) |
| **fixo por requisição** | **880 tok** |
| bloco de um pedido | 58–132 tok quando diz algo (6 de 8 pedidos) |
| uma sessão de 13 turnos | ~12 200 tok |

É o número que explica por que o protocolo é uma seção constante do system prompt (Q4) e
não uma mensagem por turno. O que está na tabela é o que é **enviado** em toda requisição,
não o que é re-avaliado: o prefixo estável vai para o cache do provedor, e §9.2 mediu
10 729 → 62 tokens re-avaliados numa sessão de 13 turnos quando o template renderiza os
turnos passados como o atual. Então o fixo custa o que o cache custa — e é por isso que ele
tem que permanecer byte a byte o mesmo durante a corrida (Q4). O bloco, esse, é pago
inteiro cada vez que diz algo; e se o protocolo crescer, cresce 13 vezes numa sessão de 13
turnos. Medir é a única forma de o crescimento ser visível; por isso está em
`npm run context` e não numa nota.

## O fuzz que compara, não só o que vigia

Dois fuzz, um de cada tipo:

- `test/fuzz.test.ts` — chamadas aleatórias no port e as garantias duras depois de cada
  uma (TP29): o log só acresce, `check()` fica vazio, o estado em qualquer posição se
  reproduz, aposentado não volta ativo. Garantias podem passar com o produto *errado*.
- `test/difffuzz.test.ts` — o mesmo script aleatório rodado no ref104 e replayeia aqui,
  comparando **cada reply, cada bloco de busca e cada linha do banco**. Oito seeds fixos
  commitados. Varridos mais 420 seeds além destes: zero divergência.

Cada seed passa por `remember`/`retire` com `in=` de vários contextos (inclusive um
selado), edição `#n:`, run contaminado, `shown` tirados dos hashes atuais (o caminho de
eco), `saved` pré-carregado (o limite por run) e comandos externos; no fim, `recall` com
`as_of`, `as=` de outro contexto, filtro `when`, frame com buracos, `moment` (§6.5),
`evoke` em forma de ponteiro (o que o handler de erro usa), **`move` com ramo, clash
cancelando o movimento inteiro e aposentado recusado**, e as tabelas `log`/`current`/`cites`
com `check()` e hash/×N/confiança de cada frame visível.

Para varrer mais: `python3 tools/oracle.py difffuzz 1 421 /tmp/df` e
`node --experimental-strip-types tools/difffuzz-sweep.ts /tmp/df`. O que divergir aqui
vira seed commitado, não teste que emudece.

## A camada da extensão tem teste agora

`test/extension.test.ts` roda `framepi(pi)` com uma `ExtensionAPI` falsa que registra o
que foi registrado e um contexto cuja trilha do sessão é escrita à mão. É a primeira vez
que §7 é verificado sem o pi: antes, só os probes (`p0-probe`, `probe-compaction`,
`probe-carry`) olhavam essa camada, e isso não segura regressão — um evento renomeado
para cima, um campo de `ctx` que a versão instalada não tem, um `return` cedo no lugar
errão.

O que está pinado: as duas ferramentas e `/framepi` e seis hooks (nenhum `context`); o
protocolo entrando como seção constante do system prompt; uma gravação dizendo o que a
resposta mostrou; o frame voltando sozinho no pedido seguinte como `custom_message` com
`display:false`; o bloco de erro **dentro** do resultado que falhou, com o texto do erro
preservado e `details.origin = "error"`; um check não pedido no fim do run chegando no
pedido seguinte, uma vez; a tela do `/framepi`; `input` passando sem transformar; e
memória que não abre → hooks não retornam nada e as duas ferramentas respondem o texto de
indisponível (§7.8).

Contra-mutação feita: trocar o conteúdo substituído por uma mensagem só com o bloco faz
um teste grudar; fazê-lo retornar cedo e escrever outra seção faz três grudarem.

## Instalar pelo `pi install` (estado medido em 2026-11-27)

- **Já funciona por diretório**: `pi install ./framepi` num `PI_CODING_AGENT_DIR` à parte
  carrega a extensão, e um pedido simples gravou um frame em
  `<agentDir>/framepi/framepi.sqlite`. O mesmo foi testado com o **tarball desempacotado**
  (`npm pack` → `tar xzf` → `pi install` no diretório): 21 arquivos, 58,7 kB, nenhuma
  dependência de runtime — o host entrega o que o código importa.
- `engines.node` estava `>=22.5`, o que era **mentira**: `node:sqlite` só existe sem flag a
  partir de 22.13 (changelog do próprio node), e o pi pede `>=22.19.0`. Corrigido para
  `>=22.19.0`.
- O repositório existe e é público: `github.com/Ch4tul/framepi`. `repository`, `homepage`
  e `bugs` estão no `package.json`. O nome `framepi` continua **livre** no registry
  (consultado de novo hoje), então `npm publish` é o passo que falta pra `pi install
  npm:framepi` funcionar.
- `pi install git:github.com/Ch4tul/framepi` **testado**: clona, carrega, e o modelo gravou
  e lembrou numa sessão seguinte. O git entrega o repositório inteiro, incluindo
  `reference/ref104.py`; `AUTHORS` declara que nada de terceiro foi copiado e o MIT cobre o
  que é nosso — foi o que abriu caminho pra tornar público.
- Decisão registrada: **não** pôr campo `exports` agora. O caminho que funciona é
  `pi.extensions` apontando pro arquivo; um mapa `exports` muda a resolução do pacote e
  teria que ser re-testado contra `pi install` antes. A cerca "só a porta da frente" fica
  como intenção, não aplicada.
