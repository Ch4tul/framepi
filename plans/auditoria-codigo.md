# Auditoria de código: framepi @ `origin/111-rel` (4fc3725)

Legenda das provas: **[rodado]** = executei (testes, sondas em `scratch/probe/`); **[lido]** = li o código ou o doc; **[inferido]** = conclusão minha, não testada. Ambiente: Node 22.23, Python 3.13, cópia do repo em `scratch/fb`. O repo original não foi tocado.

---

## 1. Veredito em 5 linhas

1. A ideia central é boa e funciona: log append-only, tabelas derivadas que se reconstroem a partir do log, fixtures diferenciais. `tsc` limpo, 120/120 testes em 8,5 s **[rodado]**.
2. O estado de cada chamada vive em 17 campos mutáveis do `Ledger`. A extensão escreve esses campos antes de chamar o núcleo e lê de volta depois. Isso é variável global com outro nome, e é a raiz de pelo menos um dos bugs abaixo.
3. Há SQL cru em 7 módulos além do ledger, incluindo a camada Pi. `Memory` e `Recall` se chamam em ciclo por um callback enfiado em runtime.
4. Achei 5 bugs reais **[rodado]**: o save leniente corrompe frames, labels são resolvidas com e sem caixa conforme o caminho, sobram hashes velhos depois do fechamento, o modelo recebe o texto `".:"`, e o `npm run fixtures` documentado quebra 10 testes.
5. Dá para cortar uns 20% do `src/` e uns 39% do texto versionado sem mudar comportamento. O grosso do excesso é diário de experimento commitado como se fosse código.

---

## 2. O grafo

Arquivos: [`grafo.mmd`](grafo.mmd) e [`grafo.svg`](grafo.svg). O que ele mostra:

- **9 entradas** (6 hooks, 2 tools, 1 comando com 5 subcomandos) caem em três funções do núcleo: `Memory.remember`, `Recall.recall` e `Recall.evoke`. O formato é razoável.
- **Ciclo em runtime** (setas vermelhas): `Memory.remember` → `momentText` → `Recall.moment` → `evoke`, e `recall.ts` importa `HEAL`/`learningLines` de `memory.ts`. Os imports estáticos não têm ciclo porque `extension.ts:108` faz monkey-patch de `mem.momentText` depois de construir os dois. `test/support.ts:54` repete o patch.
- **Morto em produção** (vermelho tracejado): `Ledger.applyOp`, `Ledger.externalNow`, `Index.triggerOf`, `inCtx`/parâmetro `ctx`.
- **Wrappers que não acrescentam nada** (amarelo): `contextsLineCache`, `scopesOf`, `whenTest`/`sentenceTest`.
- **Módulos que sabem demais** (pontilhado): a extensão faz 9 queries em `contexts`/`current`; `applyRun` escreve 13 campos do ledger; `recall`, `view` e `trail` escrevem `printed`/`came`/`project` no ledger.

### Traços

**(a) Pedido → bloco injetado.** `input` (extension.ts:507) só guarda `origin`. `before_agent_start` (512): `open()` → reseta `run` → `applyRun` (157): `getBranch` → `trailOf` (`SessionEntry[]`→`TrailEntry[]`) → `derive` → `[Set, Set, bool]` → copiado como arrays para o ledger. Em seguida `contextsLine` (SQL) e `sections.framepi = PROTOCOL`. Na linha 533 roda `trailOf` **de novo**, porque o cache guardou os sets e não o trail. `requestFocus` tokeniza, **junta tudo numa string**, e `evoke` tokeniza outra vez. `doEvoke` (recall.ts:365, 113 linhas): `matchTriggers` decodifica todos os triggers a cada pedido → `below` → ranking em tuplas `Cell[]` lidas por posição → `render` grava `ledger.printed` → `[bloco, hashes, inUse]`.
*Estado escondido:* `l.auto` muda o que `scopes()` responde dentro de `evoke` (recall.ts:357). *Onde o leitor se perde:* ninguém imagina que `scopes()` depende de um flag ligado em outro arquivo.

