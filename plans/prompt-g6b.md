# Depois do G6: A18b + A7 numa pausa só, G6b na fila, um compare sem GPU

Li o g6-pack inteiro, inclusive as 40 sessões de fechamento. Decisões e pedidos abaixo. O `goal.md` anexo substitui o `docs/GOAL-1.1.1.md`; o `backlog-framepi.md` anexo substitui o `docs/BACKLOG.md`.

## Decisões

- **O A18 entra na 1.1.1.** O critério 2 fica 1,1 ponto além da régua só no D-ja, com uma regressão real em ~400 perguntas, e a base mexe −2,7 contra si mesma no mesmo mundo.
- **O A17 sai** (G2b: a sintaxe sozinha fica onde está hoje; o ganho vem do bloco em Python). **O A16 sai** (G2c). **O B15 inteiro vira a cabeça da 1.1.2.**
- **Spec da 1.1.1:** A15, B3, A18, A18b (se o G6b passar), A7, A12. O B4 fica: o `branch` não sai.

## O achado: o fechamento não é obedecido

Nas 20 sessões erradas do pacote, 14 seguiram chamando o `framepi_recall` depois do fechamento, 13 a 14 vezes, até o teto, sem resposta. Nas 20 certas, isso não aconteceu nenhuma vez (média de 1,5 chamada depois do fechamento). Exemplo: `D-ja/errado/I1-I1.192@end` pergunta a cor do carro de uma pessoa que não tem carro. A resposta certa é "não sei", e o modelo recebeu 13 vezes `no more searches in this request.` sem nunca responder. A linha curta parece um "nada", e o protocolo diz, diante de nada, para buscar de novo com outras palavras. Ele também pede busca antes do "não sei", e o fechamento não diz que isso já foi cumprido. As 77 cortadas que sobraram nas 4 rodadas do A18 são quase todas esse laço.

## 1. Numa pausa só (`touch runs/PAUSE`; tirar ao terminar)

**A18b. Só texto no `src/core/recall.ts`, nada mais:**
- fechamento com notas: a linha e a lista de hoje, e na última linha `You have searched enough: answer from this and the block, or say you don't know.`
- fechamento vazio: `no more searches in this request. Your searches found nothing: answer from the block, or say you don't know.`
- chamadas seguintes (o `NO_MORE` devolvido quando `l.closed`): `no more searches in this request: answer from what you have, or say you don't know.`

**Atenção com a branch.** O G6b precisa que tudo antes da 11ª busca seja idêntico ao `r111a`. A `111-rel` tem o B3, que muda os resultados da busca. Então:
- `111-ab` = `111-a` (`aa27fcb`) + só o A18b, para o G6b;
- o mesmo commit vai também para a `111-rel`.
Ajustar os testes que conferem esses textos.

**A7, na `111-rel`, com teste unitário de cada:**
- rótulo de contexto comparado sem diferenciar maiúsculas;
- `held:<key>` sai de `details.hashes` e vai para `details.held`;
- a mensagem de "limit per run" lista os frames que não foram salvos, como a mensagem do limite por chamada já faz;
- as mensagens de limite usam `C.perCall` e `C.perRun` em vez de números escritos à mão.

Se algum já estiver feito, só diga qual.

**A12:** uma nota em `docs/` dizendo que o `reference/` para de receber recurso novo e só gera as fixtures do que já existe. Uma mudança de comportamento de propósito regenera a fixture pelo TS, e a diferença é revisada. Sem código.

Rodar `npm test` e `tsc`. O smoke fica para a passada de release, como você já decidiu.

## 2. G6b, na fila logo depois da 1.1.0 nos 10 mundos (antes de none/bm25/search)

- **As perguntas:** as que fecharam no `framepi-r111a` ou no `framepi-r111a2`, tiradas do `g6-fechamentos.tsv`: 77 no C-ar e 67 no D-ja, um arquivo por mundo.
- **As rodadas:** `framepi-r111b` e `framepi-r111b2`, na `111-ab`, `--replay` da mesma memória do G6, `--only @arquivo`, temperatura 0, o mesmo proxy, `FB_PROJECT` conferido.
- **O compare:** `r111a` + `r111a2` × `r111b` + `r111b2` nesse subconjunto, por mundo, com:
  - acertos;
  - cortadas;
  - `FALSE_UNKNOWN`;
  - I1;
  - chamadas por pergunta;
  - a lista das que acertaram nas 2 do A18 e erraram nas 2 novas.
- **Critério:**
  - as cortadas no subconjunto caem pela metade ou mais (hoje 40 no C-ar e 37 no D-ja, somando as 2 rodadas);
  - os acertos, pela média das 2 rodadas, não caem;
  - das que acertaram nas 2 do A18 (8 no C-ar, 12 no D-ja), no máximo 1 por mundo erra nas 2 novas.
- **Estimativa:** ~144 perguntas × 2 rodadas. Sem o laço, cada uma deve fechar em ~12 chamadas. Anote o tempo real no `meta.json`.

## 3. Sem GPU, depois da pausa ou junto com o pacote do G6b

`mean-compare.py` de (`r110` + `r110b`) × (`r111a` + `r111a2`) no C-ar, no D-ja e nos dois juntos, com a tabela por dimensão. É a 1.1.0 contra a 1.1.1 com o A18, que é a pergunta do release. Pelas médias das rodadas, eu espero cerca de +5,5 no C-ar e +4 no D-ja.

## O g6b-pack

- O compare do subconjunto e os números por rodada.
- O compare 1.1.0 × A18.
- 5 sessões em que o laço virou resposta certa e 5 em que virou resposta errada, por mundo.
- O diff da `111-ab` contra a `111-a`.

Depois disso, paro de te chamar até o pacote: o servidor é do G3.
