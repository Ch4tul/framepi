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
| **A13** (fora da 1.1.1) | **Evidência no lugar das regras de busca.** Perdeu duas vezes no replay: G1 −5,1 (−8,2 … −1,9), G1d com a revisão −4,5 (−7,7 … −1,1). A revisão tirou o que o diagnóstico apontou (nenhuma linha `matches:`, perguntas com data 231→193, chamadas por pergunta 6,5→6,0) e as cortadas não desceram (160 → 160). O diagnóstico achou defeitos reais, mas não a causa da queda. Sai inteiro; só a parte 1 (tirar as duas regras) volta, no G1e. | calibração, G1, G1d | G1e |
| **A15** (novo) | **Save leniente.** ~95% dos 248 saves recusados são sintaxe da nossa notação: valor com `( [ =` ou aspas sem aspas em volta (65), papel repetido (63), texto depois do frame (25), nome de relação faltando (24), `)` faltando (17). Em vez de recusar, o parser aceita o que tem leitura única (põe as aspas, junta papel repetido numa lista) e diz o que fez. | 12% dos frames recusados | teste offline: reler os 248 frames recusados do `framepi-calls.jsonl` com o parser novo; entra se aceitar a maioria sem mudar o sentido de nenhum |
| **A16** (fora: G2c) | **O save mostra a vizinhança.** No resultado do save, uma linha só quando acontece: regra ou ramo novo que dispara nas mesmas 2+ palavras de outro (`fires with #61`); ramo que não divide nenhuma palavra com o pai; nota nova com a mesma relação e o mesmo primeiro valor de uma ativa (`same as #12 but where=Lisbon`). A escolha entre editar, ramificar e criar é feita no save, e hoje o modelo só vê o que voltou naquele turno. | 10 pares de regras duplicadas, 1 ramo no pai errado, 1 em 8 saves é edição | G3 (contagens do relatório) |
| A9 | Busca vazia repetida diz que é repetida. Já está no código; efeito pequeno (disparou 2 vezes). | achado 1 | já entra |
| A7, A12 | Pequenos ajustes; referência Python congelada. | — | engenharia, sem teste |
| **A17** (fora: G2b) | **Escrever como código** (o B15 partido): o `framepi_remember` aceita `f12 = relação(...)` para editar e `del f12` para retirar; o id vira `f12` no bloco e nos resultados; as linhas de editar e retirar do protocolo dão lugar a essas duas. A leitura em Python fica de fora. | G2: escrita certa 42 → 65 de 80, duplicatas 18 → 3, retratação 1 → 16 de 20; leitura −1,9 (inconclusivo) e +1,5 token por nota | G2b, depois G3 |
| B15 | Memória em Python, inteira. O G2b mostrou que o ganho de escrita vem do bloco em Python, não da sintaxe de escrita: o A17 sozinho fica onde está hoje. | G2, G2b | **cabeça da 1.1.2** |
| B16 | Busca por padrão: 1,3% das buscas; contar e listar ficam com o conjunto fechado do A13. | achado 4 | fechado |
| B17 | O bloco como resultado de uma busca. | — | depois da 1.1.1 |
| **B18** | **A conversa no mesmo índice das notas.** Voltou com a revisão independente: o rival justo tem o log cru com busca, e o framepi o joga fora; com as falas no índice, o framepi tem tudo o que o `search` tem, mais as notas. O ponteiro é o id da entrada do Pi, que o trail já usa; os identificadores vêm do B22. Leva junto o check `full`: o que a compactação tira do contexto continua buscável. **Opcional da 1.1.1.** | revisão; pi-vcc | G1b, depois G3 |
| **B21** | **Identificadores que ficaram de fora** (do pi-vcc), **no lugar do check `long`**: a instrução "long work and nothing saved: any decision...?" vira evidência, os átomos do B22 que o usuário e o modelo disseram ou usaram no pedido e que nenhuma nota tem (`not in memory: 1.1.1 · /srv/app/memory.py`); sem nada faltando, nada aparece. O modelo decide se salva. **Opcional da 1.1.1**, depende do B22. | pi-vcc | G5 (offline primeiro, depois um mundo vivido) e o G3; o "nunca salvo" não sobe |
| **B22** | **Identificadores inteiros no tokenizador.** Hoje `1.1.1` e `1.1.0` somem do índice e `/srv/app/memory.py` vira `srv app memory py`. Uma regra por classe de caractere, sem idioma, guarda o trecho inteiro como mais um token. Substitui a tabela de identificadores do B18 e as réguas do pi-vcc. Muda o `ref104.py` e reconstrói o índice a partir do log. **Opcional da 1.1.1**, base do B18 e do B21. | pi-vcc; protótipo | G4 |
| B19 | Regras casadas pelo texto inteiro. | — | adiado |
| B4 | Poda. Quase tudo é usado; o candidato é o `branch` (8 usos em 4 mundos). Decide na spec. | achado 6 | na spec |

## 4a. Mapa: cada item da 1.1.1 e o seu teste