**(b) `framepi_recall`.** `applyRun` copia `run.recalls` e `run.closed` para o ledger, e põe em `l.found` **o mesmo Map** de `run.found` (alias). `Recall.recall` (88): se `recalls >= 10`, `close()`; senão `recalls++` e `search`. `search` (126) zera `printed`/`came`. Com `as=`, troca `l.project`/`l.viewer` e chama a si mesma. Com palavras, roda 3 filas `byKind` intercaladas → `render` → detecção de heal/alias (mais `matchTriggers`) → `moment` → `evoke`. `recall` conta `l.printed` em `l.found`; a extensão copia `recalls`/`closed` de volta. A 11ª chamada fecha; da 12ª em diante devolve `NO_MORE`.
*Estado:* o mesmo orçamento usa dois mecanismos em três linhas (cópia de ida e volta para o contador, alias para o Map). *Onde se perde:* quem é dono do contador.

**(c) `framepi_remember`.** extension.ts:231: escopo (`in` → `byLabel` SQL) → para cada frame, `parseItem` (parse 1); se der `FrameError`, `relaxedParse` → `relax` (4 scanners) → `parseItem` (parse 2). `Memory.remember` (memory.ts:50): `BEGIN IMMEDIATE` → `retireOne` → `rememberOne` (135 linhas). Dentro dele: `parseItem` (parse 3) → `withParent`+`frameOf` em edição (parse 4) → `validate` → `hashOf` → duplicata → `gate.externalOf`, que retokeniza a mensagem do usuário a cada frame → `append`, `similar`/`pattern`/`score`, `indexFrame` → `l.saved++`, `l.learned`. Depois `momentText` → **Recall** → `COMMIT`. Na volta, a extensão anexa `(read as saved except: …)`, copia `saved`/`learned`, roda `dropInUse` (mais SQL), `pullChecks` → `missedByRequest` (2× `matchTriggers`) → `checkText` → `evoke` outra vez.
*Forma:* string → string reparada → `Item{frame: tupla}` → canon → sha256 → log+current+fts+cites → `string[]` → string. *Estado:* `l.p0`, `mem.wrote`, `l.healed` (o mesmo Set de `run.healed`).

**(d) Momento de aprendizado** **[rodado, probe3]**. Uma ferramenta falha e outra funciona, logo `failedThenOk`. O próximo `framepi_remember` responde com `check: this work failed before it worked…`. O modelo salva `rule(trigger=[migrations, locked], …)`: `encodeConditions` guarda o trigger como texto `a,b|c d` em `current.trigger` e marca `l.learned`. No pedido seguinte, "migrations locked on staging" passa por `matchTriggers` (afixos de `Affixes.get`, ≥2 condições, `trustedPath`, ao menos um acerto vindo do próprio pedido) e a regra volta no bloco. Em `agent_settled`, `CHECK.use([2])` vai para `held`, e o pedido seguinte ("hello") começa com `[framepi] From the last task: check: #2 came up…`.
*Estado:* `held`, `sinceSave`, `fullAsked` e `cycle` vivem só no closure; reiniciar o Pi apaga os checks pendentes. *Onde se perde:* sete nomes para "ids/hashes que o modelo viu ou usou": `came`, `inUse`, `rulesInUse`, `printed`, `shown`, `seen`, `inContext`.

---

## 3. Os piores problemas, em ordem

**1. O `Ledger` é um saco de estado global.** `ledger.ts:60-92` declara 17 campos por chamada (`printed`, `came`, `shown`, `saved`, `healed`, `recalls`, `found`, `closed`, `learned`, `commands`, `today`, `now`, `project`, `session`, `viewer`, `auto`, `p0`). Contei 39 escritas de fora do arquivo: 14 na extensão, 15 no recall, 9 no memory, 1 no view **[lido, grep]**. `test/support.ts:30-43` reimplementa `applyRun` à mão, e os testes atribuem `l.project =` 33 vezes. É por isso que um campo esquecido vira bug (item 2). *Correção:* um objeto `Call` imutável (`project, session, now, user, direct, tainted, shown, commands`) passado como argumento; as funções **retornam** `{text, printed, came}`; o orçamento vira um objeto `Budget` que a extensão possui.

