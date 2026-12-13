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
| **A16** (novo) | **O save mostra a vizinhança.** No resultado do save, uma linha só quando acontece: regra ou ramo novo que dispara nas mesmas 2+ palavras de outro (`fires with #61`); ramo que não divide nenhuma palavra com o pai; nota nova com a mesma relação e o mesmo primeiro valor de uma ativa (`same as #12 but where=Lisbon`). A escolha entre editar, ramificar e criar é feita no save, e hoje o modelo só vê o que voltou naquele turno. | 10 pares de regras duplicadas, 1 ramo no pai errado, 1 em 8 saves é edição | G3 (contagens do relatório) |
| A9 | Busca vazia repetida diz que é repetida. Já está no código; efeito pequeno (disparou 2 vezes). | achado 1 | já entra |
| A7, A12 | Pequenos ajustes; referência Python congelada. | — | engenharia, sem teste |
| **A17** (novo) | **Escrever como código** (o B15 partido): o `framepi_remember` aceita `f12 = relação(...)` para editar e `del f12` para retirar; o id vira `f12` no bloco e nos resultados; as linhas de editar e retirar do protocolo dão lugar a essas duas. A leitura em Python fica de fora. | G2: escrita certa 42 → 65 de 80, duplicatas 18 → 3, retratação 1 → 16 de 20; leitura −1,9 (inconclusivo) e +1,5 token por nota | G2b, depois G3 |
| B15 | Memória em Python, inteira. A leitura não ganha; só a escrita sobe (A17). | G2 | descartado |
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
| A17 (escrever como código) | principal | G2 ✓ (escrita 42 → 65) e **G2b** | G2b com a IA | ≥ 60 de 80 certas, ≤ 5 duplicatas |
| A16 (save mostra a vizinhança) | principal | **G2c**, depois a árvore no G3 | G2c com a IA | 2ª volta corrige mais; a árvore melhora no G3 |
| A9 | já na main | — | ✓ | — |
| A7, A12 | engenharia | testes unitários | na implementação | — |
| B4 (podar o `branch`) | decisão | — (8 usos em 4 mundos) | na spec | — |
| B1+B2 (dieta) | opcional | **G1c** | **falta eu escrever os textos** | nenhuma dimensão pior |
| B3 (morfologia) | **G4 ✓ medido** | **G4 (offline): 0 → 10 de 13 notas voltam, 0 regressões** | entra na 1.1.1 | a nota volta mais, nenhuma perde — foi cumprido |
| B22 (identificador inteiro) | **G4 ✓ medido: 0 perguntas dos 4 mundos têm identificador no texto** | **não se mede neste bench** (o mesmo motivo do G5a: o mundo sintético não escreve versões, caminhos nem IPs nas perguntas) | **fica opcional, para o uso real** | — |
| B21 (identificadores esquecidos) | opcional | **G5a ✓: 0 de 940 perguntas cobram identificador esquecido** | **fica opcional, para o uso real; o G5b não roda e o framebench-2 não muda** | — |
| B18 (conversa no índice) | opcional | **G1b** (replay) | falta implementar | F2, F3 e A2 sobem; fora do ruído (≥ 4 pontos) ou o G3 decide |

## 4b. Ordem: o mínimo de tempo sem perder precisão

A GPU é o gargalo, com um slot só. Então os testes que rodam sem modelo vão em paralelo com ela, e tudo o que não depende da 1.1.1 roda enquanto eu escrevo a spec e a IA implementa.

1. **Agora, na GPU:** o G1g (o r110 de novo no C-ar e no D-ja, ~2 h). O G1e e o G1f deram FAIL; a parte 1 vale ~1 ponto e fica, e a queda que sobra (−3,4) precisa do G1g para saber se é real.
2. **Agora, só CPU, em paralelo:** o G4 (B3 + B22) e o G5a (B21), numa passada só. **Feitos os dois (13/12): o B3 entra (0 → 10 de 13, 0 regressões); o B22 e o B21 não se medem neste bench (0 perguntas).**
3. **Agora, eu:** os textos do B1+B2, que o G1c precisa.
4. **Logo depois do G1e, na GPU:**
   - o G2b e o G2c (minutos);
   - depois o G1c (3,5 h).

   Com eles fecham as decisões de texto: A17, A16, parte 1 e B1+B2.