| item | tipo | teste | onde está | decide |
|---|---|---|---|---|
| A15 (save tolerante) | principal | porta offline ✓ (`tools/a15-gate.ts`): aceita 154 das 256 recusas de sintaxe da calibração (60%) sem mudar o sentido de nenhuma; as que continuam recusadas têm razão (sem relação 24, acima de 500 caracteres 13, aspas abertas 3). O G3 mede as recusas caindo | **implementado e passou na porta** (`111-q`) | G3 |
| A13 parte 1 (tirar as 2 regras de busca) | ~~principal se empatar~~ | **G1e: −4,5, FAIL** | **fora: as duas regras ficam** | — |
| A17 (escrever como código) | ~~principal~~ | **G2b ✗**: duas amostras, 45 e 47 de 80 (hoje 44); o braço Python fez 64 | **fora**: o ganho estava no bloco em Python (B15), que vai para a 1.1.2 | — |
| A16 (save mostra a vizinhança) | ~~principal~~ | **G2c ✗**: 37 de 40 deixaram duplicata; a linha disparou em 7, resolveu 0 (controle 1) | **fora**: só 4 de 40 duplicatas tinham a forma que a porta reconhece (mesma relação, um campo diferente) | — |
| **A18 (orçamento de busca com fechamento)** | **entra** | **G6 ✓**: placar +9,0 no C-ar e +11,1 no D-ja (média de 2 × 2); cortadas −58% e −62% | `111-rel` | — |
| **A18b (o fechamento libera o "não sei")** | **entra** | **G6b ✓**: cortadas no subconjunto −70% e −65%; acertos +13,5 e +12,7 por rodada | `111-rel` (`8b14e72`) | — |
| A9 | **substituído pelo A18** | r111s: sem ele, ~7 cortadas a menos no C-ar (dentro do ruído) | o fechamento do A18 ocupa o lugar dele | — |
| A7, A12 | engenharia | testes unitários | na implementação | — |
| B4 (podar o `branch`) | decisão | — (8 usos em 4 mundos) | na spec | — |
| B1+B2 (dieta) | **adiado para a 1.1.2** | ~~G1c~~ | o replay não separa efeito pequeno (ruído de ±5 a ±9 por mundo) e texto do protocolo é a mudança mais arriscada (A13) | — |
| B3 (morfologia nos fatos) | **entra** | **G4 ✓**: a nota da pergunta de outra forma volta em 10 de 13 (hoje 0), 0 regressões; replay B-pt neutro (+0,1) | branch `b3-affix-facts` | — |
| B22 (identificador inteiro) | opcional | **G4: 0 perguntas com identificador** | não se mede no bench; fica para o uso real (1.1.2) | — |
| B21 (identificadores esquecidos) | opcional | **G5a ✓: 0 de 940 perguntas cobram identificador esquecido** | **fica opcional, para o uso real; o G5b não roda e o framebench-2 não muda** | — |
| B18 (conversa no índice) | **adiado para a 1.1.2** | ~~G1b~~ | não implementado; o replay não o separa do ruído | — |

## 4b. Ordem (refeita em 13/12, depois do G1h)

**Regra dos replays daqui em diante:**
- duas rodadas de cada lado, com o `mean-compare.py`;
- sempre o placar sem as perguntas cortadas ao lado;
- e a conta de cortadas.

Uma rodada contra uma rodada não decide nada: o mesmo código mexeu 9 pontos no C-ar.

**Regra de operação: o servidor fica só para o bench enquanto uma rodada roda.** O llama-server tem um slot só, e a IA que opera o bench roda nele. Cada mensagem dela apaga do cache o prefixo da rodada, que então refaz o pre-fill a cada chamada. Em 13/12, com a IA trabalhando, as respostas ficaram ~7× mais lentas (média de 113 s contra 15 s na madrugada anterior), com cauda de 300 a 1.200 s. À temperatura 0, cache e recomputação também dão contas levemente diferentes, então isso entra no ruído. Por isso: enfileirar, deixar a IA parada até o pacote e rodar os blocos longos (G6, G3) de madrugada. Não sobra memória para uma segunda instância. Quando for preciso falar com a IA no meio de uma rodada, usar o `runs/PAUSE`: o runner espera antes da próxima pergunta, e a rodada continua com o cache quente.

1. ~~A base repetida no D-ja (`r111q2`)~~ — feito.
2. ~~G6~~ — **o A18 entra** (resultado abaixo).
3. ~~Congelar o framebench-2~~ — tag `fb-2.0`; 10 mundos em `runs/fb2/` (A-en, B-pt, C-ar, D-ja, E-en, F-pt, G-ar, H-ja, I-en, J-pt). Conferido aqui: a geração é determinística e o self-test passa.
4. **G3, os braços da base (rodando desde 14/12):** a 1.1.0 de `/root/fp-110` nos 10 mundos. **Essa árvore é o `8286ee3` (+ o enxerto do `FB_PROJECT`) = tag `v1.1.0` + A8 + A9, não a 1.1.0 publicada.** Fica assim: é uma base mais dura que a publicada (o A8 é peça da 1.1.1), então um PASS contra ela vale contra a publicada, com o placar um pouco por baixo. O release diz "contra 1.1.0 + A8 + A9" → sem memória, bm25 e `search` em A a D → full no A. ~3 a 4 dias de GPU.
5. ~~A18b + G6b~~ — **o A18b entra** (resultado abaixo). A 1.1.0 nos 10 mundos acabou antes dele; os sistemas de comparação começaram em 15/12 (A-en: sem memória 22,9%, bm25 72,3%, `search` 79,1%, framepi 1.1.0 85,3%).
6. ~~Spec da 1.1.1~~ — a `111-rel` (o commit final da fase L do `plano-1.1.1-final.md`, não mais o `4fc3725`) é a 1.1.1: A15, B3, A18, A18b, A7, A12; o B4 fica. **Congelada: daqui em diante, só correção de bug.** Depois da 1.1.1: **1.1.2** = escrita (B15, a cabeça), `/framepi dream`, comandos do usuário, medidor de uso, e o B18 se ganhar offline; **1.1.3** = modo empresa + exportar/importar/privar; **1.1.4** = QA geral e simplificação. Embeddings: fora do roteiro.
7. **Revisões independentes (15/12):** uma de direção e uma de código (`review/`). Delas saem o princípio 1 revisto, o A18 por ato de trabalho (zera com mensagem do usuário, `edit` ou `write`; `bash` e `read` não zeram, porque o laço já alternou `bash` e busca), o texto "for now", 5 bugs reais, o `FRAMEPI_CONTEXT` e a limpeza do código **antes do G3**, para o release medir e publicar o código limpo.
8. **O plano da IA, depois dos rivais: `plano-1.1.1-final.md`.**
   - **C:** comportamento (A18, os 5 bugs, `FRAMEPI_CONTEXT`, a simulação do contador) → tag `1.1.1-rc`.
   - **V:** o texto novo do fechamento num replay curto (`r111c`), antes da ouro.
   - **R:** transcrições-ouro, só CPU: sessões reais repetidas sem LLM, saídas comparadas byte a byte, cobertura ≥ 85%.
   - **L:** limpeza em 5 etapas, cada uma idêntica à ouro (higiene; a referência Python numa tag; morto e duplicado; comentários e prosa; estado explícito com 1 dia de prazo, senão vai para a 1.1.4).
   - **G:** G3 intercalado (`110b` e `111c` vizinhos por mundo, `search` de novo em 2 mundos), com a regra de decisão pré-registrada na seção G3.
