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
| **A13** (fora da 1.1.1) | **Evidência no lugar das regras de busca.** Perdeu duas vezes no replay: G1 −5,1 (−8,2 … −1,9), G1d com a revisão −4,5 (−7,7 … −1,1). A revisão tirou o que o diagnóstico apontou (nenhuma linha `matches:`, perguntas com data 231→193, chamadas por pergunta 6,5→6,0) e as cortadas não desceram (160 → 160). O diagnóstico achou defeitos reais, mas não a causa da queda. Sai inteiro; só a parte 1 (tirar as duas regras) volta, no G1e. **O G1e mediu: −4,5 (FAIL), e o braço sem a máquina do A13 marca o mesmo que a candidata completa — a queda está no tronco depois da 1.1.0, não no A13.** | calibração, G1, G1d, G1e | G1e medido |
| **A15** (novo) | **Save leniente.** ~95% dos 248 saves recusados são sintaxe da nossa notação: valor com `( [ =` ou aspas sem aspas em volta (65), papel repetido (63), texto depois do frame (25), nome de relação faltando (24), `)` faltando (17). Em vez de recusar, o parser aceita o que tem leitura única (põe as aspas, junta papel repetido numa lista) e diz o que fez. | 12% dos frames recusados | teste offline: reler os 248 frames recusados do `framepi-calls.jsonl` com o parser novo; entra se aceitar a maioria sem mudar o sentido de nenhum |
| **A16** (novo) | **O save mostra a vizinhança.** No resultado do save, uma linha só quando acontece: regra ou ramo novo que dispara nas mesmas 2+ palavras de outro (`fires with #61`); ramo que não divide nenhuma palavra com o pai; nota nova com a mesma relação e o mesmo primeiro valor de uma ativa (`same as #12 but where=Lisbon`). A escolha entre editar, ramificar e criar é feita no save, e hoje o modelo só vê o que voltou naquele turno. | 10 pares de regras duplicadas, 1 ramo no pai errado, 1 em 8 saves é edição | G3 (contagens do relatório) |
| A9 | Busca vazia repetida diz que é repetida. Já está no código; efeito pequeno (disparou 2 vezes). | achado 1 | já entra |
| A7, A12 | Pequenos ajustes; referência Python congelada. | — | engenharia, sem teste |
| **A17** (novo) | **Escrever como código** (o B15 partido): o `framepi_remember` aceita `f12 = relação(...)` para editar e `del f12` para retirar; o id vira `f12` no bloco e nos resultados; as linhas de editar e retirar do protocolo dão lugar a essas duas. A leitura em Python fica de fora. | G2: escrita certa 42 → 65 de 80, duplicatas 18 → 3, retratação 1 → 16 de 20; leitura −1,9 (inconclusivo) e +1,5 token por nota | G2b, depois G3 |
| B15 | Memória em Python, inteira. A leitura não ganha; só a escrita sobe (A17). | G2 | descartado |
| B16 | Busca por padrão: 1,3% das buscas; contar e listar ficam com o conjunto fechado do A13. | achado 4 | fechado |
| B17 | O bloco como resultado de uma busca. | — | depois da 1.1.1 |
| **B18** | **A conversa no mesmo índice das notas.** Voltou com a revisão independente: o rival justo tem o log cru com busca, e o framepi o joga fora; com as falas no índice, o framepi tem tudo o que o `search` tem, mais as notas. O ponteiro é o id da entrada do Pi, que o trail já usa; os identificadores vêm do B22. Leva junto o check `full`: o que a compactação tira do contexto continua buscável. **Opcional da 1.1.1.** | revisão; pi-vcc | G1b, depois G3 |
| **B21** | **Identificadores que ficaram de fora** (do pi-vcc), **no lugar do check `long`**: a instrução "long work and nothing saved: any decision...?" vira evidência, os átomos do B22 que o usuário e o modelo disseram ou usaram no pedido e que nenhuma nota tem (`not in memory: 1.1.1 · /srv/app/memory.py`); sem nada faltando, nada aparece. O modelo decide se salva. **Opcional da 1.1.1**, depende do B22. | pi-vcc | medida nova do framebench (identificadores plantados que estão na memória no fim), no G3; o "nunca salvo" não sobe |
| **B22** | **Identificadores inteiros no tokenizador.** Hoje `1.1.1` e `1.1.0` somem do índice e `/srv/app/memory.py` vira `srv app memory py`. Uma regra por classe de caractere, sem idioma, guarda o trecho inteiro como mais um token. Substitui a tabela de identificadores do B18 e as réguas do pi-vcc. Muda o `ref104.py` e reconstrói o índice a partir do log. **Opcional da 1.1.1**, base do B18 e do B21. | pi-vcc; protótipo | G4 |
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

