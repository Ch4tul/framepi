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
para o `.ts` com offsets do `.js` raspado (não batem). Então (`runs/r-cov.sh`):

1. `npx tsc --outDir .build-cov --sourceMap --rewriteRelativeImportExtensions` — o mesmo
   código, compilado, com maps (o ouro corrido a partir daqui dá texto **idêntico**);
2. o ouro e `node --test .build-cov/test/*.test.js` com `NODE_V8_COVERAGE`;
3. `tools/coverage-report.py` devolve cada linha ao `.ts` pelo source map.

| | linhas de `src/` com código executadas |
|---|---|
| só o ouro | 2 849 / 3 685 = **77,3%** |
| só a suite de testes | 3 153 / 3 685 = **85,6%** |
| **ouro + testes** | 3 169 / 3 685 = **86,0%** — portão (≥ 85%) ✔ |

A suite publicada chega a 85,6% sozinha; o ouro acrescenta 16 linhas. Ficam de fora,
e viram caso de teste unitário antes da fase L:

| bloco | o que é | tocar com quê |
|---|---|---|
| `core/ledger.ts:356‑381` | `applyOp` — `edit`, `void`, `undo` aplicados ao diário | um teste que grava um fato, edita‑o, anula‑o, e lê o diário |
| `pi/extension.ts:344‑357` | o `/framepi contexts …` | um teste que chama o comando com `contexts` e com um nome de contexto |
| `core/lenient.ts:68‑89` | `splitRoles` — `who=Ana,where=Porto` dentro de parêntesis e aspas | um frame com vírgulas dentro de aspas |
| `core/terms.ts:316‑325` | `parseWhen` com intervalos `..` (`0000..2026`) | um `when=2025..2026` num pedido de busca |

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