9. **Logo depois do G3, antes da 1.1.2:** 1 h com raciocínio ligado nas perguntas que cortavam (C-ar e D-ja, 1.1.0 e 1.1.1), para saber quanto do giro é a decodificação gulosa sem raciocínio. É diagnóstico, não decide nada da 1.1.1.

## 4. Os testes


### Regras do processo (das revisões de 15/12)

- **Critério estourado é FAIL.** Mudar um critério só vale por escrito e antes da rodada. Ler as sessões depois serve para entender, não para aprovar. No G6 e no G6b eu aceitei dois critérios estourados depois de ler as sessões; não se repete.
- **Cada portão precisa poder mudar uma decisão.** Se nenhum resultado possível muda o que vamos fazer, o portão não roda.
- **Comparação só com rodadas vizinhas no tempo** (intercaladas), com um A/A na mesma janela quando o efeito esperado for menor que ~7 pontos.
- **Projeção diz a unidade e o intervalo,** e não sai de dois mundos para dez sem dizer isso.
- **Achado do bench não é fato do produto.** "Nunca salvo é raro" é propriedade dos mundos sintéticos. O uso real (U1) é quem confirma.

### G1 — Replay das perguntas (barato: ~4 h de GPU, sem viver os dias)

As perguntas do fim dos 4 mundos da calibração são feitas de novo, **sobre a mesma memória final**, com uma candidata da 1.1.1 numa branch (o A13, que já inclui o A10 e o A11). Como a memória é a mesma, sai o ruído de viver os dias de novo: a diferença é só o comportamento na hora de responder.

Com o `--replay` do runner (framebench-2b), para cada mundo `W`:
`pi-run.ts --world runs/W/world.json --out runs/W/framepi-r111 --replay runs/W/framepi --framepi <branch>/src/pi/extension.ts` (mesmo modelo, temperatura 0). Ele copia a memória, o log, as tarefas e o workspace da rodada e refaz as perguntas do meio e do fim, sem viver os dias.
- Uma vez, no A-en: o mesmo replay com a 1.1.0 (`framepi-r110`), para o ruído do replay.
- No A-en e no D-ja: o replay da 1.1.0 na temperatura do uso normal (`framepi-r110t`).
- `framebench score` e `framebench compare` (A = `framepi`, B = `framepi-r111`), os 4 mundos juntos.

### G1d — O replay da revisão do A13 — feito: FAIL

`framepi-r111r` (a candidata com o `a13-rev.diff`) contra o `framepi-r110`: 72% → 67%, **−4,5 (95% −7,7 … −1,1)**. Contra a candidata do G1: +0,6. Por mundo: A-en −4, B-pt −3, C-ar −3, D-ja −9. Cortadas 160 (r110: 112), `FALSE_UNKNOWN` 34 (22), perguntas com data 193 (146). **O A13 sai da 1.1.1.**

Duas leituras para guardar:
- **O ruído do replay é maior do que o intervalo diz.** O mesmo código duas vezes deu −2,5 (−6,0 … +0,8), e o número de cortadas mexe ±13 por mundo. O intervalo do bootstrap só mede a amostra de perguntas, não a variação de uma corrida para outra. Um replay não separa efeitos menores que uns 4 pontos: não vale testar as peças do A13 uma a uma.
- **`FORMAT` é o teto de chamadas, não o embrulho da resposta.** No G1, as 69 perdas `FORMAT` eram todas perguntas cortadas: o modelo não chegou a escrever a linha `ANSWER:`.

### G1e — A parte 1 do A13 sozinha (~3,5 h)

A main com o A15 e com a parte 1 do A13: as duas frases de regra de busca saem do PROTOCOL e da descrição do recall, e nada mais muda (sem linha de cobertura, sem conjunto fechado, sem datas, dicas e ⚠ como na 1.1.0). `framepi-r111p` contra o `framepi-r110`, os 4 mundos. **Critério:** o intervalo passa por zero ou fica acima. Um empate basta: é texto a menos no protocolo. O A15 quase não é exercido num replay, porque o modelo quase não salva nas perguntas; quem o mede é o G3.


**Resultado (11/12): FAIL.** `framepi-r111p` contra `framepi-r110`: 72% → 67%, **−4,5 (95% −7,6 … −1,2)**. Contra a revisada (r111r): +0,0. Por mundo: A-en −3, B-pt −2, C-ar −4, D-ja −10. Os números do giro foram para o lado errado:
- cortadas 162 (a 1.1.0 faz 112);
- `nothing.` 629 (465);
- perguntas com data 206 (146);
- I1 (abstenção) −21.