### G1d — O replay da revisão do A13 — feito: FAIL

`framepi-r111r` (a candidata com o `a13-rev.diff`) contra o `framepi-r110`: 72% → 67%, **−4,5 (95% −7,7 … −1,1)**. Contra a candidata do G1: +0,6. Por mundo: A-en −4, B-pt −3, C-ar −3, D-ja −9. Cortadas 160 (r110: 112), `FALSE_UNKNOWN` 34 (22), perguntas com data 193 (146). **O A13 sai da 1.1.1.**

Duas leituras para guardar:
- **O ruído do replay é maior do que o intervalo diz.** O mesmo código duas vezes deu −2,5 (−6,0 … +0,8), e o número de cortadas mexe ±13 por mundo. O intervalo do bootstrap só mede a amostra de perguntas, não a variação de uma corrida para outra. Um replay não separa efeitos menores que uns 4 pontos: não vale testar as peças do A13 uma a uma.
- **`FORMAT` é o teto de chamadas, não o embrulho da resposta.** No G1, as 69 perdas `FORMAT` eram todas perguntas cortadas: o modelo não chegou a escrever a linha `ANSWER:`.

### G1e — A parte 1 do A13 sozinha (~3,5 h)

A main com o A15 e com a parte 1 do A13: as duas frases de regra de busca saem do PROTOCOL e da descrição do recall, e nada mais muda (sem linha de cobertura, sem conjunto fechado, sem datas, dicas e ⚠ como na 1.1.0). `framepi-r111p` contra o `framepi-r110`, os 4 mundos. **Critério:** o intervalo passa por zero ou fica acima. Um empate basta: é texto a menos no protocolo. O A15 quase não é exercido num replay, porque o modelo quase não salva nas perguntas; quem o mede é o G3.

- **Medido (11/12, `g1e-resultado.md`):** r110 → r111p 72% → 67%, **−4,5 (95% −7,6 … −1,2) → FAIL**; contra a r111r **+0,0 (−2,9 … +2,9)**, neutro. As duas regras saíram do texto e vê-se (zero `matches:`, zero `(all `, `nothing.` 465 → 629) e o giro subiu (cortadas 112 → 162, chamadas por pergunta 5,3 → 6,3). O A15 apareceu 4 vezes em 940 respostas. **O braço não tem a máquina do A13 no recall nem o A17/A18/A19/A20 e marca o mesmo que a candidata completa**: os 4,5 pontos não são do A13 — são do tronco depois da etiqueta 1.1.0. Em `src/` a `111-p` são quatro commits sobre a 1.1.0, e os dois com comportamento são o **A9** (`930f387`: I1 −21, buscas por data 146 → 206) e o **radical japonês** (`171874c`: D-ja −10, C-ar −4, os dois mundos com morfologia). Segue-se um bissect do tronco no mesmo replay: `111-s` sem o A9, `111-u` sem o radical.

### G1b — O mesmo replay com o B18

Depois do G1d, na mesma branch: o framepi importa as falas da rodada antes das perguntas, e o recall traz os trechos onde as notas não cobrem. Compare com o `framepi-r111` (o A13 sozinho). **Critério:** F2, F3 e A2 sobem, nenhuma dimensão cai, e os tokens por pergunta não sobem mais que 10%.

**Critério:** cortes de 120 para no máximo 30; I1 e I4 sobem; as abstenções erradas (FALSE_UNKNOWN) não sobem e o F4 não cai; geral pelo menos +3 pontos com o intervalo de 95% acima de zero; nenhuma dimensão pior (Holm); tokens por pergunta caem. Se uma dimensão cair, as partes do A13 são separadas e testadas uma a uma.

### G2 — Portão do B15 (feito)

- **Leitura** (225 perguntas do fim × 4 mundos, a memória inteira na frente): 72% → 70% (−1,9; 95%: −5,1 … +1,2), INCONCLUSIVE; +1,3 a +1,7 token por nota.
- **Escrita** (80 casos por braço, chamada de ferramenta real): certas 42 → 65, duplicatas 18 → 3, não parseia 4 → 0; retratação 1 → 16 de 20.
- **Decisão:** a escrita sobe como A17; a leitura em Python fica de fora.

