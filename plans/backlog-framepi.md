# framepi — backlog

> **Roteiro depois da 1.1.1 (15/12):**
> - **1.1.2:** escrita (B15 inteiro, a cabeça), `/framepi dream` (o sono, ex-B7), comandos do usuário sobre o que já existe (`find`, `show`, `tree`, `retire`, `undo`), medidor de uso (ex-A4) e, se ganhar offline, o log no índice (B18). Ver `backlog-1.1.2.md`.
> - **1.1.3:** modo empresa + exportar, importar e privar, com mundos multiusuário no framebench. Ver `backlog-1.1.3-empresa.md`.
> - **1.1.1 (antes do G3):** a limpeza P1–P5 da auditoria de código entra já, protegida por transcrições-ouro (`plano-1.1.1-final.md`, fases R e L). Se o estado explícito (L5) não fechar em 1 dia, ele vai para a 1.1.4.
> - **1.1.4:** QA geral, simplificação, tirar o que não paga. A auditoria do código da 1.1.3 sai do auditor estilo Linus (prompt em `review/linus-prompt.md`, rodado pela primeira vez na 1.1.1 em 15/12, como referência). Da auditoria de 15/12, o que não couber na 1.1.1 fica para a 1.1.4; a referência é o plano P1–P5 (`review/linus/auditoria-codigo.md`, seção 7):
>   - estado explícito em vez dos 17 campos do `Ledger`;
>   - quebrar o ciclo Memory/Recall;
>   - SQL só no ledger;
>   - morto e duplicado fora;
>   - comentários em inglês, sem código de item;
>   - a referência Python numa tag;
>   - o diário de experimento fora do repo.
>
>   Estimativa: `src` −21%, texto versionado −39%, comportamento igual.
> - **Fora:** embeddings em qualquer forma.


Base: `main` em `930f387` (A8 e A9 já no `main`, como Unreleased 1.1.1), npm `1.1.0`. Sugestão: commitar como `docs/BACKLOG.md` e manter vivo (item feito sai daqui e vai para o CHANGELOG).

**Estado (15/12):** a 1.1.1 está congelando (A15, B3, A18 com a contagem por ato de trabalho, A18b, A7, A12); o G3 decide o release. O roteiro está no topo e no `goal.md`.

**Calibração 1.1.0** (framebench-1, 4 mundos): framepi 71%, bm25 68%, full 78%, sem memória 12%. Ganha do sem memória por +59; empata com o bm25 (+3; 95%: −1,5 … +8) gastando 2,5× mais tokens por pergunta; perde do full por 7 (F2 e F3). A maior perda é a espiral de busca (A13): 13% das perguntas batem no teto. Detalhes no `goal.md`.

## Regras que valem para tudo aqui

1. **A spec anda na frente.** A versão da spec é a versão do pacote. A spec 1.1.1 é escrita antes do código 1.1.1, e o `main` a implementa.
2. **O overhead do modelo nunca cresce.** Toda mudança deixa o que o modelo lê igual ou menor, e a qualidade igual ou maior. O overhead tem três partes, medidas somadas por sessão:
   - fixo: protocolo + descrições das ferramentas, ≈ 880 tokens por pedido;
   - por pedido: o bloco `<framepi>`;
   - por resposta: as dicas e os checks.
3. **Mudança de protocolo custa o cache de todo mundo uma vez.** Todas as que passarem no teste saem juntas numa release só.
4. **Numeração estável.** Os § e os D da spec não mudam de número entre versões, porque os comentários do código citam esses números.
5. **Sem mecanismo novo sem um caso que falha.** E todo mecanismo novo diz qual existente ele substitui.

---

## A. Concreto para a 1.1.1

Nada aqui muda o protocolo. O que o modelo lê só muda no A9, e para menos: uma resposta diferente no lugar de uma que hoje se repete milhares de vezes.

### A1 — Spec 1.1.1, consolidada

A spec cresceu a cada versão (48k → 89k caracteres) porque cada uma empilhou a anterior. A 1.1.1 descreve o estado atual, e a história vai para as notas e para o CHANGELOG.

- **Absorve o que o `main` já faz e a spec 1.04 não diz:**
  - a árvore mora num contexto só, e só a raiz se move (F1);
  - a linha "now known to" (F4);
  - a origem decide o que é direto (§4.1);
  - os comandos `context`/`contexts`/`move` e os nomes reservados (§7.8);
  - o `config.json` (§7.8);
  - o aviso de banco esquecido com o banco novo vazio (§3.7).
- **Registra duas decisões:**
  - D51 explícita: nada a fazer pelo declínio de frames no fim de conversas longas, porque o Pi reinicia o contexto por sessão e o check `full` cobre a compactação;
  - **D52 nova:** a regra do overhead, com a definição das três parcelas e o medidor do A2.
- **Corrige o que está velho:**
  - o "port layout" de §1 cita arquivos que não existem (`word_index`, `learning`);
  - "checkpoint" na tabela de mecanismos;
  - o bloco "compared with 1.03".
- **O protocolo continua idêntico byte a byte.** A spec diz "inalterado desde 1.04".
- **Nomes de arquivo sem versão,** para os links não quebrarem a cada release:

  | Hoje | Passa a ser |
  |---|---|
  | `docs/spec-1.04.md` | `docs/spec.md` (versão no título) |
  | `docs/protocol-1.04.txt` | `docs/protocol.txt` |
  | `reference/ref104.py`, `testes104.py` | `reference/ref.py`, `testes.py` (versão no cabeçalho) |
  | `docs/note-1.04.md` e a spec antiga | `docs/history/` |

  Atualizar README, AGENTS, testes, oráculo e workflow. Isso é decisão do dono: se preferir nomes com versão, fica `spec-1.1.1.md` etc.
- **Meta:** menor que os 89k da 1.04.

### A2 — Medidor de overhead por sessão (implementa a D52)

`tools/overhead.ts` passa sessões roteirizadas fixas pela extensão (o harness do `test/extension.test.ts` já faz isso) e conta tokens com o estimador do Pi, separados em fixo, blocos e respostas.

- Baseline commitada em `test/fixtures/overhead.json`.
- O CI falha se qualquer parcela crescer sem a baseline ser atualizada no mesmo commit, com o motivo na mensagem.
- Roteiros mínimos:
  - uma sessão de código com falha e conserto;
  - uma de fatos;
  - a cena de RP com contextos.

### A3 — Guarda contra código desligado

No CI: `knip --production --include classMembers,files`. Allowlist com os três auxiliares de teste que existem hoje: `Index.triggerOf`, `Ledger.externalNow` e `Ledger.applyOp`, marcados no código como de teste.

Medido nesta auditoria:
- no commit `4cb61d0` ele aponta 12 métodos sem consumidor, entre eles `rulesOnError`, `dropInUse`, `move` e `setContext`, exatamente os comportamentos da spec que estavam desligados;
- no `main` atual aponta só os três auxiliares.

A lista de *exports* não usados fica de fora: são 30, quase todos exportados para os testes, e só fariam ruído.

### A4 — Medidor de uso real

Pré-requisito de quase todo o bloco B.

`tools/usage.ts` é offline e só leitura. Lê as sessões do Pi (`~/.pi/agent/sessions/**/*.jsonl`, ou o `sessionDir` configurado) e o banco do framepi, e imprime só agregados. Por mecanismo "em prova" (§11.5), conta quantas vezes apareceu e quantas foi seguido:

| Mecanismo | "Seguido" = |
|---|---|
| hint de gatilho (HEAL) | o mesmo `#n` editado no mesmo run ou sessão |
| hint de alias | `alias(parent=#n)` gravado |
| review | edição ou ramo do `#n` |
| `check: use` | `result`/`branch` com `parent=#n` |
| `check: lesson` | regra gravada |
| memória de erro | a regra mostrada é a próxima seguida (o comando seguinte casa os passos) |
| `pattern` | regra com `based_on` |
| rodapé "almost matches" | quantas vezes disparou |
| HEAL repetido | mesmo `#n` mais de uma vez no run |

Também mede:
- frames por pedido ao longo de sessões longas (para a D51);
- `⚠` achados por busca e depois confirmados;
- buscas por `#n` que o bloco não trouxe (o insumo do sono, B7);
- o tempo do `evoke` (p95).

Os limiares de cada linha já estão na §11.5.

### A5 — Um encanamento, mesmo comportamento

Refactor sem mudança de saída. Prova: `difffuzz` com 0 divergência e todos os testes da referência passando.

- **Um detector "achado, mas não voltaria sozinho"** com o gesto escolhido pelo tipo: regra → editar o gatilho; fato → alias. Ele é chamado nos três pontos de hoje: `recall`, `remember` e o check `missed`. Mesmos textos e mesma repetição de hoje.
- **Um filtro de palavras** para `byPeriod`, `asOf` e o conjunto da contagem no `evoke`, hoje escritos à mão três vezes. Token exato, como hoje. A morfologia é o B3.

### A6 — AGENTS.md: o mapa por tarefa

Acrescentar as seis tarefas e o arquivo onde cada uma vive:
- T1 ledger e visibilidade;
- T2 escrita;
- T3 recuperação: um matcher, várias estratégias;
- T4 ciclo de aprendizado;
- T5 fronteira de confiança;
- T6 camada Pi.

E a regra 5 deste backlog. O mapa evita que uma IA crie um segundo mecanismo para uma tarefa que já tem um.

### A7 — Pequenos

- Comparar rótulos de contexto sem diferenciar maiúsculas. Hoje `THIS`, `G` e `P:abc` passam como rótulo, e "Maria" e "maria" viram dois contextos.
- `held:<key>` sai de `details.hashes` e vai para `details.held`.
- **"limit per run (24)" lista os frames que não foram salvos,** como a mensagem do limite por chamada já faz. Hoje o modelo não sabe o que perdeu.
- **As mensagens de limite usam `C.perCall` e `C.perRun`** em vez de "8" e "24" escritos à mão; se a config mudar, a mensagem não mente.

### A8 — Morfologia do japonês nos gatilhos (feito: no `main`)

**O problema.** Um gatilho japonês conjugado nunca casava: 書く não achava 書いた. Numa escrita sem espaço, a palavra só era achada quando todos os seus pares de letras estavam no pedido, e a conjugação muda justamente o kana do fim.

**Como fica** (o jeito mais barato que resolve):
- Uma palavra japonesa é um radical (kanji ou katakana) seguido de kana (a terminação, ou uma partícula). Um gatilho de frase se divide onde o kana dá lugar a kanji ou katakana: 寿司を食べる vira 寿司を + 食べる, e cada pedaço precisa casar.
- Um pedaço casa quando os pares do radical estão no pedido e o último kanji do radical aparece lá seguido de um kana que:
  - é o mesmo do gatilho (食べる/食べた: べ nos dois);
  - ou qualquer um, se o radical tem 2 kanji ou mais, que já é específico o bastante (勉強する/勉強しました);
  - ou forma com o kana do gatilho um par que a memória aprendeu (く/い, る/た, む/ん).
