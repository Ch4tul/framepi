# A rede de segurança de ouro (fase R)

O que garante que a limpeza da fase **L** não mudou o comportamento não é o bench:
é o bench é ruidoso, caro e precisa de GPU. É o ouro: sessões gravadas a correr de
novo **sem modelo**, com o host falso do Pi, e o texto que o código produz comparado
byte a byte.

## R1 — `tools/golden.ts`

```
node --experimental-strip-types tools/golden.ts --out golden [--rounds a,b,c] [--limit N] [--root DIR]
```

Por sessão gravada, na ordem cronológica (o prefixo ISO do nome do ficheiro):

- `before_agent_start` com a mensagem do usuário gravada → grava a **secção** que a
  extensão acrescenta e o **bloco `<framepi>`** desse pedido;
- cada chamada de ferramenta do framepi é repetida **com os argumentos gravados** →
  grava a resposta (`content` + `details`);
- as ferramentas dos outros (bash, read, …) entram pelo `tool_result` → alimentam a
  trilha que o bloco mostra;
- `agent_settled` e `session_shutdown` no fim de cada entrada;
- no fim de cada ronda, corre o `/framepi` e grava o ecrã.

O modelo não roda: as chamadas dele são repetidas como foram gravadas, mesmo que a
saída de agora fosse outra. O que se compara é o que **o nosso código** diz com as
mesmas entradas.

Três coisas que tinham de ser consertadas para o resultado ser igual duas vezes:

- **o relógio** vem dos timestamps gravados (`Date`/`Date.now` apontam para um relógio
  que avança com a sessão), senão o `today="…"` do bloco muda a cada corrida;
- **memória vazia por ronda**: cada ronda abre uma `FRAMEPI_AGENT_DIR` temporária —
  as sessões de uma ronda constroem a memória uma à outra;
- **caminhos raspados**: tudo o que é `<dir>`/`<uuid>` sai do texto, porque o directório
  temporário muda.

`custom_message` do próprio framepi não entra como entrada: é saída.

## R2 — as entradas (as que o plano pede)

22 rondas: as 4 tarefas do framebench‑1 (`runs/{A-en,B-pt,C-ar,D-ja}/framepi`), os 10
mundos `framepi-110` do framebench‑2 (`runs/fb2/*/framepi-110`) e os replays do G6 e
do G6b (`runs/{C-ar,D-ja}/framepi-r111a`, `-r111a2`, `-r111b`, `-r111b2`). As rondas
da fase V (`r111c`, `r111d`, `r111e`) **não** entram: o plano lista os replays do G6 e
do G6b, e aquelas três foram o teste do texto, não o texto que vai.

## R3 — determinismo

`runs/r-golden.sh` roda as 22 rondas duas vezes (`golden/` e `golden2/`) e compara os
`sha256` dos 24 ficheiros. **06:01 UTC: iguais byte a byte** (`golden-diff.txt` vazio).

O que fica no git é o `golden/manifest.sha256` (os 24 hashes), `golden/index.tsv` e
`golden/blocks.tsv`; os `.txt` são 84 MB gerados e estão no `.gitignore`. A rede de
segurança para a fase L é: correr o tool e comparar contra o manifest.

`index.tsv` — por ronda: sessões, pedidos, blocos, recalls, remembers, fechamentos,
`after`, recusadas, `tool_results`, bytes. `blocks.tsv` — um registo por pedido:
`world session request chars facts rules results`.

## R4 — cobertura

O `c8` não está instalado e a cobertura do V8 sobre `--experimental-strip-types` aponta
para o `.ts` com offsets do `.js` raspado (não batem: 27 657 vs 27 602). Então
(`runs/r-cov.sh`):

1. `npx tsc --outDir .build-cov --sourceMap --rewriteRelativeImportExtensions` — o mesmo
   código, compilado, com maps (o ouro corrido a partir daqui dá texto **idêntico**);
2. o ouro e `node --test .build-cov/test/*.test.js` com `NODE_V8_COVERAGE` (é preciso
   copiar `test/fixtures/` e `package.json` para a árvore compilada: 132/134, os 2 que
   faltam são testes que olham para a árvore do repo a partir do `cwd`);
3. `tools/coverage-report.py` devolve cada linha ao `.ts` pelo source map.

| | linhas de `src/` com código executadas |
|---|---|
| só o ouro | 2 849 / 3 685 = **77,3%** |
| só a suite de testes | 3 153 / 3 685 = 85,6% |
| ouro + testes, antes dos testes novos | 3 169 / 3 685 = 86,0% |
| **ouro + testes, depois** | 3 186 / 3 685 = **86,5%** — portão (≥ 85%) ✔ |

O que o ouro sozinho não toca serve para outra coisa: as suas lacunas são os caminhos
de conversa (comandos do `/framepi`, recusa de ficheiros), que os testes unitários já
cobriam. O número que importa é a **união** — o que nenhuma das duas redes toca.