5. **Congelar o framebench-2.**
   - Antes do congelamento entra a medida de identificadores plantados, se o G5a disser que vale. Ela precisa estar nos mundos antes de eles serem gerados.
   - Depois, a tag `fb-2.0` e os 10 mundos gerados, sem mexer em mais nada.
6. **Enquanto eu escrevo a spec e a IA implementa, na GPU:** os braços do G3 que não dependem da 1.1.1. São umas 23 rodadas, ~1,5 a 2 dias, que saem do caminho crítico:
   - a 1.1.0 nos 10 mundos;
   - sem memória, bm25 e `search` em 4 mundos;
   - o full em 1 mundo.
7. **Entre essas rodadas, quando ficarem prontos:**
   - o G1b, se o B18 for implementado a tempo; senão o B18 vai para a 1.1.2;
8. **Com a 1.1.1 pronta:** a 1.1.1 nos 10 mundos (~1 dia), o compare, a árvore e o release.

**O que isso economiza:** os braços de base do G3 saem do caminho crítico (~1,5 dia), e os testes offline e os minutos de G2b/G2c não esperam fila. **O que não se corta:**
- 10 mundos no G3;
- 4 mundos por replay;
- um braço por mudança, porque juntar duas mudanças num braço só mistura os efeitos;
- mesmo modelo, mesmo proxy, mesma temperatura e o bench congelado entre a 1.1.0 e a 1.1.1.

**Total:** ~4 dias até o release, contra 5 a 6 em sequência.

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
- **O que o `r111s` já mostra, parcial:** sem o A9, o modelo repete a mesma busca vazia e bate no teto: 11 cortadas em 48 respostas. O A9 parece ajudar, não atrapalhar.

**Resultado do G1h (13/12, 00:53): a queda não é real e o critério está errado.** (`g1h-resultado.md`)

| mundo | 1.1.0 | 1.1.0 repetida | base | base repetida |
|---|--:|--:|--:|--:|
| C-ar | 67 | **69** | **60** | **69** |
| D-ja | 71 | **71** | 65 | — |

- **O mesmo código da base fez 60% e 69% no C-ar** (`r111q` × `r111q2`: +8,9, 95% +3,6 … +14,1, PASS). O `r111q` foi uma tiragem baixa; o ruído de uma repetição é de **±9 pontos** no mundo que acusou a queda.
- O r110 repetiu quase igual (67 → 69, +2,2, INCONCLUSIVE): a referência não estava alta.
- **Com duas rondas de cada lado** (`bench/runner/mean-compare.py`): 68% → 65%, **−3,6 (95% −7,7 … +0,7) → INCONCLUSIVE**.
- **As perdas estáveis são duas perguntas** (`bench/runner/stable-losses.py`): `F3.035@end` e `T2.111@end`, ambas `FORMAT` com `capped: calls` — estouraram as 24 chamadas. 51 de 234 perguntas mudam entre duas rondas do mesmo código.
- O A9, acabado (`r111s`, 235/235): `r111q` × `r111s` = **60% → 65% (+4,9, −1,5 … +11,3, PASS)**, cortadas **53 → 43**; **sem as cortadas 84% → 85%**. Não é memória, é giro: o aviso muda quem gasta as 24 chamadas. O que ele traz é o que prometia — ~7 perguntas a menos a espiralar no vazio — e não pontos. Fica dentro; o critério que o media (as perguntas paradas no teto a cair) não se cumpre nem se quebra.
- **Consequência para o G1c:** `≥ +4,5` medido numa ronda de cada lado não é julgamento possível — o ruído duma repetição (±9 no C-ar, ±5 no D-ja) é maior que a margem de 3 pontos. Ou o critério compara **médias de duas rondas**, o que o `mean-compare.py` já faz, ou baixa-se o número e diz-se que é direcção, não medida.
- O que se moveu de forma consistente é o **tecto de 24 chamadas**: cortadas 19→23% no C-ar, 18→22% no D-ja. É a única coisa que aparece dos dois lados repetidos, e é onde o framebench-2 ganha uma coluna.