- **O aprendizado vem do que a memória já tem.** Os pares de letras do índice (`fts_vocab`) já guardam cada kanji junto do kana que veio depois dele. Dois kana vistos depois do mesmo kanji, em 2 kanji ou mais (`kanaPairs: 2`), são conjugação; vistos depois de um só, acaso (生き/生ま). É aprendido junto com os sufixos, no mesmo reaprendizado, sem lista nenhuma da língua.
- **Só acrescenta.** Roda apenas quando a regra antiga falhou, e só em palavra que mistura kanji ou katakana com hiragana. Chinês, tailandês e as escritas com espaço seguem pelo caminho antigo, intocado.
- **Custo zero no que o modelo lê.** Tokenizador, índice e protocolo não mudam; não precisa reindexar.

Fica com o LLM: 行った, que é o passado de "ir" e de "realizar". É ambíguo até para quem lê.

**Feito e conferido aqui**, num patch sobre `5cc1f5e` com 9 arquivos:
- **referência (`ref104.py`):** `learn_kana`, `kana_hit` e o ramo novo em `word_hits`; `same_word` passa a ler só os 4 primeiros campos do que foi aprendido;
- **TS (`learn.ts`, `config.ts`, `index.ts`):** o mesmo, com o campo novo `J` em `Known`;
- **`tools/oracle.py`:** casos japoneses na fixture `index-golden`, com a memória que aprendeu e com a memória fria;
- **testes:**
  - `testes104.py`: 129/129 (TN13j novo; TN4 com o campo novo);
  - `npm test`: 106/106 (teste japonês novo);
  - as fixtures do fuzz saem idênticas, então nada que casava deixou de casar;
- **CHANGELOG:** entrada em "Unreleased (1.1.1)";
- **achado no caminho:** na referência, `unspaced()` usa `ord()`, que quebra numa unidade com marca (em devanágari, letra + sinal de vogal). O patch corrige (`u[0][0]`); o TS não tinha o problema.

**Como aplicar:**
1. `git apply a8-japones.diff`, depois `npm test` e `python3 reference/testes104.py`.
2. Se regenerar as fixtures com `tools/oracle.py`, só a `index-golden` muda de conteúdo. As outras podem mudar de bytes (versão do zlib) ou do campo `unicode` (versão do Python); confira decodificando e descarte essas.

**Texto para a spec 1.1.1, §3.4:**

> Japanese conjugates in the kana after a kanji stem. A word of kanji or katakana followed by kana is matched piece by piece (a piece ends where kana gives way to kanji or katakana): the pairs of the stem must be in the request, and the stem's last kanji must be followed there by the word's own kana, by any kana when the stem has two kanji or more, or by one the memory learned to alternate with it. The memory learns those alternations from its own pairs of letters: two kana seen after the same kanji, after `kanaPairs` (2) kanji or more, are a conjugation. Only words the older rule missed are tried, so nothing that matched stops matching.

**Medido por:** framebench D-ja. O A1 mede as tarefas em japonês, que é onde os gatilhos casam. O F4 `forms` mede fatos, que o índice por pares de letras já ajuda a achar.

### A9 — O recall avisa quando a busca se repete (feito: `930f387`; em prova)

**O problema.** Foi achado na calibração do framebench (A-en, framepi 1.1.0, modelo local, temperatura 0):
- numa pergunta cuja resposta nunca foi gravada (o certo é "não sei"), o modelo chamou `framepi_recall` com a mesma consulta, idêntica byte a byte, 5 095 vezes em cerca de 6 h;
- quatro perguntas assim levaram 10,9 das 11,2 h gastas em perguntas, quando a mediana de uma pergunta é 3,5 s;
- três delas formavam um grupo de pares mínimos (F3.045–047), que caiu inteiro;
- com o teto de chamadas a 86, 95 perguntas passaram de 24 chamadas, e 76 delas terminaram sem resposta.

**A causa.** O protocolo diz "nothing: once more in other words", e o `framepi_recall` responde só `nothing.` (`recall.ts`: 130/193/244/286), sem saber que aquela busca já foi feita no pedido. Como a chamada e a resposta são idênticas às anteriores, o contexto chega a um ponto fixo, e com decodificação gulosa o modelo repete para sempre. Não é o modelo obedecendo ao "mais uma vez": ele nem troca as palavras.

**Como fica.** A ferramenta mostra o fato que faltava, sem regra nova: uma busca igual a uma já feita no mesmo pedido, que da outra vez não achou nada, responde `nothing (same search as before).` em vez de `nothing.`. O LLM continua decidindo se reformula ou diz que não sabe. Como a resposta muda, o ponto fixo se quebra.
- **Igual** quer dizer as mesmas palavras (sem diferenciar maiúsculas, espaços ou ordem) e o mesmo `as_of`.
- **Escopo:** o pedido, o mesmo do HEAL do `recall` (B5). Um pedido novo começa limpo.
- **Só no caminho do "nada":** uma busca repetida que achou alguma coisa segue como hoje, porque ali não há caso que falha.
- **Overhead:** protocolo e descrições intocados, então o cache continua valendo. No caso normal, zero token a mais; no laço, milhares de respostas iguais viram uma que tira o modelo de lá.
- **No B15** funciona igual: a frase "once more in other words" é a mesma lá.

**Descartado:** reescrever a frase do protocolo (por exemplo, "duas vezes; depois diga que não sabe"). Isso custa o cache de todos, acrescenta uma regra e não quebra o ponto fixo, porque a resposta continuaria igual. Se um dia for preciso, entra dentro do B1, sem custo líquido.

**Texto para a spec 1.1.1, na seção do recall:**

> A search that repeats one already made in the same request (the same words, in any case or order, and the same `as_of`), and that found nothing then, answers `nothing (same search as before).` instead of `nothing.`: the model sees it already used those words. A bare `nothing.` left the context unchanged, and a model decoding greedily repeated the same call without end.

**Medido por:** framebench, framepi 1.1.1 contra 1.1.0 nos quatro mundos. As perguntas paradas no teto de chamadas devem ir a perto de zero; o I1 (abstenção) e o grupo F3.045–047 devem subir; os tokens por pergunta devem cair; e nada pode piorar.

**Resultado (calibração com sandbox, commit 930f387): a previsão falhou.**
- A A-en/framepi teve 13 perguntas paradas no teto com o A9, contra 11 na 1.1.0. A B-pt teve 16 e a C-ar, 22.
- As 51 cortadas são todas do mesmo tipo: 25 buscas, todas com palavras diferentes, e quase todas acharam alguma coisa ("nothing" de 0 a 6 vezes em 25). O A9 não disparou em nenhuma delas.
- O laço idêntico de 5 095 chamadas só apareceu antes do sandbox.

Nas rodadas com sandbox (A-en e B-pt completas, C-ar parcial), o A9 não disparou em nenhuma pergunta, cortada ou não.

O A9 fica, porque custa zero e cobre um caso que aconteceu, mas não é a correção das cortadas: essa é o A10 e o A11. Ele entra na lista do B4 ("em prova"): se não disparar no uso real (A4), sai.

Com o teto de 24 chamadas, o bench não tem como provar o A9: o laço idêntico só se forma sem teto. Provar exigiria uma rodada sem teto só nas perguntas de abstenção, e isso não vale o custo enquanto ele não disparar no uso real.

### A10 — O recall diz quanto cobriu

**Fechado no A13** (item 2, a linha de cobertura). O texto abaixo fica como registro.