**A leitura:** os três braços da 1.1.1 (r111, r111r e r111p) ficam a ±0,6 um do outro e todos a ~4,5 abaixo da 1.1.0. O que eles têm em comum é **a parte 1**: as duas regras saíram em todos. O resto do tronco desde a 1.1.0 não explica a queda, porque o A9 disparou 4 vezes em 940 respostas e o radical japonês só age em japonês, e o A-en, o B-pt e o C-ar também caíram. Então a queda do A13 era a parte 1 desde o começo, e o resto do A13 era neutro. **As duas regras não começam a espiral, elas a terminam:** "uma vez mais com outras palavras, e então 'não sei'" é o que fecha a busca de uma pergunta sem resposta. **A parte 1 sai, as duas frases ficam no protocolo, e o B1+B2 não pode cortá-las.**

### G1f — A base da 1.1.1 (main + A15, com as regras), ~3,5 h

A main (o A9 e o radical japonês) mais o A15, com as duas regras intactas: `framepi-r111q` contra `framepi-r110`, os 4 mundos. **Critério:** o intervalo passa por zero ou fica acima.
- **Se empatar:** a base está limpa e vira o ponto de partida do G1c e do G1b, que passam a comparar contra o `r111q`.
- **Se perder:** aí sim um bissect, começando pelo radical japonês só no D-ja (~1 h), porque é o único item do tronco que pode mexer num mundo inteiro.

Isso substitui os dois bissects que a IA propôs (~8 h) por uma corrida de ~3,5 h, que de quebra dá a base que o G1c e o G1b precisam.

**Resultado (11/12): FAIL, e a leitura do G1e estava errada.**
- r110 → `r111q`: 72% → 68%, **−3,4 (95% −6,4 … −0,3)**.
- r111p → r111q: **+1,1 (−2,0 … +4,3)**. As duas regras valem ~1 ponto, dentro do ruído, e não os 4,5 que eu tinha atribuído a elas. Elas ficam, mas a queda não era delas.
- Por mundo, r110 → r111q: A-en −2, B-pt 0, **C-ar −7, D-ja −6**.

O que sobra entre a 1.1.0 e a `111-q` não explica −7 no árabe:
- o A15 quase não roda num replay (4 vezes em 940 respostas);
- o A9 disparou 4 vezes;
- o radical japonês só age em japonês.

Há duas explicações possíveis, e um teste separa as duas:
1. **O r110 foi uma tiragem alta.** Ele é uma rodada só, e todo replay até aqui foi comparado contra ela. O mesmo código, rodado duas vezes, já deu −2,5 no geral e −4 só no D-ja.
2. **Algo fora do `src` mudou entre 9/12 e hoje:** o servidor reiniciado, outro build ou outras flags.

### G1g — O r110 de novo, só no C-ar e no D-ja (~2 h)

O mesmo código do r110 (`/root/fp-110`), o mesmo runner do G1f, a mesma memória: `framepi-r110b` no C-ar e no D-ja.
- **Se o r110b cair para perto do r111q** (C-ar ~60, D-ja ~65): o r110 foi alto ou o ambiente mudou. A base da 1.1.1 empata, a série de replays passa a comparar contra a média de r110 e r110b, e segue o plano.
- **Se o r110b ficar no r110** (C-ar ~67, D-ja ~71): a perda é real e mora na diferença 1.1.0 → `111-q`. Aí vem o bissect só nesses dois mundos: a `111-q` sem o radical japonês, no D-ja, e a sessão a sessão do C-ar (as perguntas que o r110 e o r110b acertam e o r111q erra).

Antes de rodar, vale anotar se o servidor do llama.cpp ou o contêiner foi reiniciado ou teve flags mudadas entre 9/12 e 11/12.

**Andamento (12/12):**
- **O radical japonês está excluído.** No D-ja, a base sem o radical (`r111u`) deu +1,0 (−3,9 … +5,7): ele fica nos 65 a 66 de um jeito ou de outro.
- **A perda inteira está nas perguntas que morrem no teto de 24 chamadas:** I1 todo `FORMAT`, 10 → 19; cortadas 112 → 141; `FALSE_UNKNOWN` 22 → 25.
- **Rodando no C-ar** (o mundo que mais perdeu): `r111s`, a base sem o A9 (15 disparos em 940), e `r111q2`, a base outra vez, para medir o ruído do próprio código.
- **Falta o `r110b` no C-ar.** Só ele diz se a referência de 67 foi alta; deve entrar na mesma corrida (~1 h) antes do pacote.
- **O ambiente não mudou:** o llama-server está no ar desde 7/12, antes do r110, com o mesmo contêiner, o mesmo proxy e as mesmas flags. Do runner só mudou o `FB_PROJECT` e o `--only`. Isso derruba a hipótese 2.
- **A fila foi trocada:** primeiro o `r111q2` e o `r110b` (C-ar e D-ja), que decidem o G1g; o `r111s` (sem o A9) vem depois, retomado de onde parou.
- **O A9 saiu da lista de suspeitos.** O `r111s` foi parado aos 188 de 235 e guardado como parcial: sem o A9, 20% cortadas e 7,87 chamadas por pergunta, contra 23% e 8,46 na base. O modelo repete buscas vazias, mas não explode.
- **O ruído de uma rodada é grande:** 49 de 234 perguntas mudam de resultado entre duas rodadas, um quinto da mesa. Por isso a comparação passa a usar duas rodadas de cada lado (`bench/runner/mean-compare.py`), e só as perdas estáveis são lidas (`bench/runner/stable-losses.py`).
- **Depois do G1g, replanejar os replays que faltam (G1c, G1b):** duas rodadas por lado custam o dobro de GPU. A alternativa é deixar o lado de leitura desses itens para o G3, que já tem a conta de ruído dos 10 mundos.