**2. Bug: hashes velhos depois do fechamento.** `recall.ts:110` devolve `NO_MORE` sem limpar `l.printed`, e `extension.ts:303` publica esses ids em `details.hashes`. Na sonda, a 12ª chamada responde só texto e mesmo assim carrega 1 hash **[rodado, probe2]**. Como consequência, `derive` marca como "em contexto" frames que não estão naquela posição; depois de uma compactação, `evoke` pode escondê-los como `already above` **[inferido]**. *Correção:* `recall()` retorna `printed` explicitamente, vazio no `NO_MORE`.

**3. Bug: o save leniente corrompe frames.** `lenient.ts:115-123`: `argOf` usa o índice `k` em code points, mas corta com `t.slice(0, k)`, que conta em UTF-16. `note(𠀀name=a(b))` vira `note(𠀀nam="=a(b)")`, e a resposta ainda diz `𠀀nam was quoted` **[rodado, probe1]**. O papel é renomeado e o valor estragado, justamente no módulo cuja promessa é "só o que tem uma leitura". O CHANGELOG (linha 33) afirma "none of them changes meaning". O código ainda chama `[...t]` dentro do loop (quadrático). *Correção:* `const cps = [...t]` uma vez e cortar `cps`; teste com CJK Ext-B e emoji.

**4. Bug: label sem caixa na tool, com caixa no comando.** `byLabel` usa `COLLATE NOCASE` (`extension.ts:193`); `contextName` não usa (`extension.ts:344`). Depois de `/framepi context Maria`, `/framepi context this sees=g,maria` responde `no context named maria` **[rodado]**. O comentário do A7 (186-191) promete o contrário. *Correção:* um único `Ledger.contextNamed(word)` com NOCASE, usado pela tool e pelo comando.

**5. Bug: texto quebrado enviado ao modelo, com teste tautológico.** `STOP` termina em ponto e `NO_MORE` acrescenta `:`, então o modelo lê `"no more searches in this request.: answer from…"` (`recall.ts:49,59`) **[rodado]**. `test/recall.test.ts:144` compara a constante com ela mesma, por isso nunca vai pegar isso. *Correção:* todo texto que o modelo lê aparece **literal** no teste.

**6. Duas fontes de verdade, e o comando documentado destrói as fixtures.** README.md:167 e AGENTS.md:9-10/16/52 mandam rodar `npm run fixtures` e chamam o Python de "a verdade"; `docs/REFERENCE-FROZEN.md` diz que o Python está congelado e que algumas fixtures vêm do TS. Rodei `python3 -I tools/oracle.py` na cópia: 16 fixtures reescritas, **10/120 testes falhando** (8 difffuzz e `remember` porque o A7 foi revertido, mais "Unicode drift" porque o teste fixa a Unicode 15.0.0 do CPython antigo) **[rodado]**. *Correção:* tirar o script do `package.json`, uma regra só no AGENTS, e as fixtures passam a ser dados congelados.

**7. Ciclo `Memory` ↔ `Recall` por callback injetado.** `memory.ts:41` declara `momentText = () => ""`, um default que só existe para ser sobrescrito por `extension.ts:108`. `trail.ts:130` também chama esse callback. Quem lê `memory.ts` não descobre que um save dispara um `evoke` completo. *Correção:* evocar no momento de aprendizado é leitura. `remember` devolve as `learningLines` e o chamador (a tool) chama `rec.moment` explicitamente.