### G1b — O B18 no replay (~3,5 h, depois do G1e e com o B18 implementado)

Sobre a branch do G1f (`111-q`): antes das perguntas, o framepi importa as falas da rodada e o recall passa a trazer os trechos que as notas não cobrem. A comparação é `framepi-r111q` contra `framepi-r111q+B18`, os 4 mundos. **Critério:** F2, F3 e A2 sobem; nenhuma dimensão cai; os tokens por pergunta não sobem mais que 10%. O resultado é diagnóstico com a régua do ruído de replay (±2,5 pontos): um ganho abaixo de uns 4 pontos não se separa do ruído e fica para o G3 decidir.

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

### G2c — O A16 antes do G3 (minutos, sem agente)

O harness de escrita do G2, em duas voltas. 40 casos (20 de nota, 20 de regra; metade en, metade pt), todos com a sintaxe do A17. A memória tem uma nota ou regra que **não** aparece no bloco: uma nota que a mensagem nova atualiza, ou uma regra que já cobre a lição nova. Volta 1: o modelo salva. O framepi responde: no braço A16, com a linha de vizinhança (`same as f12 but where=Lisbon`, `fires with f61 (gateway, publish)`); no controle, só "saved". Volta 2: a próxima chamada do modelo. **Conta:** quantas duplicatas ficam ativas no fim, e quantas o modelo resolve (edita, retira, junta, vira ramo). **Critério:** o braço A16 deixa bem menos duplicatas que o controle, sem apagar o que não devia.

### G4 — Morfologia, offline (minutos, sem modelo)

O B3 (morfologia nos fatos e na busca; hoje só os gatilhos têm) e o árabe (−67% com outra forma da palavra, contra 0 a 17% nos outros idiomas). Para cada pergunta de "outra forma da palavra" dos 4 mundos da calibração: a nota com a resposta na memória final, e se a busca do framepi com a palavra na forma da pergunta acha essa nota (entre as 12 primeiras) hoje, e com o casamento por afixos dos gatilhos (o do A8) ligado também para os fatos. **Decide:** se o B3 entra na 1.1.1, e se o árabe precisa de algo que afixo não resolve (as formas derivam da raiz por padrões internos). **Na mesma passada, o B22:** as perguntas com um átomo no texto (versão, caminho, endereço); a nota da resposta volta entre as 12 primeiras com e sem os átomos no índice, e nenhuma pergunta sem átomo perde a dela.

**Resultado do G4 (13/12, `g4.md`):**

| | |
|---|--:|
| perguntas de forma nos 4 mundos | 24 |
| a resposta não está na memória final (o nome aceite não aparece em nenhuma nota) | 11 |
| **medíveis** | **13** |
| a nota volta entre as 12 primeiras **hoje**, com a pergunta de forma | **0** |
| **com os afixos dos gatilhos ligados também para os fatos (B3)** | **10** |
| a gémea `plain` (as palavras com que o facto foi dito), no mesmo ranking | 13 |
| regressões | 0 |

Ficam de fora 3: duas de composto inglês (*songwriter* / *construtor de retrato*) e uma árabe (معلّم رقص),
onde as formas saem da raiz por padrões internos e o `learn.ts` aprende afixos vistos no vocabulário,
não raízes. **O B3 entra.** Medido com o `wordHits` e o `Index.byKind` da extensão, não com um casamento
reimplementado: `tools/g4-morph.ts`, `bench/runner/g4-atoms.py`, `bench/runner/g4-report.py`.

**Implementado na branch `b3-affix-facts` (`8637a70`):** `Index.expandFacts` — os mesmos afixos, pedidos a `fts_vocab` em vez dos gatilhos, ligados nas duas passadas onde o recall pontua fatos e experiências; regras ficam como estão. 116/116 testes, `tsc --noEmit` limpo, e o G4 re-medido com a função que entra dá o mesmo: 13 medíveis, 0 hoje, 10 com ela. Falta a outra metade do critério, que é um replay: a penalidade de morfologia do F4 cair e o bloco não crescer.