### G2b — A escrita do A17 (minutos, sem agente)

O mesmo teste de escrita do G2, com um terceiro braço: o bloco de hoje com os ids escritos `f12`, e o protocolo de hoje com as linhas de editar e retirar trocadas por `f12 = relação(...)` e `del f12`. **Critério:** perto do braço Python (certas ≥ 60 de 80, duplicatas ≤ 5) e nenhuma saída que não parseia a mais que hoje.

### G2c — O A16 antes do G3 (minutos, sem agente)

O harness de escrita do G2, em duas voltas. 40 casos (20 de nota, 20 de regra; metade en, metade pt), todos com a sintaxe do A17. A memória tem uma nota ou regra que **não** aparece no bloco: uma nota que a mensagem nova atualiza, ou uma regra que já cobre a lição nova. Volta 1: o modelo salva. O framepi responde: no braço A16, com a linha de vizinhança (`same as f12 but where=Lisbon`, `fires with f61 (gateway, publish)`); no controle, só "saved". Volta 2: a próxima chamada do modelo. **Conta:** quantas duplicatas ficam ativas no fim, e quantas o modelo resolve (edita, retira, junta, vira ramo). **Critério:** o braço A16 deixa bem menos duplicatas que o controle, sem apagar o que não devia.

### G4 — Morfologia, offline (minutos, sem modelo)

O B3 (morfologia nos fatos e na busca; hoje só os gatilhos têm) e o árabe (−67% com outra forma da palavra, contra 0 a 17% nos outros idiomas). Para cada pergunta de "outra forma da palavra" dos 4 mundos da calibração: a nota com a resposta na memória final, e se a busca do framepi com a palavra na forma da pergunta acha essa nota (entre as 12 primeiras) hoje, e com o casamento por afixos dos gatilhos (o do A8) ligado também para os fatos. **Decide:** se o B3 entra na 1.1.1, e se o árabe precisa de algo que afixo não resolve (as formas derivam da raiz por padrões internos). **Na mesma passada, o B22:** as perguntas com um átomo no texto (versão, caminho, endereço); a nota da resposta volta entre as 12 primeiras com e sem os átomos no índice, e nenhuma pergunta sem átomo perde a dela.

### G1c — B1 e B2 (depois do G1; ~4 h, replay)

A dieta do protocolo e das descrições (sem repetir o protocolo nas ferramentas). Pela regra de mudar o texto fixo uma vez por release, sai junto com o A13 e o A17, então precisa de teste antes. Os textos saem da spec da 1.1.1; o teste é um replay como o G1, com a branch do A13 mais os textos novos, comparado com o `framepi-r111`. **Critério:** texto fixo menor e nenhuma dimensão pior.

### G3 — Passada de release (framebench-2, com a 1.1.1 completa)

- **Versão contra versão:** framepi 1.1.0 × 1.1.1 em **10 mundos** (sementes A a J, os 4 idiomas). Com 15,5% de grupos trocando, 10 mundos dão PASS a uma versão igual em ~92% das vezes (8 mundos: 86%). São ~20 rodadas de 1 a 3 horas.
- **Classificação:** sem memória, bm25 e `search` em 4 mundos (o `search` é o adversário que importa: o log cru com uma ferramenta de busca); full em 1 mundo. O placar entre sistemas é o "core", sem o M3 (só o framepi recebe os personagens configurados).
- **A árvore de aprendizado** (relatório de cada rodada do framepi): pares de regras duplicadas e ramos fora do pai caem, a razão edições/novas sobe, o A1 não cai (é o A16).
- **Critério:** 1.1.1 × 1.1.0 PASS; framepi **à frente do `search`**, com o intervalo acima de zero (a meta do revisor é +5 pontos: abaixo disso, as notas não pagam o custo de escrevê-las).

O framebench-2 não ganha o equilíbrio das dimensões agora: pede cenas novas nos 4 idiomas para cada dimensão pequena, e 10 mundos compram o mesmo poder sem isso. Se o A13 baixar o ruído, refaz-se a conta.

### Temperatura

Fica em 0 na 1.1.1, para comparar com a 1.1.0. As espirais não são a repetição clássica da decodificação gulosa (as buscas são todas diferentes); a amostragem com semente fica para uma versão do bench sem comparação pendente.