**8. SQL espalhado pelo código, ignorando os helpers que existem.** São 45 statements fora de `ledger.ts` (memory 11, index 10, extension 9, recall 9, view 3, learn 2, trail 1) **[rodado, grep]**. `SELECT kind FROM current WHERE id=?` aparece 6 vezes; `SELECT scope FROM current WHERE id=?` aparece 5 vezes, embora `currentScope()` exista; a lista de placeholders de escopo é montada à mão 8 vezes, embora `inList()` exista (e seja privado). *Correção:* uns 10 métodos com nome no ledger (`kindOf`, `scopeNow`, `contextNamed`, `contexts()`…) e nenhum SQL acima dele.

**9. `extension.ts` são três arquivos num só (614 linhas).**
- O handler de `/framepi` tem 168 linhas (310-481); só o ramo `context` tem 78, metade comentário contando bugs passados.
- O truque de sombra: `contextsLine` é importado (15) e redeclarado como variável (122), e `contextsLineCache` (614) existe só para alcançar o import sombreado.
- O bloco de opções de `learningChecks` aparece duplicado (204-215 = 595-606).
- `DEFAULTS.localTools` (68) copia `LOCAL_TOOLS` de `gate.ts:151`.
- A versão está fixa como `"framepi 1.1.0"` (469).

*Correção:* `commands.ts` com uma função por subcomando; a política de contextos vai para o ledger; a versão é lida do `package.json`.

**10. Código só de teste e parâmetros mortos dentro do `src/`.**
- `Ledger.applyOp` (343-368) tem 12 chamadas, todas em testes, e é a **terceira** cópia da regra "editar só o trigger mantém o `since`" (as outras: `ledger.ts:429-433`, `memory.ts:226-231`).
- `externalNow` (264) e `Index.triggerOf` (201) só servem a testes.
- O parâmetro `known` aparece em 3 assinaturas (`index.ts:73,145,185`) com overload e farejamento de tipo em runtime (`isKnown`, linha 33), e nenhum chamador passa esse argumento.
- `ctx` (`trail.ts:41,45,63`) é sempre `null`.
- `details.held` e `v: 10` (`extension.ts:550`) são escritos e nunca lidos.
- `RunState.savedNow` deveria ser uma variável local.

*Correção:* apagar; os testes passam por `Memory.remember`.

**11. Tratamento de erro de fachada.**
- `memory.ts:116-120` responde `save failed: nothing was saved (Error)`: descarta `e.message`. Um `SQLITE_BUSY` depois do `busy_timeout` de 3 s ou um disco cheio vira "(Error)" para o modelo e nada para o humano: não existe nenhum log no `src/` (o `.gitignore` ignora um `framepi.log` que ninguém escreve) **[lido]**.
- `extension.ts:499-503` envolve em try/catch o fechamento de algo que, se `core` não for nulo, está aberto.
- `scope.ts:202-230` monta uma fila global de closures só para dar `chmod` depois do open.

*Correção:* incluir a mensagem, logar num arquivo, e `chmod` inline depois de abrir.

**12. Tuplas no lugar de tipos.**
- `Known` é uma tupla de 5 posições (`learn.ts:9`), usada como `known[4]`.
- `Hit`, `Similar`, `Pattern` e `Review` são tuplas (`index.ts:12-19`).
- Em `doEvoke`, as linhas são `Cell[]` lidas como `x[0]`…`x[5]` (`recall.ts:440-459`).
- Sobras do port de Python: caixas `used=[0]`/`full=[false]` para imitar `nonlocal` (`view.ts:74-75`, `recall.ts:334`).
- No `src/` há 122 casts `as number|string` e 8 `as never`.

*Correção:* tipos de objeto com nome; a maior parte dos casts some junto.