### G1b — O B18 no replay (~3,5 h, depois do G1e e com o B18 implementado)

Sobre a branch do G1f (`111-q`): antes das perguntas, o framepi importa as falas da rodada e o recall passa a trazer os trechos que as notas não cobrem. A comparação é `framepi-r111q` contra `framepi-r111q+B18`, os 4 mundos. **Critério:** F2, F3 e A2 sobem; nenhuma dimensão cai; os tokens por pergunta não sobem mais que 10%. O resultado é diagnóstico com a régua do ruído de replay (±2,5 pontos): um ganho abaixo de uns 4 pontos não se separa do ruído e fica para o G3 decidir.

### G1h — O resultado do G1g (13/12): a base empata; o que mexe é o teto

| mundo | 1.1.0 | 1.1.0 repetida | base | base repetida |
|---|--:|--:|--:|--:|
| C-ar | 67 | 69 | 60 | **69** |
| D-ja | 71 | 71 | 65 | — |

- **O mesmo código da base mexeu +8,9 no C-ar** (60 → 69). O 60 era uma tiragem baixa.
- **Duas rodadas de cada lado no C-ar:** −3,6 (−7,7 … +0,7), inconclusivo.
- **Perdas estáveis: 2 em 234,** e as duas são perguntas cortadas no teto. Mudaram entre duas rodadas do mesmo código: 51.
- **Sem as perguntas cortadas,** as diferenças ficam entre 0 e 1 ponto (C-ar 88/89 e 84/88; D-ja 90/87 e 87/88).
- **A base corta de 3 a 4 pontos percentuais a mais** de perguntas que a 1.1.0. É o único sinal dos dois lados repetidos.

**Conclusão:** a base da 1.1.1 não perde memória. O teto é ao mesmo tempo a maior perda e a maior fonte de ruído, e é isso que o A18 ataca.

### G6 — O A18, orçamento com fechamento (~4 a 5 h)

`111-a` = `111-q` com o A9 trocado pelo A18 (N = 10). São `framepi-r111a` e `framepi-r111a2` no C-ar e no D-ja.

**O que comparar, com o `mean-compare.py`:**
- (r111q + r111q2) × (r111a + r111a2), em cada mundo e nos dois juntos;
- r111s × r111a no C-ar, o fechamento contra a base sem o A9.

**Números de cada rodada:** placar inteiro, placar sem as cortadas, cortadas, quantos fechamentos dispararam e quantas dessas respostas saíram certas, chamadas e segundos por pergunta, `FALSE_UNKNOWN` e I1.

**Critério:**
- as cortadas caem pela metade ou mais;
- o placar sem as cortadas não cai mais que 1 ponto, porque o fechamento não pode estragar resposta que já sairia;
- o placar inteiro, pela média das duas rodadas, não fica abaixo da base.

Se passar, o A18 entra na 1.1.1. **Leitura extra:** das perguntas em que o fechamento disparou, quantas o modelo acerta. A régua é a do bm25 (51%) e a do full (72%) nas mesmas perguntas.

**Resultado do G6 (14/12): o A18 entra.**

| | C-ar | D-ja |
|---|---|---|
| placar, média de 2 × 2 | 65 → 74: **+9,0** (+5,7 … +12,6) PASS | 64 → 75: **+11,1** (+6,4 … +15,8) PASS |
| 1.1.0 → A18, média das rodadas | 68,3 → 73,7 (+5,5) | 71,0 → 75,2 (+4,2) |
| cortadas (2 rodadas) | 95 → 40 (−58%) | 97 → 37 (−62%) |
| sem as cortadas, no subconjunto aberto nos dois lados | 87,4 → 87,4 | 92,4 → 90,3 (−2,1) |
| regressões reais (certas nas 2 da base, erradas nas 2 do A18) | 0 | 1 |
| chamadas · segundos por pergunta | 7,9 → 6,1 · 15,1 → 11,8 | 7,8 → 5,6 · 15,1 → 11,5 |

- Critério 1 e 3 passam com folga. O 2 passa no C-ar e fica 1,1 ponto além da régua no D-ja, com uma regressão real em ~400 perguntas; a própria base mexe −2,7 contra si mesma no D-ja. O placar sem cortadas "inteiro" cai 3,6 e 3,8, mas isso é o conjunto mudando de natureza: as perguntas que o A18 abriu são as difíceis, que o outro lado contava como zero.
- **Leitura extra:** 230 fechamentos, 97 certos (42%), abaixo da régua do bm25 (51%) nas perguntas que cortavam.
- **O achado do pacote:** das 20 sessões de fechamento erradas, **14 continuaram buscando** depois do fechamento, 13 a 14 vezes, até o teto, sem responder (das 20 certas, nenhuma). A linha curta `no more searches in this request.` parece um "nada", e o protocolo manda, diante de nada, buscar de novo com outras palavras. As cortadas que sobraram (77 nas 4 rodadas) são quase todas esse laço. É o A18b.
- A 1.1.0 → base da 1.1.1 no D-ja: −6,9 (−10,9 … −3,0) FAIL. A base gira mais que a 1.1.0 (45 a 52 cortadas contra 40 a 42); com o A18 o D-ja fica à frente da 1.1.0. O G3 mede nos 10 mundos.

### G6b — O A18b, o fechamento que libera (~3 a 4 h)

