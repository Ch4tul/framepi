# Pack da fase G (parte 1) — 23/23 rondas, 25/12

> **`entrega.md`** — o que aconteceu depois destas rondas: a 1.1.1 foi publicada (`fbd6dfe`,
> `v1.1.1`, `framepi@1.1.1`), e `git diff b260094..fbd6dfe -- src` são 0 linhas: o código
> publicado é exactamente o que aqui foi medido.

## O que foi medido, e contra quê

- **Frente:** a árvore `111-rel` (`b260094`) — a candidata a `v1.1.1`.
- **Trás:** a árvore `bench/110b` (`da61fb3`) = `8286ee3` (1.1.0 + runner + B3 de 03/12 + A9)
  mais o enxerto do runner (`FB_PROJECT`). **Não é o tag `v1.1.0`**: dizer "a 1.1.0" seria
  descrever uma árvore que nenhuma ronda correu.
- **Modelo:** Avalon Qwen3.8-Flash-Next IQ3KS, temperatura 0, raciocínio desligado, um
  servidor de cada vez. Cada ronda: 24 dias vividos + 282 perguntas.
- **Régua:** a do `plans/plano-1.1.1-final.md`, escrita **antes** da primeira ronda correr
  (commit `b5c7c3d`). Não foi tocada depois de ver os números.

## Os três critérios, e o resultado

| | número | decisão |
|---|---|---|
| cortadas caem em ≥ 8 de 10 mundos | caíram em **10** | PASS |
| ponta de baixo do veredito ≥ ponta de baixo do A/A | **+3,6** ≥ −3,1 | PASS |
| `111c` acima do `search` (A-en+C-ar+D-ja juntos) | **+6,9** (95% +3,1 … +10,6) | PASS |

- **Veredito** (110b × 111c, 2320 grupos): 73,8% → 79,5% · **+5,7** (95% +3,6 … +7,7)
- **A/A** (o mesmo código de trás, duas rondas): 75,0% → 73,8% · −1,2 (95% −3,1 … +0,9) — é
  esta a largura do ruído; qualquer número dentro dela é o sistema contra si próprio.
- **Contra a média das duas rondas da 1.1.0:** 74% → 79% · +5,1 (+3,4 … +6,7); **core sem
  M3:** +5,8 (+4,0 … +7,5).
- **O critério 3 não era calculado** quando o veredito foi escrito: o `g-verdict.py` avaliava
  dois dos três. Corrigido em `7b74d05`; passou nos três.

## O que está aqui

| ficheiro | o que é |
|---|---|
| `compares/g-verdict.md` | o veredito por mundo, o A/A, os três critérios, a proveniência de cada ronda |
| `compares/g-progress.tsv` | uma linha por ronda: cortadas, saves, commit, servidor, horas |
| `compares/g-vs-mean110.md`, `g-core-noM3.md`, `g-verdict-noM3.md` | 111c contra a média das duas 1.1.0; o placar core sem o M3 |
| `numeros.tsv` | 30 rondas × 22 colunas: placar, placar sem cortadas, cortadas, **fechamentos e fechamentos certos**, segundos por pergunta (mediana/média/máxima), horas, FALSO_DESCONHECIDO |
| `arvores.tsv` | a árvore de aprendizado de cada ronda: notas, regras, pares duplicados, ramos fora do pai, novas, edições |
| `perdas-<mundo>.md` | o que a 1.1.0 acertava e a 1.1.1 erra, pergunta a pergunta, com o tipo de erro |
| `perdas-<mundo>-sessoes/` | as sessões dessas perguntas — o que o modelo realmente viu |
| `classificacao.md` | parte 2: o placar core por sistema (só faz sentido onde o `search` foi corrido: A-en, C-ar, D-ja) |
| `fase-v/` | o resultado da fase V (o texto novo do fechamento, medido nas perguntas que chegam ao fechamento) |
| `meta/` | o `meta.json` de cada ronda: árvore, commit do bench, tempo do servidor, quem lançou |