**13. Comentários que narram e mentem.**
- `lenient.ts` está comentado quase inteiro em pt-PT, e `extension.ts:239-243` também tem um trecho em pt-PT.
- `recall.ts:48-62` e `76-87` são ensaios com percentuais de uma calibração que não está no repo, com vírgula decimal em inglês ("1,5").
- Comentários **errados**:
  - `lenient.ts:145` diz que o valor vai até o fim, e a linha 147 recusa.
  - `learn.ts:160` chama de "Jaccard" uma divisão pelo máximo.
  - `extension.ts:164` promete o "calendário do contexto", mas o código usa sempre a data UTC real.
  - `memory.ts:172` escreve "8 levels" na mensagem, ao lado de `C.treeLevels`.
  - `test/recall.test.ts:127-128` é meia frase órfã sobre o A9 removido.

*Correção:* comentário diz o porquê, no presente, em inglês; a história fica no `git log`.

**14. O repo virou caderno de laboratório.**
- A raiz tem 12 arquivos e 732 linhas de resultados em português (`atoms.py`, `g*-resultado.md`, `g4.tsv`…).
- Em `bench/runner`, 12 dos 19 scripts têm nome de experimento (cerca de 1.280 linhas), e um já quebrou: `g6-numbers.py:44` procura `NO_MORE` com uma regex para string entre aspas duplas, mas a constante virou template literal, então o script sempre conclui "o TS não exporta NO_MORE" **[rodado]**.
- `tools/` tem 6 sondas de uso único (cerca de 685 linhas).

*Correção:* um branch `lab/` ou fora do repo; o que sobra em `bench/` é o framebench e o runner.

**15. CI.**
- `publish.yml` dá `id-token: write` ao mesmo job que roda a suíte inteira e `sudo bash bench/runner/smoke.sh` **[lido]**. O risco de cadeia de suprimentos é real, mas não exploramos **[inferido]**.
- `ci.yml` copia 4 passos do publish, com os mesmos comentários.
- O piso `>=22.19` nunca é testado no CI (só Node 24). Rodei em 22.23 e passa **[rodado]**.

*Correção:* um job de teste sem OIDC → `publish` com `needs:`; workflow reutilizável; matrix 22/24.

---

## 4. Lixo gerado sem intenção: inventário contado

| Categoria | Contagem | Exemplos |
|---|---|---|
| Lógica duplicada com outro nome | **8 casos** | `pyStrip`/regex de espaço (frames.ts:28-34, terms.ts:14-19); `cmp` (index.ts:22-41, recall.ts:29-46); `DAY` (ledger.ts:13, view.ts:10); `LOCAL_TOOLS` 2×; regra do `since` 3×; scanner de profundidade/aspas **5×** (lenient.ts ×4, terms.ts:270); resolvedor de label 2×; opções de checks 2× |
| Idiomas repetidos sem helper | 2 | "raiz de" `path(x).at(-1)` **13×**; `tokens(endsOf(gate.user))` 4× |
| Helpers que só existem para teste | 4 + 1 param | `applyOp`, `externalNow`, `triggerOf`, `inCtx` (`ctx`) |
| Parâmetros nunca passados em produção | **6** | `known` ×3, `ctx` ×3; mais defaults nunca usados (`loose(limit=50)`) |
| Exports só usados no próprio arquivo | **17** | `NET_CMD`, `TEXT_CMD`, `HTTP_CMD`, `PREFIX`, 3 `*_SCHEMA`, `splitStatements`, `END_CHARS`, `SENTENCE_WORDS`, `parseIso`, `Item`, `Similar`, `Pattern`, `Review`, `FramepiDetails`, `readConfigFile` |
| Wrappers de uma chamada sem valor | 6 | `contextsLineCache`, `scopesOf`, `whenTest`, `sentenceTest`, `CHECK.lesson/long/full` (funções sem argumento que devolvem constantes, trail.ts:34-37) |
| Números mágicos fora de `config.ts` | **≥25** | `?? 99` ×3, `slice(0,60)` ×3, `slice(0,3)` ×3, `slice(-3)` ×2, `LIMIT 200`, `.slice(0,12)` (index.ts:119), `"9999"` ×5, `-99`, `v: 10`, `busy_timeout=3000`; e os **38** valores de `C`/`CPI` sem uma linha de porquê |
| Línguas misturadas | 2 arquivos em `src`, 1 em `test`, 15 de 19 em `bench/runner`, 3 em `tools` | `lenient.ts` (38 linhas de comentário pt-PT); `docs/BACKLOG.md` + `GOAL-1.1.1.md` (1.004 linhas em pt) ao lado de docs em inglês |
| Códigos de item / história | **29** no `src`, **37** no `test` | A18 ×8, A15 ×4, B3 ×3, A7 ×3, G6, TP24… só se decodificam lendo o backlog em português |
| Nomes inconsistentes | — | `scopeOf` (log) × `currentScope` (current); `textOf` com 3 sentidos; 7 nomes para "visto/usado"; maiúsculas soltas `P, F, K, G, R, E, B, J`; `k` é ora `Core`, ora índice |
| Funções longas demais para o que fazem | 5 | handler `/framepi` 168, `rememberOne` 135, `doEvoke` 113, `search` 83, `lenient.ts` com 209 linhas para 4 reparos |
| Abstração com uma implementação | 3 | slot `momentText`; `class Unavailable` (nunca capturada pelo tipo); `Core` + `wire()` reconstruído à mão em 7 testes |