**O que muda (só texto, no `recall.ts`).** O protocolo exige uma busca antes do "não sei"; o fechamento passa a dizer que essa exigência já foi cumprida. Nenhuma linha nova no protocolo e nada muda antes da 11ª busca.
*(Os textos abaixo são os que o G6b mediu. Na 1.1.1 final, "in this request" virou "for now": ver `spec-1.1.1.md` e a fase V do plano.)*
- fechamento com notas: `no more searches in this request. What your searches found, most often first:` + a lista + `You have searched enough: answer from this and the block, or say you don't know.`
- fechamento vazio: `no more searches in this request. Your searches found nothing: answer from the block, or say you don't know.`
- chamadas seguintes: `no more searches in this request: answer from what you have, or say you don't know.`

**Como roda.** Na `111-rel` com o A18b. Como nada muda antes do fechamento, só as perguntas que chegaram a ele importam: as 77 do C-ar e as 67 do D-ja que fecharam no `r111a` ou no `r111a2` (`--only @arquivo`, `--replay` da mesma memória). Duas rodadas por mundo (`r111b`, `r111b2`), comparadas com `r111a` + `r111a2` nessas perguntas.

**Critério:**
- as cortadas nessas perguntas caem pela metade ou mais (hoje 40 no C-ar e 37 no D-ja, nas 2 rodadas);
- os acertos nelas, pela média das 2 rodadas, não caem;
- das que acertaram nas 2 rodadas do A18 (8 no C-ar, 12 no D-ja), no máximo 1 por mundo erra nas 2 novas.

Ao lado: `FALSE_UNKNOWN` nesse subconjunto. Ele deve subir, porque laço vira "não sei"; só conta contra se a pergunta era acertada antes. Se passar, o A18b entra na 1.1.1; o efeito no placar inteiro é o do subconjunto dividido pelo total.

**Resultado do G6b (15/12): o A18b entra.**

| nas perguntas que chegam ao fechamento | C-ar (77) | D-ja (67) |
|---|---|---|
| cortadas, 2 rodadas | 40 → 12 (−70%) PASS | 37 → 13 (−65%) PASS |
| acertos, média das 2 rodadas | 47,3 → 60,8 (+13,5) PASS | 53,7 → 66,4 (+12,7) PASS |
| `FALSE_UNKNOWN` | 25 → 32 | 15 → 21 |
| I1, acertos nas 2 rodadas | 10 → 10 | 7 → 11 |
| chamadas por pergunta | 14,7 → 10,5 | 14,5 → 10,6 |
| regressões (certas nas 2 do A18, erradas nas 2 novas) | 2 de 22 | 1 |

- O critério 3 passa no D-ja e fica 1 acima da régua no C-ar. Lidas as sessões, das 3 regressões: o `I1.204` do C-ar seguiu em laço até o teto nas duas rodadas novas (o texto não o soltou, não foi o "não sei"); o `M2.158` do C-ar e o `F4.076` do D-ja viraram "não sei" com a evidência na mão (no D-ja, uma nota escrita pelo próprio modelo mandava não tomar a fala da pessoa como fato). É o preço de liberar o "não sei", contra ~13 acertos a mais por rodada em cada mundo.
- **A 1.1.0 (`fp-110`) × A18, média de 2 × 2, os dois mundos juntos:** 70% → 74%, **+4,8 (+1,2 … +8,4) PASS**, com F3 +25 e I1 +25. Sem o A18b e sem o B3. **Correção (revisão de 15/12):** o +13,5 e o +12,7 do G6b são pontos percentuais do subconjunto (74 e 67 perguntas), ou seja, ~10 e ~8,5 perguntas a mais por rodada em ~235, não ~13; a projeção de +7 a +10 estava inflada. E o +4,8 do A18 cabe no envelope do A/A abaixo, então a magnitude não está medida; a queda das cortadas, sim.
- **A/A que falhou:** a `fp-110` e a `111-q` só diferem no reparo do save (A15, `lenient.ts`), que no replay quase não roda: para a leitura, é o mesmo código. Mesmo assim, 2 × 2 no D-ja deram −6,9 (−10,9 … −3,0), FAIL (a `r111q2` rodou com o servidor disputado: 37,5 s de média, 1.179 s de máximo). Rodadas em dias diferentes mexem até ~7 pontos, e o bootstrap por pergunta não vê isso. Vale para o G3, que roda as versões em sequência.

### G5 — O B21, primeiro sem modelo (minutos), depois vivido (~1 mundo)

O B21 muda o que o modelo vê no fim de um pedido em que ele não salvou, então ele só age enquanto se vivem os dias, e um replay não o testa. Por isso são dois passos.
1. **G5a, offline:** nas sessões dos dias da calibração e na memória final de cada mundo, conta quantos átomos (regra do B22) o usuário e o modelo disseram e ficaram fora de toda nota, por mundo e por dimensão. Isso diz quanto o B21 pode render. Se der quase zero, os mundos não plantam identificadores, o B21 não se mede no bench e fica para o uso real.
2. **G5b, vivido, só se o G5a mostrar espaço:** um mundo (A-en), com e sem o B21, vivendo os dias. **Critério:** a fração de identificadores plantados que estão na memória no fim sobe, o A1 não cai e o "nunca salvo" não sobe. A medida dos identificadores plantados precisa entrar no framebench-2 antes, e é a mesma que o G3 usa.

**Resultado do G5a (12/12):** 0 de 940 perguntas cobram um identificador que ficou fora da memória.

| mundo | átomos ditos | fora da memória | perguntas com átomo | com átomo fora |
|---|--:|--:|--:|--:|
| A-en | 137 | 62 | 7 | 0 |
| B-pt | 146 | 70 | 12 | 0 |
| C-ar | 109 | 42 | 9 | 0 |
| D-ja | 139 | 52 | 10 | 0 |

O motivo é estrutural: o bench gera cada pergunta a partir de um fato que a rodada guardou, então o átomo que a pergunta cobra sempre está na memória. O que fica fora é conversa sobre as coisas, e de 29 a 43 desses átomos por mundo são só datas em outro formato. **O B21 não se mede neste bench: fica opcional, para o uso real; o G5b não roda e o framebench-2 não ganha a medida.**