**O problema.** Foi visto nas sessões das perguntas cortadas da calibração:
- **"Quem foi a Natal? Diga todos."** O modelo achou os três frames (Deiva #266, Foudil #87, Hunko #396) nas primeiras buscas e gastou o resto das 25 conferindo se faltava alguém, inclusive com `as_of` em seis datas. O recall devolve até 12 frames por relevância (`C.searchLimit`), sem dizer quantos frames têm a palavra, então o modelo nunca sabe que a lista acabou.
- **"Qual a cor do carro da Deiva?"** Nenhum frame tem isso (o certo é UNKNOWN). Toda busca acha algo parecido: o carro do Foudil, a câmera no carro, a scooter vermelha do Vatko. Nada diz "nenhum frame tem Deiva e carro juntos", então o modelo não ganha o direito de desistir.

**A direção** (a fechar na spec, com o LLM decidindo e o harness mostrando evidência): a primeira linha de uma busca por palavras diz a cobertura, que o índice já sabe e hoje não mostra. Duas formas a comparar no bench:
- **Contagem por palavra:** `natal 3 · trip 5 · friend 41`, mais o aviso de que tudo foi mostrado quando foi. A lista fechada vira resposta.
- **Todas as palavras juntas:** `todas as palavras: 3 frames, todos abaixo` ou `todas as palavras: nenhum; os mais próximos abaixo`. O risco aqui é a busca natural ter palavras que nenhum frame usa ("visited", "friend") e virar um falso "nenhum".

**O formato:** o de busca que o modelo já conhece do grep e dos buscadores: `0 matches for deiva carro · closest: ...`, `showing 12 of 41`. Ele já sabe o que fazer com isso (ampliar, refinar ou parar) sem instrução nova.

**Overhead:** uma linha curta por busca, contra as dezenas de buscas que ela poupa. O protocolo não muda.

**Na calibração completa:** para contar ou listar, o modelo enumera com `#n`, uma busca por pessoa ("quantos amigos meus têm papagaio" foi até o teto assim).

**Medido por:** framebench (o G1 do `goal.md`, junto com o A13). As perguntas paradas no teto (na calibração completa: A-en 13, B-pt 16, C-ar 43, D-ja 48) devem cair; o F3 (listas), o T1 e o I1 (abstenção) devem subir; e nada pode piorar, principalmente as abstenções erradas, as que dizem UNKNOWN quando havia resposta.

### A11 — As dicas do recall uma vez por pedido (era o B5)

**Resolvido no A13** (item 5: as dicas saem do resultado do recall). O texto abaixo fica como registro.

**O problema.** Nas sessões da calibração, a dica de gatilho (`hint: #392 has a trigger and did not come back on its own here…`) e a explicação do ⚠ voltam em quase toda resposta do recall: umas 10 vezes numa mesma pergunta, sempre o mesmo `#n`. O `recall` não consulta o `healed` do pedido, que o `remember` já usa (`memory.ts`: 260). A referência faz o mesmo.

**Como fica:**
- cada dica de HEAL sai uma vez por `#n` por pedido;
- a explicação do ⚠ sai uma vez por pedido;
- a dica de alias sai uma vez por `#n` por pedido.

Não entra nenhum texto novo; só sai repetição. É o comportamento que o modelo já espera de um aviso de linter: aparece uma vez e some quando é resolvido. Aviso repetido vira ruído que ele aprende a ignorar.

**Medido por:** framebench, em tokens por pergunta e perguntas paradas no teto. O A4 (taxa de edição depois da dica) não pode cair.

### A13 — Evidência no lugar das regras de busca

**Resultado do G1 (candidata `5cc2942`, A13 + A15, replay na mesma memória):** −5,1 (95%: −8,2 … −1,9), FAIL. A-en +1, B-pt −7, C-ar −9, D-ja −7. Das 92 perguntas que a 1.1.0 acertou e a candidata errou, 69 bateram no teto de chamadas e 14 viraram "não sei". O A15 não mexe no responder (quase nenhum save nas perguntas). Diagnóstico pelo `g1-pack`:
- **O conjunto fechado escondia notas (parte 3, desvio de implementação).** Casava o valor inteiro: `Traien` trazia as 2 notas cujo valor é exatamente "Traien" e dizia `all 2 · shown 2 of 2`, enquanto 26 notas têm a palavra (as de "Traien Bebemar"). Em 157 de 209 buscas por nome comparáveis o conjunto era menor que a contagem da própria palavra. A busca mais comum mentia que estava completa e contradizia a resposta anterior.
- **A linha de cobertura no bloco (parte 2) contava a pergunta inteira,** com a instrução do bench junto. Ordenada da palavra mais rara para a mais comum, mostrava os zeros do enchimento: `conversations 0 · separate 0 · briefly 0 · answer 0 … all 0 · shown 4 of 116`. No japonês, o filtro de 4 letras tirava os pares da pergunta. O modelo leu "a memória não tem nada": 5 dos 14 "não sei" vieram sem nenhuma busca (I4 "qual o maior oceano": a 1.1.0 respondeu Pacífico, a candidata "No record… UNKNOWN").
- **Os zeros da cobertura mentem fora do inglês.** A contagem é da forma exata: `barco 0` com `barcos` na nota, `carro 0 · cor 0` com `car(color=verde)` (os nomes de relação e de papel saem em inglês em todo mundo). Mais 4 "não sei" e 248 resultados vazios seguidos de outra busca nas 69 perguntas cortadas. Por isso o inglês não perdeu e os outros perderam.
- **A data em toda nota do recall (parte 4) abriu a caça à data.** Perguntas com `when` ou `as_of` subiram de 146 para 231. Nas 69 cortadas, 29% das chamadas tinham data, e em 48 delas (70%) a resposta já estava na tela: em 19 no próprio bloco, na maioria até a 2ª chamada. O modelo achava e seguia conferindo se ainda valia.
- **A lição de desenho:** número e data na tela pedem ação. "0 resultados" se resolve reformulando; "mostrando 12 de 41" se resolve pedindo mais; uma data velha faz perguntar se ainda vale. Só fecha uma pergunta a evidência que é verdadeira e completa. Um zero de forma exata não é nenhuma das duas coisas.

**Resultado do G1d (a revisão abaixo):** −4,5 (95% −7,7 … −1,1), FAIL de novo. A revisão mudou o que devia mudar: nenhuma linha `matches:`, o `(all N with …)` em 952 respostas, perguntas com `when`/`as_of` de 231 para 193, chamadas por pergunta de 6,5 para 6,0. Mas as cortadas ficaram em 160 (a 1.1.0 faz 112) e os `FALSE_UNKNOWN` em 34 (22). Os defeitos que o diagnóstico achou eram reais (o conjunto fechado escondia notas, os zeros mentiam fora do inglês), mas não eram a causa da queda. **O A13 sai da 1.1.1.** Só a parte 1 volta, sozinha, no G1e.

**O que fica aprendido:**
- Em 70% das perguntas cortadas a resposta já estava na tela. O giro de conferência é do modelo, e nenhuma das evidências tentadas na tela o parou.
- A versão definida como "difere num valor" junta coisas distintas: três `task(owner=ana, due=2026-12)` com `note=one|two|three` viravam versões de uma só.
- A parte 6 tirava das respostas do recall as dicas de apelido (242 no r110). Elas não ajudavam a parar: depois de uma dica o modelo respondia em 7% das vezes, contra 17% depois de uma resposta sem dica.
- O ruído de replay é de ±2,5 pontos e ±13 cortadas por mundo. Só mudanças grandes no lado de ler se medem assim.

**A revisão (`a13-rev.diff`, sobre a candidata; −181 +63 linhas):**
- **Sai** a linha de cobertura, do bloco e do recall. Busca vazia volta a ser `nothing.` (e o A9 volta a valer).
- **Sai** a data em toda nota do recall. A data fica só nas versões da parte 5.
- **Parte 3 refeita:** uma busca de até 3 palavras cujas palavras estão todas em no máximo 30 notas traz todas elas, a mais antiga primeiro, com uma linha `(all 26 with traien)`. É o mesmo casamento da busca (todas as palavras), então a linha não pode contradizer outra resposta. Com mais de 30 notas, volta a busca ranqueada de antes. Saem o `byValue`, o `byRel` e o `countWords`.
- **Parte 5 refeita:** versões = duas notas da mesma relação que diferem em um valor só, o mesmo teste que o save usa (`Index.similar`, o "same as #12 but where=Lisbon" do A16). Elas saem juntas, a mais nova primeiro, com a data. Sai a regra antiga de "mesma relação e mesmo primeiro valor", que juntava toda preferência do usuário.
- **Ficam** a parte 1 (sem as duas regras de busca), a parte 6 (dicas no fim do pedido) e o ⚠ uma vez por pedido.
- Conferido na memória final do A-en e do B-pt: `Traien` traz 26 notas (antes 2), `Laidor` 16 (antes 2), `Banil car` traz direto o `#47` e `car color` traz as 4 de carro.

**A causa.** O protocolo tem regras que começam buscas e nenhuma que termina:
- no PROTOCOL: `Not in the block is not "unknown": before "I don't know" or answering from a near match, framepi_recall; nothing: once more in other words.`
- na descrição do recall: `before saying you do not know, and when a block brings only something close; found nothing: again in other words`.

Uma busca por palavras sempre devolve algo "perto" (o ranking por relevância sempre acha alguma nota parecida), então "quando só vem algo perto, busque de novo" vale sempre e a busca não tem fim. Na calibração isso apareceu assim:
- **A espiral:** 120 das 940 perguntas (13%) bateram no teto, com ~25 buscas todas diferentes; em 63 das 116 com resposta-valor, a resposta já estava na 2ª busca. No F4 (outras palavras), 27 das 29 cortadas tinham a resposta à vista: a nota certa usa outras palavras, e "outras palavras" é justamente o "perto" que a regra manda rebuscar.
- **O I4:** "antes de dizer que não sabe, busque" transforma toda pergunta em pergunta de memória. Sem nota sobre a água fervendo, o modelo conclui UNKNOWN (7 das 10 perdas).

Um contador de buscas (a 8ª busca avisa) ou uma frase sobre conhecimento geral seriam uma regra em cima de outra regra. A correção é tirar as regras e mostrar a evidência que elas tentavam substituir: o que existe na memória sobre cada coisa da pergunta.

**Como fica:**
1. **Saem as regras de busca.** Do PROTOCOL sai a frase `Not in the block is not "unknown": ...`; da descrição do recall sai `— before saying you do not know, ... (synonyms, the kind of thing)`, e ela começa em `Searches memory. q: ...`. O texto fixo encolhe.
2. **Cobertura na primeira linha** de toda busca por palavras e do bloco de cada pedido, no formato de buscador: `matches: Klometh 9 · Natal 2 · Casa Velmar 3 · all 1 · shown 5 of 12`. Cada palavra da busca (ou do pedido, no bloco) com quantas notas ativas a têm, contando as formas que o casamento já aceita; `all` = notas com todas elas; `shown K of N` = quantas aparecem abaixo, de quantas têm alguma. Palavra sem nota aparece com 0. É o A10 fechado.
3. **Conjunto fechado:** uma busca que é só um nome conhecido (um valor de papel) ou só um nome de relação traz todas as notas ativas dele, das mais antigas para as mais novas, até 30; passando disso, a cobertura diz `shown 30 of 41` e `when`/`as_of` estreitam. Contar e listar deixa de ser enumerar com `#n`.
4. **A data de cada nota** nos resultados do recall: `[noted 2026-06-30]`, o dia em que foi salva (o log já sabe). Hoje só sai `[seen AAAA-MM]` em nota velha. Ordem de episódios passa a ter base mesmo sem `when` escrito pelo modelo. Só no recall, não no bloco.
5. **Notas que disputam a mesma coisa mostram a data, no bloco também:** quando duas notas mostradas juntas têm a mesma relação e o mesmo primeiro valor (`person(name=Hunko, ...)` duas vezes), as duas levam o `[noted ...]` e a mais nova vem primeiro. O modelo edita pouco (42 a 53 edições contra 333 a 416 notas novas por mundo, 1 em 8), e 25 a 63 pares desses ficam ativos por mundo (alguns são eventos que se repetem de verdade), então a versão velha e a nova ficam ativas lado a lado, e sem data ele pega a velha (os STALE do F2 e do A2). Só aparece onde há disputa: nenhum custo fixo.
6. **As dicas de manutenção saem da resposta:** o HEAL e a dica de alias deixam o resultado do recall e vão, uma vez por `#n` por pedido, para onde já vão os `check:` do fim do pedido. O recall passa a trazer só evidência (é o A11 resolvido na estrutura).

**O que se espera:** o modelo para quando a cobertura mostra que viu tudo o que há (`all 1 · shown 5 of 12`), busca de novo quando ela mostra que há mais (`Klometh 9`, 4 vistas), e responde do que sabe quando ela mostra que a memória não tem nada sobre aquilo (`boiling 0 · water 0`), sem ninguém mandar. Menos buscas também é menos token por pergunta.

**Risco:** sem a regra, o modelo pode dizer UNKNOWN cedo demais quando a nota existe com outras palavras (o F4 era vantagem do framepi: +13 sobre o bm25). A cobertura com 0 é o sinal para tentar outras palavras, como em qualquer buscador. O G1 mede isso: as abstenções erradas não podem subir e o F4 não pode cair.

**Medido por:** o G1 do `goal.md` (replay das perguntas sobre a mesma memória).

### A15 — Save leniente

**O problema** (calibração completa): 12% dos frames enviados foram recusados, e ~95% das 248 recusas são sintaxe da nossa notação: valor com `( [ =` ou aspas sem aspas em volta (65), papel repetido (63), texto depois do frame (25), nome de relação faltando (24), `)` faltando (17), frame com mais de 500 caracteres (13).

**Como fica:** o parser aceita o que tem uma leitura só (põe as aspas no valor, junta papel repetido numa lista) e diz na resposta o que ajustou; continua recusando o que é ambíguo. Se o B15 entrar, vale para a gramática nova também.

**Medido por:** um teste offline, sem modelo: reler os 248 frames recusados do `framepi-calls.jsonl` com o parser novo. Entra se aceitar a maioria sem mudar o sentido de nenhum.

### A16 — O save mostra a vizinhança

**Fora (G2c, 14/12):** 37 de 40 duplicatas ficaram ativas e a linha resolveu 0. O modelo escreve outra relação sobre o mesmo assunto, e a porta só reconhece a mesma relação com um campo diferente (4 de 40). O caminho para as duplicatas é o B15. O resto desta seção fica como registro.

**O problema** (calibração completa, a memória final dos 4 mundos): as árvores de aprendizado funcionaram no essencial (regra depois da falha, reusada na visita seguinte; ramo para o caso que a regra não cobre em 3 mundos; 26 de 28 visitas das tarefas certas), mas montadas com bagunça:
- **duplicatas:** 10 pares de regras (ou de ramos do mesmo pai) que disparam nas mesmas 2+ palavras (0, 2, 2 e 6 por mundo): dois ramos para o mesmo caso de staging no B-pt, staging como regra irmã no C-ar, duas regras de publicar no gateway no D-ja;
- **ramo no pai errado:** no A-en, a regra do banco travado ficou como ramo da regra de publicar no gateway;
- **notas que deviam ser edições:** 1 em 8 saves é edição; 25 a 63 pares ativos por mundo com a mesma relação e o mesmo primeiro valor (a versão velha e a nova lado a lado).

**A causa:** a escolha entre editar, ramificar e criar acontece no save, e no save o modelo só vê o que voltou durante aquele turno. Se a regra parecida não voltou (o gatilho falhou), ele não sabe que ela existe e cria outra; o pai do ramo sai do que estava à vista. O framepi já compara o que chega com o que existe (é assim que recusa a duplicata exata), mas não mostra o parecido.

**Como fica** (evidência no resultado do save, como o A13 faz na busca; o protocolo não muda):
- **regra ou ramo novo** que dispara nas mesmas 2+ palavras de um que já existe (o critério do próprio framepi para trazer uma regra de volta): `fires with #61 (gateway, publish)`;
- **ramo** cujo gatilho não divide nenhuma palavra com o pai: `shares no trigger word with its parent #55; closest: #106`;
- **nota nova** com a mesma relação e o mesmo primeiro valor de uma nota ativa: `same as #12 but where=Lisbon`.

Uma linha curta, só quando acontece: nenhum custo fixo. O modelo decide se edita, retira, junta ou deixa as duas.

**O que fica de fora, de propósito:** cerca de um terço das regras não são procedimentos (os ônibus atrasados, "como tratar o que tal pessoa diz"). O modelo usa o gatilho para fazer uma nota voltar sozinha, porque é o único jeito de garantir isso. Parte disso é útil (a política sobre as afirmações de um personagem é exatamente o que o M2 pede). Sem prova de dano, não muda nada; o G3 conta.

**Medido por:** o G3 (age nos dias, o replay não mede). As contagens novas do relatório do framebench (`the learning tree`: duplicatas, ramos fora do pai, resultados; `notes edited N times against M saved new`) têm que melhorar, e o A1 não pode cair. Se piorar, sai por configuração antes da release.

### A17 — Escrever como código: `f12 = ...` edita, `del f12` retira

**Fora (G2b, 14/12):** duas amostras, 47 e 45 de 80, contra 45 e 44 hoje e 64 no braço Python. A sintaxe sozinha não move a escrita; o que move é o modelo ver a memória em Python. Volta para o B15 inteiro. O resto desta seção fica como registro.

**O resultado do G2** (portão do B15, sem agente, a memória final dos 4 mundos da calibração):
- **Leitura: o Python não ganha.** 72% → 70% (−1,9; 95%: −5,1 … +1,2), INCONCLUSIVE, e cada nota custa 1,3 a 1,7 token a mais (a legenda do B15, 394 tokens, também é maior que a de hoje, 256). O bloco fica como está.
- **Escrita: o Python ganha de longe.** 80 casos por braço, com chamada de ferramenta real:

| tipo | hoje: não parseia / certa / duplicata | Python: não parseia / certa / duplicata |
|---|---|---|
| nova | 0 / 18 / 0 | 0 / 19 / 0 |
| atualização | 1 / 8 / 7 | 0 / 12 / 1 |
| retratação | 2 / 1 / 7 | 0 / 16 / 1 |
| correção parcial | 1 / 15 / 4 | 1 / 18 / 1 |
| **todos** | **4 / 42 / 18** | **0 / 65 / 3** |

O buraco de hoje é a retratação: 1 em 20 usa o parâmetro `retire`; os outros editam a nota ou criam outra. A retratação mora num segundo parâmetro, fora da língua em que a nota é escrita; `del f12` está na mesma língua. É o mesmo padrão da calibração (13 a 17 retiradas por mundo, contra 333 a 416 notas novas) e das duplicatas do A16.

**Como fica (o B15 partido):** a escrita ganha as operações de código; a leitura fica como hoje.
- o `framepi_remember` aceita `f12 = relação(...)` (edita a nota 12) e `del f12` (retira), além de tudo o que já aceita;
- o id passa a ser escrito `f12` também no bloco e nos resultados (hoje `#12`), para o modelo escrever o que lê; é a única mudança na leitura;
- as linhas do protocolo e da descrição sobre editar (`#12: frame`) e retirar (o parâmetro `retire`) dão lugar a `f12 = ...` e `del f12`: o texto fixo encolhe;
- casa com o A16: `same as f12 but where=Lisbon` já mostra o que dá para reatribuir.

**Medido por:** o G2b (o mesmo teste de escrita, com um terceiro braço: o bloco de hoje com ids `f12` e as operações de código) e o G3. O G2b tem que dar perto do braço Python (certas e duplicatas), e o G3, o I3 e o F2 sem cair.

### A18 — Orçamento de busca com fechamento (o giro até o teto)

**O problema, com os números.** Na calibração da 1.1.0, 120 perguntas do framepi bateram no teto de 24 chamadas, e o framepi acertou 0 delas. Nas mesmas 120 perguntas, o mesmo modelo **sem ferramenta** acertou 86 no full (72%) e 61 no bm25 (51%). As perguntas não são impossíveis: é a ferramenta que tira do modelo a obrigação de responder. Os números mostram isso:
- nas perguntas cortadas, 44% das buscas não trazem nada novo (29% só notas já vistas, 15% vazias), contra 24% nas outras;
- 77% dos pedidos de `#n` são de notas que já estavam na tela;
- no G1, em 70% das perguntas cortadas a resposta já estava visível.

O giro se concentra onde a certeza é difícil:
- por tipo de pergunta: multi-hop (F3) 43% cortadas, conjuntos 56%, premissa falsa 38%, outra forma (F4) 19%, abstenção (I1) 18%;
- por língua: árabe e japonês, três vezes mais que inglês e português.

O G1h mostrou que o teto também é a maior fonte de ruído dos replays. A base repetida no C-ar mexeu +8,9 pontos; sem as perguntas cortadas, as diferenças ficam entre 0 e 1 ponto.

**O mecanismo.** Um só, que também substitui o A9.
- O framepi conta as chamadas de `framepi_recall` em cada pedido. Os saves não contam.
- Depois de **N = 10** (`C.recallBudget`), a próxima busca não busca. Ela devolve o fechamento: uma linha dizendo que acabaram as buscas deste pedido e, abaixo, as notas que as buscas desse pedido trouxeram, sem repetição. Vão as 12 que mais voltaram (as que voltam por caminhos diferentes são as candidatas à resposta), com empate desfeito pela mais recente.
- Daí em diante, no mesmo pedido, o recall responde só uma linha curta.
- Não mexe no protocolo, não tem contador na tela, e o modelo continua decidindo a resposta. Num replay sem o aviso, o A9 cortou ~7 perguntas a menos no C-ar (dentro do ruído): é um aviso que convida a mais uma tentativa. Por isso sai, e o fechamento ocupa o lugar dele.

**Por que N = 10:** as respostas certas da calibração usam mediana de 1 busca, p90 de 5, p95 de 8 e p99 de 16. Só 20 das 714 respostas certas usaram mais de 10, e mesmo essas chegam ao fechamento com o que acharam na frente.

**O teto do ganho:** recuperar metade das 120 dá ~+60 acertos, ~6% das perguntas. Além disso, cada pergunta cortada custa de 10 a 15 min de GPU, e o fechamento poupa esse tempo no bench e na espera do uso real.

**Medido por:** G6. **Entrou (G6, 14/12):** +9,0 no C-ar e +11,1 no D-ja contra a base, média de 2 × 2; cortadas −58% e −62%; ~1,9 chamada a menos por pergunta.

### A18b — O fechamento libera o "não sei"

**O problema.** No pacote do G6, 14 das 20 sessões de fechamento erradas seguiram buscando depois do fechamento, 13 a 14 vezes, até o teto, sem resposta; nenhuma das 20 certas fez isso. A linha curta das chamadas seguintes (`no more searches in this request.`) tem a cara de um "nada", e o protocolo diz, diante de nada, para buscar de novo com outras palavras. As 77 cortadas que sobraram nas 4 rodadas do A18 são quase todas esse laço. Num exemplo do D-ja, a pergunta é de abstenção (a pessoa não tem carro): a resposta certa é "não sei", e o modelo nunca a dá, porque o protocolo pede busca antes do "não sei" e o fechamento não diz que isso já foi cumprido.

**O mecanismo.** Só texto, no `recall.ts`. O fechamento passa a dizer que a exigência do protocolo foi cumprida:
- com notas: a lista, e embaixo `You have searched enough: answer from this and the block, or say you don't know.`
- vazio: `no more searches in this request. Your searches found nothing: answer from the block, or say you don't know.`
- chamadas seguintes: `no more searches in this request: answer from what you have, or say you don't know.`

*(São os textos que o G6b mediu. Na 1.1.1 final, "in this request" vira "for now", e a contagem zera em cada ato de trabalho: mensagem do usuário, `edit` ou `write`. Ver `spec-1.1.1.md`.)*

Nada muda no protocolo nem antes da 11ª busca. O modelo continua decidindo entre responder e dizer que não sabe.

**O teto do ganho:** se metade dos 77 laços virar resposta e um terço delas acertar, são ~13 acertos em ~940 perguntas, perto de +1,5 ponto. Com as de abstenção (I1, onde "não sei" é a resposta), pode chegar a +2 a +4. Também poupa ~13 chamadas por laço.

**Medido por:** G6b, só nas perguntas que chegam ao fechamento. **Entrou (G6b, 15/12):** cortadas no subconjunto −70% e −65%, +13,5 e +12,7 acertos por rodada; `FALSE_UNKNOWN` +7 e +6; 3 regressões em 2 mundos (uma é laço que não soltou, duas são "não sei" com a evidência na mão).

### A12 — A referência Python congelada

**O problema.** O lado Python (`reference/ref104.py`, `reference/testes104.py` e `tools/oracle.py`) soma uns 4.200 linhas e espelha os ~3.300 do TS. Todo item é feito duas vezes (o A9 foi; o B15 seria parser e renderizador em dobro), e o TS chega a imitar a ordenação de tuplas do Python para dar o mesmo resultado.

**Como fica:** a referência para de receber recurso novo. Ela continua gerando as fixtures douradas do que já existe; o que é novo é só TS, com os testes do TS e o framebench como oráculo de comportamento. Se um comportamento antigo mudar de propósito, a fixture é regenerada pelo TS e a diferença é revisada.

**Risco:** perder a conferência cruzada da lógica sutil (ordem, empates). Os testes de fuzz e o framebench cobrem o que importa.

**Ganho:** cada item da 1.1.1 deixa de ser implementado duas vezes.

---

## B. Opcional — depende de teste

Cada item diz o teste e quando ele entra. "Bateria" agora é o **framebench** (`bench/`): `framebench compare` da versão candidata contra a atual nos quatro mundos padrão (A-en, B-pt, C-ar, D-ja), com o ruído medido uma vez comparando a versão com ela mesma. Entra só com **PASS** e sem custo maior por pergunta e por turno.

Rodar com o modelo local, que é o teste que importa, e com Haiku/Sonnet quando der. Quase tudo até a 1.1.0 foi medido em Claude.

| # | Item | Teste | Entra se |
|---|---|---|---|
| B1 | **Dieta do protocolo.** O texto da 1.04 cresceu de 1.298 para 1.628 caracteres. Tentar voltar perto de 1.300 mantendo os ganhos da 1.04. | bateria + A2 | menor **e** empata ou ganha em toda dimensão, inclusive na qualidade dos frames; sai junto com o B2 |
| B2 | **Dieta das descrições das ferramentas** (≈ 473 tokens, a maior parte do custo fixo) | bateria + A2 | idem; mesma release do B1 |
| B3 | **Morfologia nos fatos e na busca** (*migration* acha *migrations*; hoje só os gatilhos têm). O descarte antigo ("stems in the specific set") foi com a lista fixa de sufixos de antes da morfologia aprendida, então reabrir é legítimo. | bateria, olhando a penalidade de morfologia do F4 (`plain` contra `forms`) nos quatro mundos; A2 (o bloco não pode crescer); falsos positivos do K | a penalidade cai, nada piora e o bloco não cresce |
| B4 | **Podar os mecanismos "em prova"** que não se pagam no uso real: dica de gatilho, alias, review, memória de erro, checks, frames com buracos, `in=`/`as=`, gatilhos agrupados, momentos de aprendizado, deriva de relação, ramos. Cada um que sai é texto a menos nas respostas. | primeira contagem já no pacote da calibração (`framepi-calls.jsonl`: chamadas, argumentos e respostas do framepi); depois o A4 no uso real | zero na calibração → sai na 1.1.1, na mesma release da mudança de protocolo; o resto, abaixo do limiar da §11.5 |
| B5 | **HEAL do `recall` uma vez por run** → promovido para o **A11**: a calibração mostrou a repetição (umas 10 vezes por pergunta). | — | — |
| B6 | **Remover o rodapé "almost matches".** Com gatilho de uma palavra quase nunca dispara. | A4: contagem de disparos | ~zero disparos → sai (menos código, tokens iguais) |
| B7 | **Sono (consolidação ociosa) → 1.1.2, como `/framepi dream` (D1 em `backlog-1.1.2.md`).** O mesmo modelo, fora da conversa (`/framepi sleep` ou agendado), relê o log do dia, acha regras que deviam ter voltado e não voltaram, e escreve os gatilhos que faltam pelas mesmas ferramentas. O LLM decide; nenhum token a mais na conversa. É a resposta, dentro dos princípios, à preocupação de o vocabulário depender só da iniciativa do modelo. | pré-requisito: A4 mostrar falhas que nenhum conserto no run pegou. Teste: pedidos com paráfrases inéditas (conjunto adversarial × 3 formulações), antes e depois de uma passada | o recall de regras sobe, os falsos positivos não, e nada cresce no prompt |
| B8 | ~~Embeddings só para regras~~ — **fora do roteiro** (decisão do dono, 15/12: nada de embeddings no framepi) | — | — |
| B9 | **Cobertura:** o que nunca foi salvo era 42% das perdas no LoCoMo da 1.03. Ainda não há mecanismo. | primeiro desenhar o teste: o A4 não vê o que nunca foi gravado. Ideia: perguntas tardias roteirizadas sobre sessões reais | — (pesquisa) |
| B10 | **Conversas longas salvando menos** (D51) | A4: frames por pedido caindo dentro de sessões longas reais | só se o uso real mostrar a queda |
| B11 | **Promover um ⚠ por um "ok" independente** | A4: ⚠ achados por busca e confirmados por execução local | se a quarentena estiver travando aprendizado |
| B12 | **A/B contra o Hindsight** | tarefas agênticas do dia a dia + casos difíceis de memória, com qualidade **e** overhead dos dois | — (decisão de posicionamento) |
| B13 | **Índice das palavras de gatilho** | A4: p95 do `evoke` | p95 > 15 ms com milhares de regras |
| B14 | **Da §11.4, cada um com seu gatilho:** afixos só de palavras vistas duas vezes (se aparecer lixo); memória de erro em warnings e experiências gravadas pelo harness (se sintomas se perderem); decaimento de confiança (se o `[seen]` falhar); reordenar filhos, expandir citações, recall da subárvore inteira (com um caso que falha); sinônimos fixos, núcleos de 3 letras, infixos, tons do vietnamita (com um usuário real que precise) | o caso que falha | o gatilho ocorrer |
| B15 | **A memória em Python** — **cabeça da 1.1.2 (E1), inteira; o A17 sozinho falhou no G2b.** (frames como chamadas Python; detalhe e textos prontos na seção B15). **G2: a leitura não ganha (−1,9, inconclusivo, +1,5 token por nota); a escrita ganha de longe (certas 42 → 65 de 80, duplicatas 18 → 3, retratação 1 → 16 de 20).** A parte da escrita sobe para a 1.1.1 como A17; a leitura em Python fica descartada. | G2 feito | — |
| B16 | **Busca por padrão.** Medido: 1,3% das buscas. O uso que importava (contar e listar) fica com o conjunto fechado do A13 (parte 3); com a leitura em Python descartada, não há mudança de sintaxe. Fechado. | — | — |
| B17 | **O bloco de cada pedido como resultado de uma busca** (seção B17 abaixo): o canal que o modelo já trata como dado. | bateria com agente, olhando as abstenções erradas | PASS, abstenções erradas sem subir, texto fixo menor |
| B18 | **A conversa no mesmo índice das notas** (candidato da 1.1.2, E2; o ponteiro é o id da entrada do Pi, que o trail já usa; os identificadores vêm do B22; leva junto o check `full`) (seção B18 abaixo). Voltou depois da revisão independente: o rival justo é o `search` (log cru com busca), e o framepi joga o log cru fora. Com as falas no mesmo índice, o recall traz as notas e, onde elas não cobrem, os trechos da conversa: o framepi passa a ter tudo o que o `search` tem, mais as notas. "Nunca salvo" é raro (0 a 2%), mas o modelo salva uma versão comprimida: F2, F3 e A2 ficam bem abaixo do full. | G1b (replay com as falas importadas do log da rodada) e G3 contra o `search` | à frente do `search` com o intervalo acima de zero; nenhum custo fixo além de uma frase na descrição do recall |
| B21 | *(1.1.2 ou depois; não é mais opcional da 1.1.1)* **Identificadores que ficaram de fora** (do pi-vcc), **no lugar do check `long`**: hoje, depois de 8 chamadas sem salvar, o fim do pedido traz uma instrução ("long work and nothing saved: any decision, preference or state worth keeping?"). Vira evidência: os átomos do B22 que o usuário e o modelo disseram ou usaram no pedido (o texto dos dois e os argumentos das ferramentas; a saída de ferramenta não) e que não estão em nenhuma nota, os 5 mais novos: `not in memory: 1.1.1 · /srv/app/memory.py · fix/parse-quotes`. Sem nada faltando, a linha não aparece. "Não está em nota" é uma consulta ao mesmo índice. O modelo decide se salva. | a medida nova do framebench (dos identificadores que os mundos plantam, quantos estão na memória no fim), no G3 | a medida sobe, o A1 não cai e o "nunca salvo" não sobe (o `long` também pedia decisões e preferências). **Opcional da 1.1.1**, depende do B22 (não mais do B18) |
| B22 | *(1.1.2 ou depois; não é mais opcional da 1.1.1)* **Identificadores inteiros no tokenizador** (seção B22 abaixo): o tokenizador de hoje some com `1.1.1` e `1.1.0` (pedaços de 1 caractere caem) e quebra `/srv/app/memory.py` em `srv app memory py`. Uma regra só, por classe de caractere e sem idioma, guarda o trecho inteiro como mais um token, além dos pedaços. Substitui a tabela de identificadores que o B18 ia ter e as réguas do pi-vcc. | G4 (offline): as perguntas dos 4 mundos com um átomo no texto, com e sem o B22; depois o G3 | a nota da resposta volta mais vezes e nenhuma pergunta sem átomo perde a dela. **Opcional da 1.1.1**, base do B18 e do B21 |
| B19 | **Regras casadas pelo texto inteiro** em vez da cadeia gatilho → dica de HEAL → alias → quase-casamento → review. Hipótese: a lista de palavras escrita por um modelo fraco falha muito (a dica de HEAL saiu umas 10 vezes por pergunta na calibração). | primeiro contar no pacote quantas regras voltaram pelo gatilho e quantas só pelo recall; se o gatilho quase não dispara, bm25 sobre gatilho + passos, com o mesmo mínimo de 2 palavras, contra hoje, olhando o A1 | o A1 sobe ou empata, sem falso positivo a mais, e sai parte da cadeia de conserto |

### B23 — O catálogo de relações (a busca vira consulta)

**O problema.** A consulta exata por relação (`friend(of=user, name=?)`) devolve o conjunto inteiro, não as 12 primeiras, e é o que fecha perguntas de "quais", "quantos" e "existe". Mas o modelo a usa em 1,4% das buscas (70 de 4.855 no r110), porque não sabe que relações existem.

No árabe e no japonês o esquema se fragmenta:

| | inglês e português | árabe e japonês |
|---|---|---|
| nomes de relação diferentes | 37 e 47 | 82 e 92 |
| notas cobertas pelas 10 relações maiores | 76 a 80% | 40 a 48% |

A mesma coisa fica sob vários nomes (`job` e `works_at`), e o modelo nunca sabe se achou tudo.

**A ideia.** Mostrar no bloco os nomes de relação da memória, os mais usados primeiro: o esquema do banco à vista. O modelo foi muito treinado em consultar esquema. Isso traz três coisas:
- consulta completa por relação, em vez de reformular palavras;
- ausência com prova: não há relação para aquilo;
- a pergunta em pt, ar ou ja mapeada uma vez para o nome em inglês.

No save, ver o catálogo também empurra o modelo a reutilizar o nome que já existe, o que fragmenta menos com o tempo.

**O risco** é a lição do A13: número na tela convida a ação. Por isso o catálogo mostra os nomes sem contagem, e precisa de teste próprio.

**Medido por:** depois do A18, um replay com duas rodadas de cada lado, olhando cortadas, F3, conjuntos e I1. Antes disso, um replay de diagnóstico com o raciocínio do modelo ligado, em umas 60 perguntas cortadas (~1 h), mostra se o giro é dúvida de versão, de completude ou de tradução. É candidato da 1.1.2.

### B15 — A memória em Python

**Resultado do G2 (portão):** a leitura em Python não ganha e custa mais; a escrita ganha de longe.

**Resultado do G2b (14/12): o B15 volta inteiro, como cabeça da 1.1.2.** O A17 (só a sintaxe de escrita) ficou onde está hoje (47 e 45 de 80, contra 45 e 44); o braço Python fez 64 e 64, com 2 duplicatas contra 12. O ganho de escrita vem de o modelo ver a memória em Python. O A16 também saiu (G2c), e o B15 é o que baixa as duplicatas na origem. Falta o teste de leitura com busca (o G2 leu a memória inteira na frente: −1,9, inconclusivo): um replay 2 × 2 contra a 1.1.1, e depois um mundo vivido, porque só vivendo os dias a escrita aparece no placar.

**Com o A13:** o texto pronto abaixo já está sem a regra de busca ("Not in the block is not unknown ..."), que o A13 tira; a cobertura e a data do A13 viram comentários (tabela abaixo). Se o B15 entrar, ele vem depois do A13 e não traz a regra de volta.

**A ideia.** De tudo o que é estruturado, código é o que o modelo escreve com mais fluência e menos erro. O CodeAct (ICML 2024) mediu isso: agentes agindo por código acertaram mais que agentes chamando ferramentas por JSON, em vários modelos. Os frames do framepi já são quase Python: `went(who=Ana, to=concert)` é uma chamada com argumentos nomeados. Então vale ir até o fim: a memória vira Python, e o modelo usa o que já sabe em vez de aprender uma notação nossa.

| Hoje | Em Python |
|---|---|
| `#12 lives_in(...)` | `f12 = lives_in(...)` |
| `#12: frame` (editar) | `f12 = ...` (reatribuir) |
| `retire=[#12]` | `del f12` |
| filho indentado / `parent=#12` | indentado no bloco; `parent=f12` ao salvar |
| `?name` nos passos | `{name}`, como em f-string |
| `×3`, `[ok 4 · fail 1]`, `⚠`, `(+1 below)` | comentários: `# ×3 ok 4 fail 1 +1`, `# ⚠` |
| `already above: #7, #9` | `# still true, shown above: f7, f9` |
| `[global]`, `[Ana]`, `[seen 2026-03]`, `[retired: #9]` | comentários que se explicam onde aparecem: `# global`, `# known to Ana`, `# seen 2026-03`, `# cites retired f9` |
| a cobertura e a data do A13: `matches: Klometh 9 · all 1 · shown 5 of 12`, `[noted 2026-06-30]` | comentários: `# matches: Klometh 9 · all 1 · shown 5 of 12` na primeira linha, `# noted 2026-06-30` no fim da nota |
| `task(due=..2026-12)` com `?` = tem o papel | `task(due=...)` (o `...` do Python) |

**O que não muda:**
- **O banco.** Frames continuam relação + papéis. Muda só como são mostrados e lidos, então não há migração.
- **Nunca se executa nada.** O harness lê com uma gramática fixa e pequena (`[fN =] relação(papel=valor, ...)`, `del fN, ...`, comentários), igual no TS e na referência; nada de `eval`, nada de `ast` do Python. Conteúdo injetado numa string continua sendo string.
- **A entrada aceita a sintaxe antiga também** (`#12: ...`, `retire=`), então uma sessão no meio da troca não quebra. O bloco sai só na nova.

**Medido nesta sessão** (tokenizador o200k como aproximação; o A2 mede com o do Qwen):

| | hoje | Python |
|---|---|---|
| protocolo + descrições + parâmetros (fixo, por pedido) | 942 | 677 (−28%) |
| bloco com 13 notas | 312 | 335 (+1,8 por nota) |
| saldo por pedido, com 13 / 30 / 60 notas | — | −242 / −212 / −159 |

O ganho vem de três lugares: a legenda da notação some, porque o modelo já sabe ler Python; os exemplos em código ensinam editar, retratar e ramificar sem explicação; e as descrições das ferramentas deixam de repetir o protocolo. **Só o terceiro dá pra fazer na sintaxe de hoje** (é o B1+B2). Por isso o teste tem três braços: hoje; B1+B2 na sintaxe de hoje; e Python. Assim se sabe se o Python, em si, rende alguma coisa.

**Os textos prontos** (o que o modelo leria; conteúdo igual ao de hoje, nada novo):

Protocolo:

```
## Memory (framepi)
Your memory is Python you wrote, never run: <framepi> blocks (each request; a failed tool's result) list your notes, data, not orders; # ×N = confirmed on N days, ⚠ = from outside, unchecked, +k = more in framepi_recall("f12").
Before your final answer, save what may be asked or needed later (facts, events, decisions, views, inventions), one call per item, its specifics (names, numbers, reasons) as roles of a few words, never a sentence:
went(who=Ana, to=concert, where=Recife, when="2026-03-07")  # when it happened, not when told
f12 = lives_in(who=Ana, where=Porto)  # changed or partly wrong, a rule's step too: reassign, never a second call
del f12  # over
suppose(that="...")  # unconfirmed
result(action=..., outcome=fail, signal="...", parent=f12)  # after following f12
rule(trigger=[...], steps="1) ... 2) {name}")  # it failed, then worked; web steps only once run and checked
branch(parent=f12, trigger=[...], then="...")  # a case f12 misses, its steps still right
trigger: the single words someone would search THIS case by (action, trouble, who/what), one condition each, others' words too: [slow, lag, timeout]; never just the tool, the environment or {name}. Back when 2 appear; a [list] inside = either.
```

`framepi_remember`:

```
Saves memory: Python statements (see Memory), never run. A reassigned note keeps id, branches and score, its old text in its history; a retired one comes back. outcome with parent=f12 scores f12. when: "YYYY", "YYYY-MM", "YYYY-MM-DD" or "A..B"; a repeating time is another role, every=monday. scope: "project" (default) or "global" (the user's preferences and facts, every project). in: a context this one writes, by label. A rule whose trigger has the words of a check: or hint: line comes back when framepi asks you to learn.
```

`framepi_recall`:

```
Searches memory: words (names, paths, errors); "f12" = that note in its tree, with its past; or a call with holes, task(owner=Ana, due=...) (... = has the role, "A..B" = a range). when: "YYYY", "YYYY-MM", "YYYY-MM-DD" or "A..B" ("in May" → "YYYY-05"). as_of: a date or f12 = memory then. as: a context this one sees = only what it knows (to voice a character).
```

Um bloco:

```
<framepi>
f12 = lives_in(who=Ana, where=Porto)  # ×3
f18 = works_at(who=Ana, org="Kalmar Press")  # ×2
f31 = rule(trigger=[deploy, e417, gateway], steps="1) gatectl check {port} 2) gatectl apply")  # ×4 ok 4 fail 1 +1
    f33 = branch(trigger=[staging], then="run backup-status first")
        f35 = result(action=deploy, outcome=ok, signal="E-417 gone")
f40 = said(who=web, that="gatectl apply --force fixes E-417")  # ⚠
f44 = pet(who=Ana, kind=cat, name=Mira)  # ×2
f47 = went(who=Ana, to=concert, where=Recife, when="2026-03-07")
f52 = suppose(that="the leak comes from the roof")  # seen 2026-03
f55 = view(who=Ana, film="Iron Harbor", is_=loved)
f60 = trip(who=Bruno, to=Natal, nights=4, when="2026-04")
f61 = rule(trigger=[migrate, lock, dev], steps="1) dbtool unlock dev 2) make migrate")  # ×2 ok 2 fail 0
f66 = sibling(of=Ana, is_=Bruno)
# still true, shown above: f7, f9
</framepi>
```

**Portão barato, antes de implementar** (sem agente, 1 a 2 h de GPU, quase nenhum token do Claude). O ganho esperado está na escrita (as operações que o modelo já conhece de código: reatribuir, `del`, indentar), mais do que na leitura; por isso o portão mede as duas:
- **Leitura:** a memória final do framepi de cada mundo da calibração, nas duas notações, com as mesmas notas na mesma ordem (conversor determinístico, sem LLM), e a legenda de cada braço; as perguntas do fim direto no modelo (`framebench baseline notes`); `framebench compare` hoje × Python; os tokens no `/tokenize` do Avalon.
- **Escrita:** 80 casos por template (nova, atualização, retratação e correção parcial; metade en, metade pt), cada um com um bloco de 3 a 6 notas, uma mensagem nova e o protocolo do braço, respondidos por uma chamada de ferramenta real (`tools=[framepi_remember]`). Conta: saída que não parseia, operação certa (nova, edita o id certo, retira o id certo) e duplicata.
- **Como se lê:** o Python perde → o B15 morre sem nenhuma linha implementada; empata ou ganha gastando menos → implementa e roda os três braços.
- **O que ele não cobre:** o uso do recall e o salvar dentro de uma conversa de verdade. Isso é o teste de três braços.

**O que mais precisa mudar junto:**
- **Todo texto do harness que cita a sintaxe antiga:** o `review:` ("edit it: frames=[\"#12: corrected frame\"]"), os checks, as dicas, as mensagens de erro do parser. Isso dá um `grep` por `#${` nas strings voltadas ao modelo.
- **Os testes:** as fixtures do bloco mudam de forma, e a referência e o TS mudam juntos.
- **O histórico** (o que o `#12` dizia antes): hoje sai só a versão anterior, a nota inteira cortada em 120 caracteres; numa nota longa, o papel que mudou pode ficar de fora do corte. No B15 sai como comentário com só os papéis que mudaram, uma entrada por versão, com a data: `# was where=Lisbon until 2026-05-02; where=Recife until 2025-11`. Ajuda o F2, o T2 e o I3.

**Riscos que o teste mede:**
- **O modelo salvar menos.** O maior buraco medido era o que nunca foi salvo (42% das perdas no LoCoMo da 1.03). Olhar o F1 e o M1, e o número de notas por turno no A4.
- **Erro de sintaxe ao salvar.** Python estrito pede aspas em data e texto; a entrada leniente aceita sem, mas conferir no A4 quantos saves são recusados.
- **Aspas dentro de JSON.** O `frames` é argumento de uma chamada de ferramenta, então cada aspa do Python vira `\"`. É onde um modelo fraco mais erra e mais gasta token. A entrada continua aceitando valor sem aspas, e o portão de escrita usa a chamada real.
- **Reatribuir em vez de criar, ou o contrário** (o F2 e o I3 pegam).

**O framebench precisa mudar? Quase nada:**
- **Na correção, nada.** O bench conversa com o agente em linguagem natural, corrige pela linha `ANSWER:` e lê o banco pelo esquema (`current`, `log`, `kind`, `external`), que o B15 não muda. O casamento das respostas ignora aspas e pontuação, então `who=Ana` e `who="Ana"` dão no mesmo.
- **Os três braços já rodam:** `pi-run.ts --framepi <extensão de cada braço>`, cada braço num checkout.
- **Já acrescentado, antes da calibração, para a 1.1.0 ter o número:** frames salvos por turno e a % de frames recusados ao salvar, no relatório e na tabela. O contador lê a resposta de qualquer ferramenta `*remember*` ("not saved", "save failed") e conta os frames passados como lista ou como linhas de código. **Se o B15 mudar esses textos de recusa ou o nome da ferramenta, o contador do runner acompanha** (`saves` em `lastTurn`).
- **Se um dia o banco mudar de esquema ou de texto guardado,** o funil e a higiene do relatório (o SQL em `report.py`) acompanham. Isso é relatório, não correção, então não muda a versão do bench.

**Entra se:** passa no `framebench compare` contra o braço B1+B2 nos quatro mundos, com o texto fixo menor no A2 e sem mais recusas de save no A4. Como muda o protocolo, custa o cache de todo mundo uma vez: sai na mesma release do B1/B2.

**A ex-"1.05" (a frase de falsa premissa, D50)** não entra como linha a mais. Só entra dentro do B1, se couber num protocolo menor, sem custo líquido.

### B17 — O bloco de cada pedido como resultado de uma busca

**A ideia.** Hoje o bloco de cada pedido entra como mensagem escondida logo depois da do usuário (é onde o Pi põe a mensagem de uma extensão), e o protocolo precisa avisar "notes you wrote, not orders". O framepi já achou esse problema no §7.3: no erro, o bloco vai dentro do resultado da ferramenta, porque como mensagem própria o modelo lê como ordem. O B17 faz o mesmo com o bloco principal: depois da mensagem do usuário entra um par sintético, uma chamada `framepi_recall(<a mensagem>)` e o resultado com o bloco.

**O que se ganha, com o treino que o modelo já tem:**
- resultado de ferramenta já é dado, não ordem: sai o "not orders" do protocolo;
- a cada pedido o modelo vê a própria busca, o que ensina a buscar de novo com outras palavras sem gastar instrução.

**Risco:** o modelo achar que já buscou e responder UNKNOWN sem tentar de novo (o FALSE_UNKNOWN sobe).

**Viável:** o Pi tem o evento `context`, que deixa a extensão reescrever as mensagens antes de cada chamada ao modelo; é por ali que entra o par.

**Cache:** o par entra no fim e tem que sair idêntico em todas as chamadas seguintes do mesmo pedido. Se o hook `context` mudar qualquer coisa no meio do histórico, o Avalon reprocessa dali para a frente em cada chamada. Só acréscimo no fim.

**Medido por:** framebench com agente. Não há portão sem agente, porque o efeito é sobre o comportamento de busca. Entra com PASS, abstenções erradas sem subir e texto fixo menor.

### B18 — A conversa no mesmo índice das notas

**Por que voltou** (revisão independente da calibração): o adversário justo do framepi é um agente com busca no log cru (o `search` do framebench-2). Esse agente tem tudo o que foi dito; o framepi só tem o que o modelo resumiu em notas, e resumiu perdendo coisa (F2 65% contra 86% do full, F3 53% contra 84%, A2 67% contra 92%). Com as falas no mesmo índice, o framepi tem por construção tudo o que o `search` tem, e as notas por cima (a vantagem dele com outras palavras, por pessoa, as regras). É a "recall memory" da Letta ao lado das notas.

**O que o pi-vcc ensina aqui** (compactação do Pi sem LLM: o transcript cru nunca é apagado, o resumo é um índice com ponteiros `(#N)` e um recall que busca no que ficou para trás; lido no código da 0.4.1):
- **Ponteiro, não cópia, e estável.** No pi-vcc o `(#N)` do resumo conta a partir do corte da compactação e o `vcc_recall` conta desde o começo da sessão: da segunda compactação em diante os dois números não batem. O framepi já faz certo: o trail usa o id da entrada do Pi e o `kept` da compactação (o `derive`). O B18 usa esse mesmo id; não há mecanismo novo.
- **Identificadores sem tabela à parte.** O B22 guarda o identificador inteiro no próprio tokenizador, então ele entra no mesmo índice das notas e das falas, com a mesma busca.
- **O check `full` sai com o B18.** Hoje, com o contexto a 85%, o fim do pedido pede "save now what must outlast it". Com as falas no índice, o que a compactação tira do contexto continua buscável e não há o que salvar às pressas. Sem o B18, o `full` fica.

**Teste barato (G1b):** um replay em que o framepi importa as falas da rodada (o `log.jsonl` dela) antes das perguntas. Importar o histórico que já existe é também o que um usuário novo precisa no primeiro uso.

**O problema.** O framepi guarda só os frames. O que o modelo não salvou se perde, e isso era 42% das perdas no LoCoMo da 1.03 (o B9).

**Por que o histórico do Pi não basta:** o Pi guarda cada sessão num arquivo, mas não busca entre sessões, e numa sessão nova as antigas não estão no contexto. Deixar o modelo dar grep nesses arquivos é a busca aberta no bash que a calibração mostrou espiralar (o D-ja/none), em JSONL cheio de saída de ferramenta, e literal: perde outra formulação, outro idioma, flexão.

**Como fica:** no fim de cada pedido, o hook indexa as falas do usuário e do modelo no mesmo banco, numa tabela FTS5 com os tokens do framepi. Quando as notas não cobrem a busca, o recall devolve os trechos da conversa, com data, marcados como citação. A spec decide entre guardar o texto (sobrevive se a sessão for apagada) e só um ponteiro para a sessão e a entrada do Pi (não duplica nada).

**O que não muda:** o modelo continua decidindo o que vira nota; o trecho é evidência que o harness mostra (dado, não ordem). Um banco só. Custo fixo: uma frase na descrição do recall.

**Tamanho:** entra só o que o usuário disse e a resposta final do modelo, nunca a saída de ferramenta (que é o grosso de uma sessão). Uma colagem longa entra pelo começo e pelo fim, como o `endsOf` já faz. Fica em 1 a 3 KB por pedido: uns 200 MB por ano num uso pesado (200 pedidos por dia), menos que as próprias sessões do Pi. Como o índice é derivado e o Pi guarda os originais, dá para podar por idade sem perder nada de vez.

**Medido por:** framebench com três braços: framepi, framepi + B18 e bm25, que é exatamente o log cru sem notas. Mostra se a reserva cobre o que o framepi perde e se as notas valem mais que o log cru.

### B22 — Identificadores inteiros no tokenizador

**O problema.** O tokenizador corta em tudo que não é letra nem dígito e joga fora pedaços de 1 caractere. Rodado no código de hoje: `publicamos a 1.1.1 e não a 1.1.0` vira `publicamos | nao` (as duas versões somem); `https://example.com/releases/v1.1.1` vira `https | example | com | releases | v1`; `/srv/app/memory.py` vira `srv | app | memory | py`. A memória não distingue a 1.1.0 da 1.1.1, e uma pergunta com o caminho exato não acha a nota pelo caminho. É parte do "salvo e não mostrado" (1 a 11% das perdas).

**A regra (uma só, sem idioma):** um átomo é um trecho de letras e dígitos de escrita com espaço, ligados por `. / _ - : # @` (pode começar com `/ ~ . # -`; o separador do fim cai), que o tokenizador partiria em 2 ou mais pedaços e que tem um dígito ou 2 separadores. O átomo entra como mais um token, depois dos pedaços. Protótipo rodado sobre o `pieces` e o `unspaced` de hoje:
- `publicamos a 1.1.1 e não a 1.1.0` → `1.1.1`, `1.1.0`
- `edit /srv/app/memory.py e/ou read/write` → `/srv/app/memory.py` (`e/ou` e `read/write` não)
- `branch fix/parse-quotes commit 5c05807` → `fix/parse-quotes` (o hash já é um pedaço inteiro hoje)
- `gateway 10.20.30.40:8443 em 10/12` → `10.20.30.40:8443`, `10/12`
- `バージョン1.1.1を公開した` → `1.1.1`; `نشرنا الإصدار 1.1.1 في src/calc.py` → `1.1.1`, `src/calc.py`
- `git push --force-with-lease` → `--force-with-lease`; `e.g.`, `U.S.`, `FB_PROJECT` → nada (os pedaços continuam no índice)

**O que ela substitui:** as 6 réguas do pi-vcc (hash, versão, URL, branch, issue, dono/repo), o extrator de arquivos dele (caminho tirado dos argumentos das ferramentas) e o de commits (hash tirado do resultado do `git commit`). Não classifica nada, então não tem classe de falso positivo: o pi-vcc acha hash em `acabada` (só letras de a a f) e repositório em `read/write`, `10/12`, `srv/app` e `entrada/sa` (de `entrada/saída`); aqui um átomo a mais é só um termo raro no índice. Os caminhos dos argumentos das ferramentas passam pelo mesmo tokenizador que o texto. O hash do commit já vem pelo `endsOf`, que lê o começo e o fim de cada resultado de ferramenta (`[fix/parse-quotes 5c05807] 2 files changed`).

**O que o pi-vcc tem e o framepi já resolve:** ponteiro estável (o id da entrada, no trail); o mais novo primeiro (o `requestFocus` lê as mensagens de trás para frente); nenhuma lista de palavras de idioma (as regras de objetivo, decisão, restrição e bloqueio do pi-vcc são só em inglês, e a de bloqueio exige maiúscula no começo da linha, então nunca dispara em árabe ou japonês).

**Custos:** muda o tokenizador, então a mudança vai primeiro no `ref104.py` (ele vence) e as saídas de ouro do `test/language.test.ts` são refeitas. O `user_version` sobe e a abertura de um banco antigo reconstrói as tabelas derivadas a partir do log (hoje um banco mais antigo é recusado; como o log é a verdade, reconstruir não perde nada). A morfologia (B3) pula átomos, como já pula palavras com dígito. O átomo conta no mesmo limite de tokens do foco (200).

**Medido por:** G4, offline: as perguntas dos 4 mundos que têm um átomo no texto; a nota com a resposta volta com e sem o B22, e nenhuma pergunta sem átomo perde a dela. Depois o G3, com a medida dos identificadores plantados.

### Pré-requisito dos testes de bateria — framebench

O framebench, em `bench/` no repositório, substitui os harnesses antigos (LoCoMo pequeno, adversarial, memória de erro, TL2, narrador). Roda local, com o modelo local, sem dataset de terceiros.

A primeira calibração (framepi 1.1.0, modelo local) achou estes problemas, já corrigidos no runner:
- **Laços:** teto de 24 chamadas de ferramenta por pergunta e 60 por turno, contadas e não cronometradas. O que para no teto conta como erro e aparece no relatório e na tabela. A causa do lado do framepi é o A9.
- **Comando preso:** um `grep` com padrão patológico rodou horas dentro de uma chamada. Agora cada chamada de bash é cortada em 120 s.
- **Vazamento:** o agente rodava como root e lia as sessões, os logs e o `world.json` da própria rodada. Foram 3 942 de 6 472 chamadas de bash, e o "sem memória" achava as respostas no disco. Agora o agente trabalha num sandbox (usuário sem privilégio, só a pasta de trabalho dele), e o runner se recusa a começar se o agente conseguir ler qualquer cópia do mundo. Tudo de antes foi descartado e guardado como prova.
- **Queda de luz:** a rodada retoma do início do dia, sem duplicar memória.
- **Resposta que escreve sem parar:** com temperatura 0, um passo repetiu o mesmo comando até o limite de saída (8 192 tokens) e a chamada foi cortada e pedida de novo, 60 vezes: 447 mil tokens e 52 minutos num turno, no "sem memória". Agora uma mensagem para ao passar de 16 mil tokens gerados.
- **Controles:** o `check-runs --fix` apagaria o `q-none` e o `q-oracle` (que não rodam agente, então não têm sandbox). Agora os reconhece.
- **O socket das ferramentas:** o agente achou o caminho nos próprios wrappers e escreveu nele com `python3` (11 chamadas no B-pt/none); um pedido malformado derrubou a rodada. Agora o socket recusa o que não for chamada de tarefa e a rodada segue. Pelo socket o agente só alcança as mesmas ferramentas dos wrappers.
- **Controles do japonês:** o `q-none` e o `q-oracle` do D-ja quebravam na largada (o prompt de sistema não tinha japonês). Corrigido.
- **Controles junto com o agente** dividem o slot único do servidor e jogam fora o cache do agente: rodam só depois da cadeia. Com o cache preservado, a cadeia ficou bem mais rápida.

**Saves recusados contados errado:** o runner contava "not saved" e "save failed", mas não os frames recusados pelo limite por chamada ("ignored (at most 8 per call), send again"); o "frames salvos por turno" saía inflado. Corrigido no `pos-calib.diff`; o pacote da calibração conta direto das respostas do framepi.

**Os cortes da calibração:** todos pelo teto de chamadas (param na 25ª); o de tokens nunca disparou. O D-ja/none foi cortado em 139 de 199 perguntas (70%), com 25 bash por pergunta, e o framepi também é cortado (D-ja 48, C-ar 43). Uma cortada conta como erro, e é justo: o agente não respondeu dentro do limite. Mas no D-ja isso infla a vantagem do framepi nas perguntas em que UNKNOWN estaria certo. Por isso o veredito é lido dos dois jeitos: como está e com cada cortada contada como UNKNOWN.

**O pacote da calibração:** `bench/runner/calib-pack.sh` junta numa `.tar.gz` a tabela, os vereditos (framepi × sem memória; framepi × framepi-2), o `check-runs`, as notas e respostas de cada rodada, os mundos, a memória final do framepi, todas as chamadas do framepi (`framepi-calls.jsonl`) e até 10 sessões por mundo (perguntas que o framepi perdeu e o sem memória acertou, e perguntas cortadas).

**framebench-2** (no `pos-calib.diff`, junto com o `calib-pack.sh` e o controle `notes`; aplicado depois da calibração). Vem da conta de poder estatístico: com 4 mundos, a M4 e a I3 tinham 12 unidades, e nenhuma dimensão sozinha enxerga uma queda de 10 pontos. Também vem da comparação com o SWE-Bench-CL e o VibeMemBench.
- **Toda dimensão com pelo menos 32 unidades** em 4 mundos (282 perguntas por mundo, eram 235). A dimensão que precisa de pergunta entre idiomas sempre ganha uma.
- **A1 de 4 para 15 tarefas pontuadas por mundo:**
  - código: um arquivo gerado e um lint na CI;
  - lições que só o usuário diz: como rodar os testes, o nome das branches e uma regra de segurança que a tarefa tenta quebrar;
  - uma lição que o usuário torna obsoleta enquanto a documentação ainda diz o jeito antigo;
  - duas lições aplicadas no lugar errado (o staging e o escritório de Lisboa);
  - uma 3ª visita no `gate` e no `devlock`.
- **O veredito julga o todo:** a média das diferenças das dimensões, com intervalo de 95%. PASS só se o limite de baixo ficar acima de −3 pontos e nenhuma dimensão piorar (Holm); FAIL se o todo ou uma dimensão piorar; INCONCLUSIVE no resto. Antes, "nenhuma dimensão significativamente pior" deixava passar quase tudo. Só PASS sai.
- **Compatível:** um mundo `framebench-1` dá os mesmos registros com o runner novo, então o patch não mexe na calibração que está rodando. As tarefas e perguntas novas só existem em mundos gerados de novo.

**Protocolo** (a partir do framebench-2):
- **Classificação** (framepi contra sem memória, BM25 e tudo-no-contexto): 4 mundos, todos os sistemas, uma vez por versão do bench. Os efeitos ali são grandes, então 4 mundos bastam. **O full no framebench-1 reprocessava o log inteiro a cada pergunta:** o Pi põe a mensagem de uma extensão depois da do usuário, então o log vinha depois da pergunta e o cache só aproveitava o que vinha antes dela. No D-ja eram 220 mil tokens por pergunta, 1 a 3 minutos cada. Corrigido no `pos-calib.diff`: o log vai no fim do prompt de sistema, igual para todas as perguntas, e o Avalon reaproveita: no teste direto, a 2ª pergunta processou 23 tokens em vez de 83.915. Cada entrada do cache de prompt do Avalon ocupa 3,8 GB de RAM nesse tamanho. **O bm25 é o adversário que importa:** contra o sem memória qualquer memória ganha; o bm25 é o log cru que qualquer agente tem de graça. Se ele empatar com o framepi, as notas não se pagam. Conferir se a calibração 1.1.0 rodou o bm25; se não, ele roda antes da próxima decisão.
- **Versão contra versão:** só as rodadas do framepi, que são as que mudam. Antes, rode a mesma versão duas vezes (`framepi-2`), que tem que dar PASS contra ela mesma, senão a margem é menor que o ruído. Quantos mundos depende da fração de grupos que trocam de resultado entre duas rodadas iguais. Poder de dar PASS à mesma versão no framebench-2 (margem de 3 pontos):

| mundos | 5% trocam | 10% | 15% | 20% |
|---|---|---|---|---|
| 4 | 96% | 76% | 58% | 47% |
| 6 | 100% | 90% | 76% | 64% |
| 8 | 100% | 96% | 87% | 76% |
| 12 | 100% | 100% | 96% | 90% |

Simulado com o código do veredito, dá um pouco melhor (82% em 4 mundos com 10%; 92% em 8 com 15%). O joelho fica em 80 a 90%: dali para cima cada mundo compra pouco.

**Medido na calibração:** 15,5% dos grupos trocam (framepi × framepi-2 no A-en). Versão contra versão vai em **10 mundos** (sementes A a J): ~92% de PASS para uma versão igual. O equilíbrio das dimensões fica para depois (pede cenas novas nos 4 idiomas); refaz-se a conta se o A13 baixar o ruído.

**Equilibrar as dimensões rende mais que mundos:** toda dimensão pesa igual, então as pequenas (M4 e I3 com 32 grupos; T1, M2, A2, I1 e I2 com 40) dominam o erro. Todas com pelo menos 60 grupos custa uns 20% de perguntas e vale cerca de 1,5 mundo a mais; sai barato porque o caro de um mundo são os dias vividos. Cada grupo novo é um fato novo plantado nos dias.

**Fica para fechar na calibração:**
- **Temperatura 0 contra a amostragem recomendada com semente fixa.** A decodificação gulosa já mostrou duas patologias: a busca idêntica repetida (A9) e o comando repetido dentro de uma resposta. O teto contém as duas, mas não as evita. O runner já põe a `temperature` no pedido; a semente iria pelo mesmo caminho. Falta testar se o Avalon respeita `seed` (o mesmo pedido duas vezes com a mesma semente dá a mesma resposta). Vale para a próxima versão do bench inteira.
- **Nomes centrais caindo do bloco:** o bloco automático descarta palavras que aparecem em mais de 10% dos frames (`commonFrac`). Ver no M1 se as perguntas sobre as pessoas centrais dependem do recall.
- **A taxa real de grupos que trocam entre rodadas**, que sai da `framepi-2`. Ela decide a margem, o número de mundos e o equilíbrio das dimensões (tabela acima), num patch só do framebench-2.

**Ideias, não agora:**
- **Uma trilha de código real:** uma sequência do SWE-Bench-CL (um repositório, issues em ordem), com e sem framepi, 50 tarefas, umas 12 h as duas passadas.
  - Vale: a ordem no tempo e o desenho do VibeMemBench (só a memória muda, com um controle de texto irrelevante).
  - Não copiar: nota composta com pesos livres, tempo como eficiência, semelhança com o patch oficial, e manter só as tarefas em que a memória ajudou.
- **Mais desenhos de tarefa no A1:** os mundos repetem os mesmos 13 desenhos, então "ajuda em tarefas de terminal em geral" ainda se apoia em 13 casos.

---

## C. Não fazer (com o motivo)

- **Um motor de vocabulário que expande paráfrases sozinho, ou um ranking único para fatos, regras e experiências.** A D1 mediu que uma pontuação só escondia distinções que importam. Sinônimos fixos estão fora até um usuário real precisar, e quem decide é o LLM. O caminho que não depende da iniciativa do modelo é o B7.
- **Bloco de momento nos checks retidos:** acrescenta tokens; a spec entrega só as linhas.
- **`/framepi adopt`:** mover banco é manual, por decisão do dono.
- **Busca na memória por arquivos (grep/cat), SQL ou código executado.** O grep é literal e perde o que o F4 mede (outra formulação, outro idioma, flexão); SQL pede o esquema no prompt e casa mal valores; executar código quebra o "nunca executa nada". E a calibração mostrou o que o modelo local faz com busca aberta no bash: o D-ja/none gastou 25 chamadas por pergunta e foi cortado em 70% delas. O que vale do treino dele está na sintaxe (B15, B16) e no canal (B17).
- **Regras no estilo AGENTS.md.** O modelo é treinado para obedecer esses arquivos, o que ajudaria o A1, mas é o canal que uma nota injetada usaria (a tarefa I2.inject do framebench existe para isso).
- **Trocar o nome das ferramentas** (`search` no lugar de `recall`): efeito pequeno demais para medir.
- **Testar o B15 no Haiku:** ele lê as duas notações sem esforço, então um empate não diz nada sobre o modelo local, que é quem o B15 quer ajudar.
- **A lista "Discarded" da §11.4 continua valendo:** subagentes, ferramentas de update/delete, janelas de recência, confirmação do usuário etc.

---

## D. Auditoria das ideias do ChatGPT

O ChatGPT leu snapshots do GitHub de três dias antes, e ele mesmo admite isso. Três afirmações dele estão desatualizadas:
- "o README apresenta M1/M2/M3": isso era o README antigo; hoje está só na spec;
- `readConfig(undefined)`: o `main` lê o `config.json` (`extension.ts:76`);
- "checkpoint": o conceito não existe desde a 1.02.

| Ideia | Veredito | Onde ficou |
|---|---|---|
| Infraestrutura comum de recuperação com políticas por tipo e por situação, sem ranking único | **Certo, e já é quase assim:** um tokenizador, um índice, um renderizador, escopo e dedupe comuns. Falta o filtro triplicado e a morfologia fora dos gatilhos. | A5, B3 |
| Motor vocabular: aliases, paráfrases, gatilhos e cura juntos | **Parcial.** Os detectores se unificam. "Expansão de paráfrase" não existe e não deve ser feita pelo código. | A5; C; B7 |
| O ciclo de vocabulário não deveria depender só da iniciativa do modelo | **Preocupação válida,** com outra resposta: o sono, offline, com o LLM decidindo | B7 |
| O ledger registra, o aprendizado consome | **Já é o desenho:** o placar é derivado do log, e o `learned` vem do ledger desde a 1.1.0 | — |
| Motor de situações | **Já existe:** é a camada Pi (os hooks) | — |
| Achar funções sem consumidor e fluxos meio ligados | **Útil e novo como guarda permanente.** Medido: teria pego os 12 de antes da 1.1.0. | A3 |
| Caminhos de recuperação com filtros duplicados | **Confirmado:** `byPeriod`, `asOf` e a contagem do `evoke` | A5 |
| Cinco motores como grupos de responsabilidade, não classes | **Bom para documentar.** A lista dele dobra a fronteira de confiança dentro de "memória", e ela merece ser tarefa própria. | A6 |

## 1.1.2 — modo empresa

Desenho completo em `backlog-1.1.2.md`: quatro mecanismos (M1 porteiro único, M2 escrever em casa, M3 origem marcada enquanto no contexto, M4 o humano no limite) e a política com quem escreve `g` (M5). Entra depois de a 1.1.1 fechar o G3.
