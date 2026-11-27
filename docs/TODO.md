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
| 5 | `src/core/index.ts` | **próximo** — `match_triggers`/`score` (§5.4), `plan`/`task` (§5.5), `expand` (§5.6), busca FTS5 com `build_query` (§5.8) |
| 6 | `src/core/gate.ts` | A — `C`, `RISKS`, `risk_of`, `external_of`, `said_by_user`, `frame_risk`, `refused`, `same_path` (a path de *content*, não de role — §4.7), `similar`, `pattern` |
| 7 | `src/core/learn.ts` | A — `known`/`learn_affixes`, `affix`, `is_doubling`, `words_of` com aprendizado incremental (10% do log) |
| 8 | `src/core/view.ts` | A — `format_lines`/`format_result`/`sanitize`/`cite_lines`/`seen_lines` (§5.7) |
| 9 | `src/core/memory.ts` | A — o `remember` inteiro: `check_body`, gate, `replies`, `ask`, `resolve`, `forget`, cascade de aposentação, `occasions`/`N`/`trusted`/`last_seen` |
| 10 | `src/pi/extension.ts` | A — ferramentas, os cinco hooks, `on_settled`, o checkpoint de `request-frames` (Q10/Q11) |
| 11 | `docs/hf-dataset/` | A (fase B) — gerar o corpus de 1500 frames com a lista de anti-exemplos |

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

## Decisões que já tomamos

- **Os dados do usuário não vão para o git.** O `.gitignore` cobre `locomo/`, `medicoes/`,
  `instrucoes/`; o `files` do `package.json` decide o que o npm entrega. O tarball de hoje: 5,3 kB.
- **`check`/`rebuild` são o produto** (princípio 9): o `check()` roda em SAVEPOINT e compara com a
  dobra do log; `rebuild()` substitui o estado derivado. Um `check()` não-vazio é incidente.
- **Tamanho do pacote ≠ tamanho do repo.** `test/` e `reference/` ficam no repo (prova), ficam fora
  do tarball (o que a pessoa baixa). O fixture binário de 201 KB fica fora do tarball também.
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