Contra a união ficaram, e foram tratados (`test/edges.test.ts`, 6 testes, e duas
asserções a mais em `test/extension.test.ts`; suite: 134/134):

| bloco | o que é |
|---|---|
| `ledger.ts:104‑107` | um ficheiro escrito por um framepi mais novo é recusado, e a mensagem diz em que sentido erro |
| `ledger.ts:436‑439` | uma linha do log com texto ilegível fica no log e sai do `current` |
| `memory.ts:68‑70` | `retire` acima do tecto por chamada: o resto é nomeado e ignorado |
| `memory.ts:187‑191` | um frame que não se lê não é gravado, e a resposta diz qual foi e porquê |
| `terms.ts:183‑188` / `206‑211` | `without_parent`/`with_parent` não reescrevem texto ilegível |
| `entries.ts:76‑80` | uma entrada de `compaction` é dita como compaction, com o que ficou |
| `extension.ts:360‑366` / `379‑384` | `/framepi move` e `/framepi context` sem forma dizem o uso, não fazem nada |

Ficam de fora da rede, com a razão dita:

| bloco | porquê |
|---|---|
| `scope.ts:90,98` | abrir uma memória só de leitura — a correr como root, `chmod` não trava a escrita; precisava dum utilizador falso |
| `ledger.ts:106` | o outro lado do ternário (`older … not migrated`) é inalcançável com `VERSION = 2`: 0 é vazio, 1 é migrado, 2 somos nós. Candidato a morrer ou a ficar comentado na fase L |
| `ledger.ts:123‑125`, `470‑472`, `extension.ts:515` | `ROLLBACK` e o fecho duma base que nunca abriu — só acontecem quando o SQLite rebenta a meio |
| `index.ts:40`, `recall.ts:45` | o `return` dum laço de `step()` sobre statements; artefacto de o mapa gerado linha a linha não distinguir o corpo do laço |
| `language.ts:160‑162` | `endings()` é importada por `learn.ts` e nunca chamada: **código morto**, a fase L decide |
| `memory.ts:189‑190`, `295‑296`, `terms.ts:186‑187`, `recall.ts:248‑285` | corpos de `catch (FrameError)`: os testes novos batem neles (verificado: `parseArgs("lives_in(who=Ana")` dá `FrameError`), mas o mapa por linha atribui a linha do `.ts` ao `.js` errado — o percentual é um **piso**, não um tecto |
| `entries.ts:29` | o `return ""` de `textOf` com um formato de conteúdo que o Pi ainda não escreve |

## R5 — o que o bloco custa

`python3 bench/runner/block-cost.py --golden golden`

Nas 9 736 pedidos gravados: **mediana 839 caracteres**, p95 2 165, máximo 3 251,
**0%** no tecto de 5 200. A secção de instruções que a extensão acrescenta à mensagem
do usuário é fixa: **1 628 caracteres**. O pior caso conhecido (memória cheia, tecto
do bloco) é 1 628 + 5 200 = 6 828 caracteres ≈ 1 707 tokens a 4 caracteres por token,
≈ 2 276 nas línguas que tokenizam a ~3. Não há aqui tokenizador: os caracteres são o
número que não se discute, os tokens são banda.

O mesmo ouro com a **1.1.0** (`bench/runner/block-compare.py golden golden-110` — o
tool corrido a partir dum worktree da tag `v1.1.0` com `--root` neste repo):

| | 1.1.0 | 1.1.1 |
|---|--:|--:|
| mediana de caracteres do bloco | 858 | **839 (−2%)** |
| p90 | 1 968 | 1 890 |
| máximo | 3 227 | 3 251 |
| mediana de fatos no bloco | 5 | 4 |
| mediana de regras no bloco | 0 | 0 |
| pedidos gravados | 9 734 | 9 736 |

Ou seja: **o achado do G3 (a 1.1.1 gastar +25% por turno vivido) não está no bloco
por pedido** — o bloco até é 2% mais pequeno e traz menos fatos. O que a 1.1.1 faz de
diferente por turno vivido são **fechamentos** (0 por sessão na 1.1.0; 0,1–0,5 na
1.1.1), e cada fechamento é uma mensagem a mais. As buscas e os saves por sessão são
idênticos porque são *entradas* do ouro (repetimos as chamadas gravadas), não saídas.

## O que o ouro não cobre

- o modelo não roda: nada aqui diz o que ele responderia;
- os fechamentos do ouro são os que o código decide com as mensagens gravadas — os
  pedidos que o modelo faria *depois* de um fechamento não existem;
- `runs/*/framepi-r111{c,d,e}` de fora (ver R2);
- a 1.1.0 só correu para a tabela de custo, não é a rede de segurança.