---

## 5. Prosa e docs

**O que está certo:** zero palavras de marketing (`robust/seamless/powerful/elegant` = 0) **[rodado]**. Os números do README (407 + 473 = 880 tokens) se reproduzem com `npm run context` **[rodado]**. A seção de limites é honesta.

**Contradições doc × código** (todas **[lido]**, salvo indicação):
- AGENTS.md:8 ("a referência é a verdade") × REFERENCE-FROZEN.md ("nenhum comportamento novo entra na referência").
- AGENTS.md:93 ("formas de palavra só ligam triggers, não fatos") × `index.ts:73` `expandFacts`, que é exatamente isso para fatos.
- AGENTS.md:141 ("o estado do run vive no nosso SQLite") × `RunState` no closure, como a própria spec 1.04 §7 descreve.
- README.md:132 ("implementa a spec 1.04"), mas o código traz A15/A18/B3 da 1.1.1; `/framepi` diz 1.1.0 e os comentários dizem 1.1.1. São três versões para uma árvore.
- CHANGELOG.md:46 anuncia o A9 como novidade, e a linha 15 diz que o A9 saiu. "`npm test` 118" (são 120); "21 files" (AGENTS:176, 204; o `npm pack` dá 22 **[rodado]**).
- Em relação à spec 1.1.1 (fora do repo), o orçamento reabre por "ato de trabalho" e o texto diz "for now"; o código faz por pedido e diz "in this request". Também não há `FRAMEPI_CONTEXT`. Pela regra de a spec andar na frente isso é pendência, não mentira, mas ninguém no repo registra a pendência.

**Números sem fonte verificável:** o CHANGELOG abre prometendo "the command that measures them is named, so they can be checked". Só que "120 questions… 86 of 120", "5 095 times in six hours", "154 of the 256" e os 71%/68%/78% dependem de `runs/` e de pacotes de calibração que estão no `.gitignore`. Pelo repo, não dá para conferir.

**Jargão interno:** A18b, G6b, "the closing", "the door", "minds", "occasion", "pack", "placar" (CHANGELOG.md:18, palavra portuguesa no inglês). Quem chega não consegue ler um comentário com `A15` sem abrir um backlog de 719 linhas em português.

**O cheiro de texto gerado** não está no adjetivo, está no aforismo:
- "the types answer" (ci.yml:4);
- "lives a world in Pi";
- "what returns through several doors is the candidate for the answer";
- "Tainted is not 'not the user's words'";
- comentários que discutem em vez de explicar, com até 8 linhas por passo de YAML;
- o README mistura bem o simples com isso, mas AGENTS e CHANGELOG são densos demais para um humano novo.

