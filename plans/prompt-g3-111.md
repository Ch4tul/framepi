# Depois do G6b: o A18b entra, a 1.1.1 congela e fura a fila

Li o g6b-pack, inclusive as 26 sessões. O `goal.md` e o `backlog-framepi.md` anexos substituem os de `docs/`.

## Decisão

**O A18b entra.** O critério 3 fica 1 acima da régua no C-ar. Das 3 regressões:
- o `I1.204` do C-ar seguiu em laço até o teto nas duas rodadas novas: o texto não o soltou;
- o `M2.158` e o `F4.076` viraram "não sei" com a evidência na mão. É o preço de liberar o "não sei", contra ~13 acertos a mais por rodada em cada mundo.

**A 1.1.1 é a `111-rel` @ `4fc3725`:** A15, B3, A18, A18b, A7 e A12. Congelada: daqui até o release, só correção de bug, e cada correção com o seu próprio teste e registrada no pacote.

## O que fazer (sem pausa: entra quando o braço que estiver rodando terminar)

1. **O commit em toda rodada.** Se ainda não está feito, o runner grava no `meta.json` o commit da árvore da extensão (`git rev-parse HEAD`, com `-dirty` se houver mudança) e o do bench. Vale para os braços que faltam e para a 1.1.1.
2. **Árvore da 1.1.1:** `git worktree add /root/fp-111 4fc3725`. Rode o smoke da passada de release nela (`npm test`, `tsc` e o smoke do bench). Se algo falhar, pare e me mande o erro.
3. **A 1.1.1 fura a fila.** Quando o braço atual terminar, rode `framepi-111` (a extensão de `/root/fp-111`) nos 10 mundos do framebench-2, A a J, com o mesmo drive, o mesmo proxy, temperatura 0, `PAUSE` respeitado e `FB_PROJECT` conferido. Depois voltam os sistemas de comparação que faltam e o full no A-en.
4. **Os compares**, quando a 1.1.1 terminar:
   - `framepi-110` × `framepi-111` em cada mundo, e os 10 juntos, com o veredito do bench (não inferioridade, margem 3, bootstrap, Holm);
   - a tabela por dimensão;
   - o placar "core" (sem o M3).
5. **Números por rodada** (os dois braços, os 10 mundos), em tsv:
   - placar e placar sem cortadas;
   - cortadas, fechamentos e fechamentos certos;
   - chamadas e segundos por pergunta;
   - `FALSE_UNKNOWN`;
   - I1 por classe;
   - horas da rodada.
6. **Classificação**, assim que os sistemas de comparação terminarem: placar core de cada sistema nos mundos A a D, e `framepi-111` − `search` com intervalo, por mundo e nos 4 juntos.

## O g3-pack (pode vir em duas partes)

**Parte 1, logo que a 1.1.1 terminar:**
- os compares e os números;
- as perdas da 1.1.1 por mundo: lista das perguntas certas na 1.1.0 e erradas na 1.1.1, com o tipo de erro;
- 3 sessões de perda por mundo, dos tipos que mais aparecem;
- a árvore de aprendizado de cada rodada da 1.1.1;
- o `meta.json` de cada rodada.

**Parte 2, quando os sistemas de comparação terminarem:** a classificação.

Até a parte 1, não precisa me chamar: o servidor é do bench.
