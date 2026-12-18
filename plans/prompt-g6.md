Li o G1h. A leitura está certa, e ela fecha a série de replays:
- **a base da 1.1.1 não perde memória:** 2 perdas estáveis em 234, as duas cortadas no teto, e sem as cortadas as diferenças ficam entre 0 e 1 ponto;
- **o teto é a maior perda e o maior ruído.**

**Regra dos replays daqui em diante:** duas rodadas de cada lado com o `mean-compare.py`, sempre com o placar sem as cortadas ao lado e a conta de cortadas.

**Decisões** (estão no `goal.md` e no `backlog-framepi.md` em anexo; leva para os docs):
- **O B3 entra na 1.1.1**, pela porta do G4: 0 → 10 de 13, com 0 regressões, e o replay neutro. Fica na `b3-affix-facts` até a branch da 1.1.1; não entra no G6, para o G6 ter uma mudança só.
- **O B22 fica fora do bench** (G4: 0 perguntas) e vai para a 1.1.2. Mesma coisa com o B21 (G5a: 0).
- **O B1+B2 e o B18 vão para a 1.1.2.** O G1c e o G1b não rodam. O replay não separa efeito pequeno com ruído de ±5 a ±9 por mundo, e texto de protocolo é a mudança mais arriscada que temos.
- **Novo: o A18, orçamento de busca com fechamento.** O motivo está no backlog. Em resumo: das 120 perguntas que o framepi cortou na calibração, o mesmo modelo sem ferramenta acertou 86 no full e 61 no bm25. A ferramenta tira dele a obrigação de responder. O A18 substitui o A9: no `r111s`, sem o A9, o C-ar cortou ~7 perguntas a menos.

Das tuas três opções para a GPU, fica outra ordem. A segunda rodada do B3 não precisa, porque a decisão veio da porta. A base repetida no A-en e no B-pt também não, porque o ruído já está medido e é o teto. O G3 vem logo depois do G6.

## 1. Já, na GPU

**`framepi-r111q2` no D-ja:** a base outra vez, com a mesma extensão e o mesmo drive do G1h. É a segunda rodada da base para o G6.

## 2. Em paralelo, o A18 na branch `111-a` (a partir da `111-q`)

- **O A9 sai:** a mensagem `nothing (same search as before)` e o `emptySearches`. O fechamento ocupa o lugar dele.
- **Estado por pedido,** zerado onde o `runCall` zera o `saved`:
  - `l.recalls`, o número de chamadas de `framepi_recall` no pedido (busca, `#n` e frame com buracos contam; o `framepi_remember` não conta);
  - `l.found`, um `Map` de id para `{ n, last }`: quantas respostas de busca deste pedido mostraram aquela nota, e em que chamada foi a última vez.
- **`C.recallBudget = 10`.** Enquanto `l.recalls < 10`, a busca roda normal, soma 1 em `l.recalls`, e cada id que aparece na resposta soma em `l.found`.
- **A 11ª chamada não busca.** Ela devolve o fechamento:
  - uma linha `no more searches in this request. What your searches found, most often first:`;
  - abaixo, as 12 notas com mais `n` (empate desfeito pelo `last` mais alto), renderizadas como numa resposta de busca, com `view.render`.

  Se `l.found` estiver vazio, a resposta é só `no more searches in this request. Your searches found nothing.`
- **Da 12ª chamada em diante,** só `no more searches in this request.`
- **Protocolo e descrições não mudam,** e não há contador na tela.
- **Testes:**
  - fechamento exatamente na 11ª chamada;
  - ranking por `n` e depois por `last`;
  - o caso vazio;
  - resposta curta depois do fechamento;
  - save não conta;
  - pedido novo zera tudo;
  - o A9 sumiu.

  Fixtures regravadas pelo TS (regra do A12, `tools/regen111.ts`), `npm test` e smoke.

## 3. G6, logo depois do `r111q2` do D-ja

- **Rodadas:** `framepi-r111a` e `framepi-r111a2` no C-ar e no D-ja, com a extensão da `111-a`. Temperatura 0, proxy 18081, checagem de `project`.
- **Compares (`mean-compare.py`):**
  - (r111q + r111q2) × (r111a + r111a2), em cada mundo e nos dois juntos, com e sem as cortadas;
  - r111s × r111a no C-ar.
- **Números de cada rodada:** placar inteiro, placar sem as cortadas, cortadas, fechamentos disparados e quantas dessas respostas saíram certas, chamadas por pergunta, segundos por pergunta, `FALSE_UNKNOWN` e I1 por classe.
- **Pacote pequeno `g6-pack`:** o `g6-resultado.md`, os compares, os números e as sessões de 10 perguntas em que o fechamento disparou e a resposta saiu certa e de 10 em que saiu errada.

**Critério:**
- as cortadas caem pela metade ou mais;
- o placar sem as cortadas não cai mais que 1 ponto;
- a média das duas rodadas não fica abaixo da base.

## 4. Depois do G6, sem esperar a minha leitura

- **Congelar o framebench-2:** tag `fb-2.0`, com a coluna das cortadas dentro.
- **Gerar os 10 mundos (A a J) com o framebench-2.** Os A a D da calibração são do framebench-1, com outras perguntas e outras sessões, e não servem para o G3.
- **Os braços de base do G3,** num drive com skip para o que já existir e o `meta.json` registrando a tag do bench:
  - a 1.1.0 (`/root/fp-110`) nos 10;
  - sem memória, bm25 e `search` em 4 (A a D);
  - full em 1 (A).

## 5. Uma pergunta

O **G2b** (a escrita do A17) e o **G2c** (a vizinhança do A16) chegaram a rodar? Se sim, manda os resultados. Se não, encaixa os dois, que levam minutos, num intervalo da GPU: eu preciso deles para a spec.