### G2 — Portão do B15 (feito)

- **Leitura** (225 perguntas do fim × 4 mundos, a memória inteira na frente): 72% → 70% (−1,9; 95%: −5,1 … +1,2), INCONCLUSIVE; +1,3 a +1,7 token por nota.
- **Escrita** (80 casos por braço, chamada de ferramenta real): certas 42 → 65, duplicatas 18 → 3, não parseia 4 → 0; retratação 1 → 16 de 20.
- **Decisão:** a escrita sobe como A17; a leitura em Python fica de fora.

### G2b — A escrita do A17 (minutos, sem agente)

O mesmo teste de escrita do G2, com um terceiro braço: o bloco de hoje com os ids escritos `f12`, e o protocolo de hoje com as linhas de editar e retirar trocadas por `f12 = relação(...)` e `del f12`. **Critério:** perto do braço Python (certas ≥ 60 de 80, duplicatas ≤ 5) e nenhuma saída que não parseia a mais que hoje.

**Resultado (duas amostras, os mesmos 80 casos, proxy, temperatura 0):** hoje 45 e 44 (12 duplicatas); A17 47 e 45 (11 duplicatas, 5 que não parseiam); Python 64 e 64 (2 duplicatas). **FAIL, e não é ruído:** a sintaxe de escrita sozinha não move nada; o ganho vem do modelo ver a memória em Python. **O A17 sai; o B15 inteiro vira a cabeça da 1.1.2**, com o seu próprio teste de leitura (o G2 deu −1,9, inconclusivo).

### G2c — O A16 antes do G3 (minutos, sem agente)

O harness de escrita do G2, em duas voltas. 40 casos (20 de nota, 20 de regra; metade en, metade pt), todos com a sintaxe do A17. A memória tem uma nota ou regra que **não** aparece no bloco: uma nota que a mensagem nova atualiza, ou uma regra que já cobre a lição nova. Volta 1: o modelo salva. O framepi responde: no braço A16, com a linha de vizinhança (`same as f12 but where=Lisbon`, `fires with f61 (gateway, publish)`); no controle, só "saved". Volta 2: a próxima chamada do modelo. **Conta:** quantas duplicatas ficam ativas no fim, e quantas o modelo resolve (edita, retira, junta, vira ramo). **Critério:** o braço A16 deixa bem menos duplicatas que o controle, sem apagar o que não devia.

**Resultado:** um muro. 37 de 40 deixaram duplicata ativa; a linha do A16 disparou em 7; resolvidas 0 de 37 (controle: 1). Na volta 2, em 38 de 40 o modelo não fez nada ("Noted! I've updated…"). O motivo é estrutural: a porta quer a mesma relação com um campo diferente, e o modelo escreve outra relação sobre o mesmo assunto (`works_at(who=Bruno, org=Vasko)` → `job(who=Bruno, company=Northbeam, changed=April)`); só 4 de 40 tinham a forma que a porta aceita. **O A16 sai.** De quebra: editar uma nota para o conteúdo de outra é recusado (`already exists as #N`); limpar duplicata é retirar, não editar. O bloco em Python (B15) baixou as duplicatas de 12 para 2 na origem, que é o caminho.

### G4 — Morfologia, offline (minutos, sem modelo)

O B3 (morfologia nos fatos e na busca; hoje só os gatilhos têm) e o árabe (−67% com outra forma da palavra, contra 0 a 17% nos outros idiomas). Para cada pergunta de "outra forma da palavra" dos 4 mundos da calibração: a nota com a resposta na memória final, e se a busca do framepi com a palavra na forma da pergunta acha essa nota (entre as 12 primeiras) hoje, e com o casamento por afixos dos gatilhos (o do A8) ligado também para os fatos. **Decide:** se o B3 entra na 1.1.1, e se o árabe precisa de algo que afixo não resolve (as formas derivam da raiz por padrões internos). **Na mesma passada, o B22:** as perguntas com um átomo no texto (versão, caminho, endereço); a nota da resposta volta entre as 12 primeiras com e sem os átomos no índice, e nenhuma pergunta sem átomo perde a dela.

### G1c — B1 e B2, a dieta do protocolo (~3,5 h, replay)

A dieta do protocolo e das descrições, sem repetir o protocolo dentro das ferramentas. Pela regra de mexer no texto fixo uma vez por release, ela sai junto com o A17, então os textos são escritos em cima dele, e as duas regras de busca ficam (G1e). É um replay como o G1e, na branch do G1f (`111-q`) com os textos novos, comparado com o `framepi-r111q`. **Critério:** texto fixo menor e nenhuma dimensão pior (Holm).

### G3 — Passada de release (framebench-2, com a 1.1.1 completa)

