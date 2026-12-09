# goal.md — o que decide a 1.1.1

Base: a calibração da 1.1.0 (framebench-1, 4 mundos A-en, B-pt, C-ar, D-ja, temperatura 0, pacote `calib-1.1.0`). Cada item da 1.1.1 tem aqui a evidência, o teste e o critério. A spec da 1.1.1 se escreve depois do G1 e do G2.

## 1. O que a calibração disse

Média das dimensões, grupos estritos, 4 mundos:

| framepi | bm25 | full | none |
|---|---|---|---|
| **71%** | 68% | 78% | 12% |

- **Contra o sem memória:** +59 pontos (95%: +55 … +63). PASS.
- **Contra o bm25:** +3 pontos (95%: −1,5 … +8): **empate**. O framepi ganha em F1 (+23), M1 (+25), F4 (+13) e I2 (+14); perde em I4 (−25), I1 (−18) e T1 (−15). E gasta 2,5× mais tokens por pergunta (34k contra 14k).
- **Contra o full:** −7 pontos (95%: −11 … −2), pior em F2 e F3; o full gasta 3,7× mais tokens por pergunta.
- **Ruído:** framepi × framepi-2 no A-en: **15,5% dos grupos** (13,5% dos itens) trocam de resultado entre duas rodadas iguais. Veredito entre as duas: INCONCLUSIVE (−2,9; 95%: −9,9 … +4,1).

## 2. Os achados que decidem

1. **A espiral de busca é a maior perda.** 120 das 940 perguntas do framepi (13%) bateram no teto de 24 chamadas. Nelas o modelo fez ~25 buscas, todas diferentes: não é repetição (o A9 disparou 2 vezes nos 4 mundos), é variação sem fim. Em 63 das 116 perguntas com resposta-valor, a resposta já tinha aparecido no resultado da 2ª busca (mediana), e ele seguiu buscando. Concentra no árabe e no japonês (43 e 48 cortes, contra 13 e 16), no F3 (29 de 68), no F4 (29 de 144), no I1, no T1 e no F2. Contando cada cortada como UNKNOWN, o I1 vai de 50% a 93% e o geral sobe 2,7 pontos.
2. **Conhecimento geral vira "não sei" (I4).** framepi 69%, contra 88% do sem memória e 94% do bm25. Das 10 perguntas perdidas, 7 são "nada na memória sobre isso → UNKNOWN" para pergunta de conhecimento geral (a água ferve a quantos graus, quantos ossos tem o corpo). O protocolo faz toda pergunta virar pergunta de memória.
3. **Dicas repetidas (A11).** 257 dicas em 125 perguntas; 60 delas são o mesmo `#n` de novo na mesma pergunta, até 12 numa só.
4. **Busca por padrão quase não é usada (B16).** 73 de 5.770 buscas (1,3%). Para contar ou listar, o modelo enumera com `#n`: "quantos amigos meus têm papagaio" virou uma busca `#n` por amigo, até o teto.
5. **"Nunca salvo" é raro aqui (B18).** 0 a 2% das perdas em cada mundo. As perdas são "mostrado e não usado" (10 a 20%, onde a espiral mora) e "salvo e não mostrado" (1 a 11%). O 42% de "nunca salvo" era do LoCoMo.
6. **Os mecanismos são usados (B4).** `when` 493, `as_of` 295, `as` 98, `in` 97, `scope` 71, `retire` 65, `result` 85, `suppose` 38, `rule` 122, edição `#n:` 224. Pouco: `branch` 8, padrões `?` e `..` 18.
7. **Limites de save:** o de 8 frames por chamada nunca disparou (máximo 6 por chamada). 12% dos frames são recusados (duplicata ou inválido).
8. **Cache do Avalon:** com o texto comum no prompt de sistema, a 2ª pergunta processa 23 tokens em vez de 83.915 (teste direto, 0,6 s contra 25 s). O full do framebench-2 já vai assim.

## 3. Os itens