**O replay do B3 (13/12, B-pt, `framepi-r111b3`, `g1b3-B-pt.md` e `g1b3-f4-B-pt.md`):** overall **72% → 72% (+0,1, 95% −3,8 … +4,1, INCONCLUSIVE)**, cortadas pelo tecto **17 → 13**, e **5 das 6 perguntas de forma já estavam certas sem o B3** — a resposta tinha chegado por outro caminho. Mudou 1 de 6, para pior, o que vale 16 pontos de penalidade e é o que uma ronda se move a si mesma. **O replay não mostra o ganho do B3; mostra que ele não fez mal.** O ganho é o que a porta offline mediu (0 → 10 de 13 notas de forma alcançadas pelo índice, 0 regressões), e a razão de o replay não o ver é estrutural: responder certo não exige que a busca ache a nota.

**E o B22 não se mede aqui:** 0 perguntas, nos 4 mundos, têm um identificador no texto (a regra é a do
`atoms.py`). É o mesmo motivo do G5a — as versões, caminhos e IPs ficam na conversa, não nas perguntas —
e o mesmo destino: **opcional, para o uso real**.

### G1c — B1 e B2, a dieta do protocolo (~3,5 h, replay)

A dieta do protocolo e das descrições, sem repetir o protocolo dentro das ferramentas. Pela regra de mexer no texto fixo uma vez por release, ela sai junto com o A17, então os textos são escritos em cima dele, e as duas regras de busca ficam (G1e). É um replay como o G1e, na branch do G1f (`111-q`) com os textos novos, comparado com o `framepi-r111q`. **Critério:** texto fixo menor e nenhuma dimensão pior (Holm).

### G3 — Passada de release (framebench-2, com a 1.1.1 completa)

- **Versão contra versão:** framepi 1.1.0 × 1.1.1 em **10 mundos** (sementes A a J, os 4 idiomas). Com 15,5% de grupos trocando, 10 mundos dão PASS a uma versão igual em ~92% das vezes (8 mundos: 86%). São ~20 rodadas de 1 a 3 horas.
- **Classificação:** sem memória, bm25 e `search` em 4 mundos (o `search` é o adversário que importa: o log cru com uma ferramenta de busca); full em 1 mundo. O placar entre sistemas é o "core", sem o M3 (só o framepi recebe os personagens configurados).
- **Pergunta cortada separada do erro de resposta: ✓ feito (13/12, `bench/framebench/report.py` + check no `selftest`).** Em cada relatório, `compare` e tabela de sistemas sai o número de perguntas que bateram no teto de 24 chamadas e **o mesmo placar sem elas**; o veredicto continua no placar inteiro, porque o giro até o teto é custo real. Medido nos replays da 1.1.1: **17 a 23% das perguntas cortadas, placar sem elas 84 a 90%**, e o **−5,9 (FAIL) do D-ja entre a 1.1.0 repetida e a base passou a +1** sem as cortadas — a queda que sobra é giro, não memória. O ruído também é em parte giro: a repetição da base no C-ar cai de +8,9 para +4.
- **A árvore de aprendizado** (relatório de cada rodada do framepi): pares de regras duplicadas e ramos fora do pai caem, a razão edições/novas sobe, o A1 não cai (é o A16).
- **Critério:** 1.1.1 × 1.1.0 PASS; framepi **à frente do `search`**, com o intervalo acima de zero (a meta do revisor é +5 pontos: abaixo disso, as notas não pagam o custo de escrevê-las).

O framebench-2 não ganha o equilíbrio das dimensões agora: pede cenas novas nos 4 idiomas para cada dimensão pequena, e 10 mundos compram o mesmo poder sem isso. Se o A13 baixar o ruído, refaz-se a conta.

### Temperatura

Fica em 0 na 1.1.1, para comparar com a 1.1.0. As espirais não são a repetição clássica da decodificação gulosa (as buscas são todas diferentes); a amostragem com semente fica para uma versão do bench sem comparação pendente.