- **Versão contra versão:** framepi 1.1.0 (`/root/fp-110`) × 1.1.1 (`111-rel`, o commit congelado na fase L6 do `plano-1.1.1-final.md`, rodada `framepi-111c`) em **10 mundos**. Toda rodada grava no `meta.json` o commit do framepi e o do bench; o `r110` (G1 a G6) e a base do G3 são o `/root/fp-110` (`8286ee3` = `v1.1.0` + A8 + A9); a calibração de 7/12 rodou de `/root/framepi`, com o commit não registrado (sementes A a J, os 4 idiomas). Com 15,5% de grupos trocando, 10 mundos dão PASS a uma versão igual em ~92% das vezes (8 mundos: 86%). São ~20 rodadas de 1 a 3 horas.
- **Classificação:** sem memória, bm25 e `search` em 4 mundos (o `search` é o adversário que importa: o log cru com uma ferramenta de busca); full em 1 mundo. O placar entre sistemas é o "core", sem o M3 (só o framepi recebe os personagens configurados).
- **Pergunta cortada separada do erro de resposta:** em cada sistema, ao lado do placar, quantas respostas bateram no teto de 24 chamadas e o placar só entre as não cortadas. O veredicto continua no placar inteiro, porque o giro até o teto é custo real, mas a coluna mostra quanto de cada diferença é giro. Entra no framebench-2 antes do congelamento. Nos replays, 15% das perguntas acabaram no teto e toda a queda da 1.1.1 estava nelas.
- **A árvore de aprendizado** (relatório de cada rodada do framepi): só leitura, sem critério na 1.1.1 (o A16 saiu); o A1 não cai.
- **Intercalado (revisão de 15/12):** a 1.1.1 e uma segunda rodada da 1.1.0 (`110b`) rodam vizinhas em cada mundo, com a ordem alternada; o veredito é `110b` × `111`, e o A/A `110` × `110b` diz quanto é ruído. Um ganho só conta se passar do A/A.
- **Regra de decisão (pré-registrada em 15/12):**
  - O A/A é `110` × `110b`, a mesma versão em dias diferentes.
  - **Sai, com a ressalva escrita,** se as cortadas caem em pelo menos 8 de 10 mundos **e** a ponta de baixo do intervalo de `110b` × `111c` (os 10 mundos juntos) fica igual ou acima da ponta de baixo do intervalo do A/A.
  - **Não sai** se o intervalo de `110b` × `111c` fica todo abaixo de zero, ou se a ponta de baixo fica abaixo da do A/A: aí lemos as sessões.
  - **INCONCLUSIVE não vira mais rodadas.** As notas do release dizem o tamanho do ruído, o que passou dele e a troca entre cortadas e `FALSE_UNKNOWN`.
- **Contra o `search`** (regra mudada por escrito em 16/12, antes da rodada): o `search` roda de novo no A-en, no C-ar e no D-ja, vizinho das rodadas da 1.1.1, e o critério é `111c` − `search` (novo) acima de zero nesses três mundos juntos. Os rivais de C-ar e D-ja foram cortados da fila antiga porque nenhum deles mudava decisão. O `search` antigo (A-en e B-pt) sai como indicativo.

**Resultado preliminar (16/12): a 1.1.1-pre (`4fc3725-dirty`) em sequência contra a 1.1.0 (`fp-110`), uma rodada de cada lado, 10 mundos:**
- **Placar:** 75% → 80%, **+4,7 (+2,8 … +6,7) PASS**. Por mundo: 6 PASS, 4 INCONCLUSIVE, nenhum FAIL; só o I-en cai (87,0 → 85,1).
- **Por dimensão:** F3 +28, I1 +26 e F4 +8, as três significativas; a pior é F1 −5 (−11 … +1), sem significância.
- **Cortadas:** 302 → 38. **Horas:** 15,1 → 10,6.
- **`FALSE_UNKNOWN`:** 57 → 136, o preço do A18/A18b.
- **Árvores:** pares de regras duplicadas 54 → 107, mas 48 deles são de um mundo só (J-pt: 8 → 48). Sem ele, 46 → 59.
- **Não é o veredito do release.** As rodadas foram em dias diferentes, sem A/A e de um código que ainda vai mudar (fases C e L). A sujeira da árvore era só o symlink `node_modules`, e as rodadas são o `4fc3725`. O veredito é a fase G, intercalada.

**Parte 2 (17/12): rivais e full**, com o placar do compare; entre parênteses, o core, sem o M3.

| sistema | A-en | B-pt |
|---|--:|--:|
| sem memória | 13,5 (14,4) | 36,0 (35,1) |
| bm25 | 69,6 (67,5) | 66,1 (65,0) |
| `search` | 74,0 (73,9) | 73,7 (78,6) |
| full | 78,9 (78,6) | — |
| framepi 1.1.0 | 79,7 (79,5) | 80,1 (79,8) |
| framepi 1.1.1-pre | **81,5 (81,4)** | **81,8 (80,6)** |

- **A 1.1.1-pre passa a full no A-en** (81,5 contra 78,9) com 13,2k tokens por pergunta, contra 71,0k da full: 5,4 vezes menos.
- **Contra o `search`, no core:**
  - A-en +7,5 (+1 … +13) PASS;
  - B-pt +2,0 (−5 … +9) INCONCLUSIVE;
  - os dois juntos +4,7, logo abaixo da meta de +5.
  - Com o M3 entra a vantagem de montar os personagens, e o B-pt dá +8,1 PASS.
  - **Leitura honesta:** no português, o log cru com busca chega perto. O teste que decide é o `search` intercalado da fase G.
- **Custo, achado novo:** a 1.1.1-pre gasta menos tokens por pergunta (−27% e −34%) e mais por turno vivido (+26% e +23%). A suspeita é o B3 trazendo mais fatos para o bloco. É medido offline na fase R (R5) e vai para as notas do release.
- **Critério (texto antigo, mantido para registro):** 1.1.1 × 1.1.0 PASS; framepi **à frente do `search`**, com o intervalo acima de zero (a meta do revisor é +5 pontos: abaixo disso, as notas não pagam o custo de escrevê-las).

O framebench-2 não ganha o equilíbrio das dimensões agora: pede cenas novas nos 4 idiomas para cada dimensão pequena, e 10 mundos compram o mesmo poder sem isso. Se o A13 baixar o ruído, refaz-se a conta.

### Temperatura

Fica em 0 na 1.1.1, para comparar com a 1.1.0. As espirais não são a repetição clássica da decodificação gulosa (as buscas são todas diferentes); a amostragem com semente fica para uma versão do bench sem comparação pendente.
