# G2c — o A16 (o save mostra a vizinhança) e a duplicata que fica

**O que era.** 40 casos na sintaxe do A17 (20 de nota, 20 de regra; 20 en, 20 pt). A memória de cada
caso tem uma nota ou regra que **não aparece no bloco**: a que a mensagem nova actualiza, ou a regra que
já cobre a lição nova. Volta 1: o modelo salva (`framepi_remember` obrigada, temperature 0, proxy
18081). O framepi responde — braço **A16**: `saved f12 · same as f3 but where=Porto` (nota) ou
`saved f12 · fires with f9 (deploy, timeout)` (regra); braço **controle**: `saved`. Volta 2: a próxima
chamada do modelo, `tool_choice` auto. Conta: duplicatas ativas no fim e quantas o modelo resolve.

`runs/g2c-cases.py` · `runs/g2c-round.py` · `runs/g2c-apply.mjs` · números em `runs/g2c-numeros.txt`.

## O resultado

| braço | duplicatas criadas | vizinha avisada | duplicatas ativas no fim | resolvidas | volta 2 sem qualquer operação |
|---|--:|--:|--:|--:|--:|
| A16 | 37 / 40 | **7** | **37** | **0 / 37** | 38 / 40 |
| controle | 37 / 40 | **7** | **37** | **1 / 37** | 37 / 40 |

O critério do G2c ("o braço A16 deixa bem menos duplicatas que o controle") **não se cumpre**: 37
contra 37, e a linha não mudou o comportamento em nenhum dos 7 casos em que disparou. Na volta 2 o
modelo quase não faz nada: responde em texto (`Noted! I've updated what I know about Ana: …`) e dá o
assunto por fechado.

## Porque é que a linha quase não dispara — e isto é o resultado

A linha do A16 só pode aparecer quando `Index.similar` acha a vizinha, e o `similar` de hoje pede **a
mesma relação e uma diferença só** (duas, no caso dos gatilhos). O que o modelo escreve não tem essa
forma. Dos 40 casos:

- **4** eram a mesma relação com ≤1 diferença — o formato que a porta aceita;
- **7** ainda assim foram avisadas (outra nota do mesmo assunto apanhou o `similar`);
- o resto inventou relação e papéis novos: `works_at(who=Bruno, org=Vasko)` →
  `job(who=Bruno, company=Northbeam, changed=April)`; `has_car(who=Inês, car=C3)` →
  `car(who=Inês, sold=C3, bought=Swift, when=2026-06-11)`; `lives_in(who=Ana, where=Lisboa)` →
  `lives_in(who=Ana, where=Porto, **when=2026-03**)` — a data a mais chega para o `similar` desistir.

Ou seja: **uma duplicata em framepi não é a mesma relação com um valor trocado; é outra relação com o
mesmo assunto, muitas vezes com uma data colada.** Uma linha depois do save não alcança isso, porque o
que teria de disparar é o reconhecimento do assunto, e esse reconhecimento já falha antes da linha.

Duas coisas que o teste também mostrou e que valem para o A16/A17:

- **editar nem sempre é a saída.** Editar uma nota para o conteúdo que a outra já tem é recusado
  (`frame 1 not saved: already exists as #N`): perante uma duplicata a limpa, a operação que o framepi
  aceita é **retirar uma**, não editar a outra. O protocolo diz "edita"; para este caso está errado.
- **o `when` é ruído de forma.** A data do dia em que algo foi dito entra em quase todas as notas novas
  e counted twice como diferença. Se a vizinhança houver de funcionar, a data tem de ser um eixo à
  parte, não parte da comparação.

## Decisão que os números sustentam

**O A16 não entra na 1.1.1** por este caminho. Antes dele, duas coisas: (i) o gate do vizinho comparar
por **assunto** (a relação que a memória já tem, os valores que se sobrepõem) e não por nome de relação,
com `when`/datas fora da diferença; (ii) re-correr o G2c com esse gate — o harness está feito e custa
~120 chamadas. O lever provável é o **vocabulário proposto ao salvar** (o `same as` vir antes, no
resultado de busca ou no bloco), que é terreno do B15, não do A16.

## G2b — a segunda amostra (`runs/b15d`, 13/12, mesmo proxy, mesma temperatura)

| braço | sem chamada | não parseia | certa | duplicata |
|---|--:|--:|--:|--:|
| hoje | 1 | 2 | 44 | 12 |
| split (A17) | 0 | 5 | **45** | **11** |
| py (B15) | 1 | 0 | **64** | **2** |

Confirma a primeira amostra (hoje 45, split 47, py 64): o `split` está a ~15 perguntas do critério
(≥ 60) e 6 duplicatas acima dele (≤ 5), e o `py` não se mexe. A diferença não é ruído de amostra.