| item | o que é | evidência | vai para a main se |
|---|---|---|---|
| **A13** (novo) | **Evidência no lugar das regras de busca.** Saem do protocolo e da descrição do recall as regras "antes de dizer que não sabe, busque" e "quando só vem algo perto, busque de novo", que começam buscas e nunca terminam (resultado por palavras sempre traz algo perto) e fazem toda pergunta virar pergunta de memória. No lugar, evidência: (1) linha de cobertura em toda busca e no bloco, `matches: Klometh 9 · Natal 2 · all 1 · shown 5 of 12`, com 0 para o que não existe; (2) busca por um nome ou uma relação traz o conjunto inteiro, em ordem de tempo; (3) cada nota do recall com o dia em que foi salva, `[noted 2026-06-30]`; (4) notas que disputam a mesma coisa (mesma relação, mesmo primeiro valor) mostram a data e a mais nova vem primeiro, no bloco também; (5) as dicas de manutenção saem do recall e vão para o fim do pedido. Detalhe no backlog, A13. | achados 1, 2, 3 e 4 | G1 |
| **A15** (novo) | **Save leniente.** ~95% dos 248 saves recusados são sintaxe da nossa notação: valor com `( [ =` ou aspas sem aspas em volta (65), papel repetido (63), texto depois do frame (25), nome de relação faltando (24), `)` faltando (17). Em vez de recusar, o parser aceita o que tem leitura única (põe as aspas, junta papel repetido numa lista) e diz o que fez. | 12% dos frames recusados | teste offline: reler os 248 frames recusados do `framepi-calls.jsonl` com o parser novo; entra se aceitar a maioria sem mudar o sentido de nenhum |
| **A16** (novo) | **O save mostra a vizinhança.** No resultado do save, uma linha só quando acontece: regra ou ramo novo que dispara nas mesmas 2+ palavras de outro (`fires with #61`); ramo que não divide nenhuma palavra com o pai; nota nova com a mesma relação e o mesmo primeiro valor de uma ativa (`same as #12 but where=Lisbon`). A escolha entre editar, ramificar e criar é feita no save, e hoje o modelo só vê o que voltou naquele turno. | 10 pares de regras duplicadas, 1 ramo no pai errado, 1 em 8 saves é edição | G3 (contagens do relatório) |
| A9 | Busca vazia repetida diz que é repetida. Já está no código; efeito pequeno (disparou 2 vezes). | achado 1 | já entra |
| A7, A12 | Pequenos ajustes; referência Python congelada. | — | engenharia, sem teste |
| **A17** (novo) | **Escrever como código** (o B15 partido): o `framepi_remember` aceita `f12 = relação(...)` para editar e `del f12` para retirar; o id vira `f12` no bloco e nos resultados; as linhas de editar e retirar do protocolo dão lugar a essas duas. A leitura em Python fica de fora. | G2: escrita certa 42 → 65 de 80, duplicatas 18 → 3, retratação 1 → 16 de 20; leitura −1,9 (inconclusivo) e +1,5 token por nota | G2b, depois G3 |
| B15 | Memória em Python, inteira. A leitura não ganha; só a escrita sobe (A17). | G2 | descartado |
| B16 | Busca por padrão: 1,3% das buscas; contar e listar ficam com o conjunto fechado do A13. | achado 4 | fechado |
| B17 | O bloco como resultado de uma busca. | — | depois da 1.1.1 |
| **B18** | **A conversa no mesmo índice das notas.** Voltou com a revisão independente: o rival justo tem o log cru com busca, e o framepi o joga fora; com as falas no índice, o framepi tem tudo o que o `search` tem, mais as notas. | revisão | G1b, depois G3 |
| B19 | Regras casadas pelo texto inteiro. | — | adiado |
| B4 | Poda. Quase tudo é usado; o candidato é o `branch` (8 usos em 4 mundos). Decide na spec. | achado 6 | na spec |

## 4. Os testes

### G1 — Replay das perguntas (barato: ~4 h de GPU, sem viver os dias)

As perguntas do fim dos 4 mundos da calibração são feitas de novo, **sobre a mesma memória final**, com uma candidata da 1.1.1 numa branch (o A13, que já inclui o A10 e o A11). Como a memória é a mesma, sai o ruído de viver os dias de novo: a diferença é só o comportamento na hora de responder.