---

## 6. O que está bom de verdade

- **Log append-only com triggers SQL + `check()`/`rebuild()`** como invariante provável: a fold do log tem que bater com as derivadas. É desenho de gente que pensou.
- **Teste diferencial contra fixtures congeladas** pegou bugs reais (o CHANGELOG cita casos). A ideia é certa; a encanação em volta (item 6) é que apodreceu.
- **Fail-open para o host**, protocolo como seção constante (cache preservado) e custo de contexto **medido por comando reprodutível** **[rodado]**.
- **`trailOf` junta resultado e chamada pelo id**, não pela ordem: correto para ferramentas paralelas.
- Abrir o banco **recusa SQLite alheio e versão mais nova**, em vez de escrever por cima.
- Zero dependências de runtime, `tsc --strict` limpo, suíte em 8,5 s, `bench:selftest` determinístico em 18 s **[rodado]**.
- Desempenho não é problema na escala real: `evoke` leva 14 ms com 8.000 fatos + 800 regras **[rodado, perf.ts]**. Faz um `prepare()` por regra (818 por `evoke`), mas isso é cheiro, não gargalo.

---

## 7. Plano de limpeza priorizado

| # | O quê | Linhas |
|---|---|---|
| P0 | Corrigir os 5 bugs (itens 2–6) e trocar asserções tautológicas por strings literais | +40 / −20 |
| P1 | Uma verdade só: tirar `npm run fixtures`; mover `reference/`, `tools/oracle.py` e `difffuzz-sweep.ts` para uma tag `reference-1.04`; as fixtures ficam como dados; consertar AGENTS e README | **−4.300** |
| P2 | Estado explícito: objeto `Call`, retorno em vez de campos do ledger, quebrar o ciclo Memory/Recall, ~10 métodos de consulta no ledger, `extension.ts` → `extension.ts` + `commands.ts` | −500 a −700 (src) |
| P3 | Morto e duplicado: `applyOp`/`externalNow`/`triggerOf`, `known`/`ctx`, as 8 duplicações, um scanner só no `lenient.ts` | −250 (src) |
| P4 | Comentários: inglês, presente, porquê; fora os códigos de item e os ensaios de calibração | −150 (src), −100 (test) |
| P5 | Higiene: raiz (−732), scripts de experimento do runner (−1.280), sondas de `tools/` (−685), BACKLOG/GOAL para issues (−1.004), CI deduplicado (−40) | **−3.740** |

**Total estimado:** `src/` vai de 4.266 para ~3.350 linhas (**−21%**). O texto versionado (sem lockfile e fixtures) vai de 23.743 para ~14.500 (**−39%**). Comportamento inalterado; a prova é a suíte atual passando, com as fixtures congeladas como estão.

**O que um humano cuidadoso escreveria para o mesmo comportamento** **[inferido]**: cerca de 3.000–3.300 linhas em `src/`.

`core/`:
- `grammar.ts`: parse + leniente + canon, ~450;
- `words.ts`: language + learn, ~350;
- `store.ts`: log, derivadas, contextos, consultas com nome, **sem estado de chamada**, ~400;
- `rank.ts`: triggers, similar, score, ~300;
- `read.ts`: recall + evoke + render, ~450;
- `write.ts`: remember, ~300;
- `checks.ts`, ~150;
- `config.ts`, com uma linha de porquê por número.

`pi/`:
- `extension.ts`, ≤250 linhas;
- `commands.ts`, ≤200;
- `scope.ts`, ~50.

Cada função do núcleo recebe `Call` e devolve um valor; nada escreve em `this.ledger.algumaCoisa` para outro módulo ler depois. Os testes usam a API pública e a extensão falsa que já existe, e as fixtures do Python ficam como dados congelados, sem gerador na árvore.

O núcleo não precisa ser reescrito: precisa de dono. Os itens 1, 6 e 7 resolvidos levam metade do resto de carona.