## O que a média esconde

- O ganho vem de **C-ar (+10,1)**, **D-ja (+9,7)** e **H-ja (+17,2)**. A-en (+0,9), E-en
  (+1,2) e G-ar (+2,8) estão dentro do ruído deles. **I-en fica em −0,8** (95% −6,1 … +5,0),
  embora as cortadas lá tenham caído (14 → 1).
- **M3 (perspective)** é a única dimensão que desce com peso: −6 (95% −14 … +1). T1 (episodes)
  e I3 (retraction) descem −3, dentro do ruído.
- Contra o `search`, **D-ja é só +0,5** (95% −6,7 … +8,0): o que passa é o conjunto dos três
  mundos, não cada mundo.
- Os **fechamentos** são novos: 0 nas rondas de trás, 13 a 94 perguntas por mundo na 1.1.1
  (`numeros.tsv`, colunas `closed`/`closed_ok`). É onde a queda das cortadas acontece.

## Tokens por pergunta e por turno vivido

Isto era do plano e não estava no pack. A régua é a do bench (`report.costs`, a mesma do
`framebench table`), não uma conta à parte: seis colunas novas no `numeros.tsv` —
`tok_q_in`/`tok_q_out`/`tok_q_cache` e `tok_turn_in`/`tok_turn_out`/`tok_turn_cache`.

| ronda | frescos por pergunta (in / out) | lidos do cache | total por pergunta | total por turno vivido |
|---|---|---|---|---|
| `framepi-110` | 2 956 / 234 | 25 608 | 29 092 | 30 464 |
| `framepi-110b` | 3 062 / 217 | 29 131 | 32 921 | 29 080 |
| `framepi-111c` | 3 274 / 218 | 18 948 | **22 824** | 31 525 |

- **o total lido por pergunta caiu 30,7%** (mediana 32 921 → 22 824), em **7 de 10** mundos;
- os tokens **frescos** por pergunta subiram 7% em mediana: a 1.1.1 não pede menos texto novo,
  pede menos voltas — o que desaparece é o acumulado das buscas repetidas, que é o cache;
- por mundo subiu em C‑ar (36 368 → 37 853), F‑pt (22 922 → 24 662) e G‑ar (34 625 → 39 003);
  desceu mais em J‑pt (34 523 → 16 546), I‑en (23 079 → 13 915) e H‑ja (57 061 → 37 641);
- as instruções fixas de que o README fala (407 + 349 = **756 tokens**) são ~3% disto: o que a
  1.1.1 mexe é no resto, e é por isso que o número se lê separado do placar;
- **isto é custo, não qualidade**: os +5,7 pontos e estes tokens são eixos separados, e nenhum
  se anula com o outro.

## O que NÃO está aqui

- A **hora de raciocínio ligado** nas perguntas que cortavam (C-ar, D-ja; 1.1.0 e 1.1.1) — é
  diagnóstico, não entra na régua; fica em `runs/fb2/<mundo>/r-think-*`.
- Os braços `bm25` / `none` / `full`: só existem no A-en (e `bm25`/`none` no B-pt), de
  15‑16/12. A classificação entre sistemas só é honesta nos três mundos com `q-search-b`.
- O **`q-search` antigo do B-pt** (16/12), que o plano lista como indicativo: tem **uma** ronda,
  e o classificador do bench pede duas — `falta uma ronda`, diz ele, e tem razão. Os números
  crus estão em `runs/fb2/B-pt/q-search/`; não entra em nenhuma tabela daqui.

## Regenerar

```bash
bash bench/results/1.1.1/scripts/g-pack.sh
```

Pontua as rondas (`framebench score`), corre os quatro tools (`g6-numbers`, `g3-tree`,
`g3-losses`, `g3-classify`) e copia o que já está escrito. Não pergunta nada ao modelo.