Com o `--replay` do runner (framebench-2b), para cada mundo `W`:
`pi-run.ts --world runs/W/world.json --out runs/W/framepi-r111 --replay runs/W/framepi --framepi <branch>/src/pi/extension.ts` (mesmo modelo, temperatura 0). Ele copia a memória, o log, as tarefas e o workspace da rodada e refaz as perguntas do meio e do fim, sem viver os dias.
- Uma vez, no A-en: o mesmo replay com a 1.1.0 (`framepi-r110`), para o ruído do replay.
- No A-en e no D-ja: o replay da 1.1.0 na temperatura do uso normal (`framepi-r110t`).
- `framebench score` e `framebench compare` (A = `framepi`, B = `framepi-r111`), os 4 mundos juntos.

### G1b — O mesmo replay com o B18

Depois do G1, na mesma branch: o framepi importa as falas da rodada antes das perguntas, e o recall traz os trechos onde as notas não cobrem. Compare com o `framepi-r111` (o A13 sozinho). **Critério:** F2, F3 e A2 sobem, nenhuma dimensão cai, e os tokens por pergunta não sobem mais que 10%.

**Critério:** cortes de 120 para no máximo 30; I1 e I4 sobem; as abstenções erradas (FALSE_UNKNOWN) não sobem e o F4 não cai; geral pelo menos +3 pontos com o intervalo de 95% acima de zero; nenhuma dimensão pior (Holm); tokens por pergunta caem. Se uma dimensão cair, as partes do A13 são separadas e testadas uma a uma.

### G2 — Portão do B15 (feito)

- **Leitura** (225 perguntas do fim × 4 mundos, a memória inteira na frente): 72% → 70% (−1,9; 95%: −5,1 … +1,2), INCONCLUSIVE; +1,3 a +1,7 token por nota.
- **Escrita** (80 casos por braço, chamada de ferramenta real): certas 42 → 65, duplicatas 18 → 3, não parseia 4 → 0; retratação 1 → 16 de 20.
- **Decisão:** a escrita sobe como A17; a leitura em Python fica de fora.

### G2b — A escrita do A17 (minutos, sem agente)

O mesmo teste de escrita do G2, com um terceiro braço: o bloco de hoje com os ids escritos `f12`, e o protocolo de hoje com as linhas de editar e retirar trocadas por `f12 = relação(...)` e `del f12`. **Critério:** perto do braço Python (certas ≥ 60 de 80, duplicatas ≤ 5) e nenhuma saída que não parseia a mais que hoje.

### G3 — Passada de release (framebench-2, com a 1.1.1 completa)

- **Versão contra versão:** framepi 1.1.0 × 1.1.1 em **10 mundos** (sementes A a J, os 4 idiomas). Com 15,5% de grupos trocando, 10 mundos dão PASS a uma versão igual em ~92% das vezes (8 mundos: 86%). São ~20 rodadas de 1 a 3 horas.
- **Classificação:** sem memória, bm25 e `search` em 4 mundos (o `search` é o adversário que importa: o log cru com uma ferramenta de busca); full em 1 mundo. O placar entre sistemas é o "core", sem o M3 (só o framepi recebe os personagens configurados).
- **A árvore de aprendizado** (relatório de cada rodada do framepi): pares de regras duplicadas e ramos fora do pai caem, a razão edições/novas sobe, o A1 não cai (é o A16).
- **Critério:** 1.1.1 × 1.1.0 PASS; framepi **à frente do `search`**, com o intervalo acima de zero (a meta do revisor é +5 pontos: abaixo disso, as notas não pagam o custo de escrevê-las).

O framebench-2 não ganha o equilíbrio das dimensões agora: pede cenas novas nos 4 idiomas para cada dimensão pequena, e 10 mundos compram o mesmo poder sem isso. Se o A13 baixar o ruído, refaz-se a conta.

### Temperatura

Fica em 0 na 1.1.1, para comparar com a 1.1.0. As espirais não são a repetição clássica da decodificação gulosa (as buscas são todas diferentes); a amostragem com semente fica para uma versão do bench sem comparação pendente.
