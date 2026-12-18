Diagnóstico do G1 feito com o g1-pack. A queda vem do A13, não do A15, e de 3 partes dele:

1. **O conjunto fechado escondia notas.** O `byValue` casa o valor inteiro: `Traien` trazia 2 notas e dizia `all 2 · shown 2 of 2`, mas 26 notas têm a palavra (as de "Traien Bebemar"). Isso aconteceu em 157 de 209 buscas por nome.
2. **A linha de cobertura contava a pergunta inteira, com a instrução do bench.** No bloco aparecia `conversations 0 · answer 0 … all 0 · shown 4 of 116`, e 5 dos 14 "não sei" vieram sem nenhuma busca. Além disso, os zeros são de forma exata (`barco 0` com `barcos` na nota, `carro 0` com `car(...)`), por isso só o inglês não perdeu.
3. **A data em toda nota do recall abriu a caça à data.** Perguntas com `when`/`as_of` foram de 146 para 231. Em 48 das 69 perguntas cortadas, a resposta já estava na tela.

A correção está no `a13-rev.diff`, que vai em anexo:
- Sai a linha de cobertura do bloco e do recall; busca vazia volta a ser `nothing.`.
- Sai a data em toda nota; ela fica só nas versões.
- O conjunto fechado passa a ser o casamento da própria busca: até 3 palavras, todas presentes, no máximo 30 notas, com a linha `(all N with ...)`.
- Versões são notas da mesma relação que diferem em um valor só (o `diff` de `terms.ts`, o mesmo teste do save).

O diff foi feito sobre a `111-rc`, reconstruída do `g1-branch.diff` em cima da main `29d8e0b`. Ele passa no `tsc` e foi conferido nas memórias finais do A-en e do B-pt.

## O que fazer

1. Na `111-rc`, crie uma branch `111-rc2` e aplique: `git apply a13-rev.diff`. Faça commit.
2. Atualize os testes da branch que checam a linha `matches:`, o `byValue`/`byRel`/`countWords`, o `[noted]` em toda nota e o `claim`. Os novos formatos são:
   - busca vazia → `nothing.`;
   - busca curta (até 3 palavras) cujas palavras estão todas em 1 a 30 notas → `(all N with w1 w2)` seguido das notas, da mais antiga para a mais nova;
   - acima de 30 notas, a busca ranqueada de antes, sem cabeçalho;
   - `[noted AAAA-MM-DD]` só em notas da mesma relação que diferem em um valor, mostradas juntas, a mais nova primeiro.

   Rode `npm test`. Na main, com o diff aplicado, falham 12 testes que comparam contra o protocolo e a referência antigos; os testes da branch já cuidam disso.
3. Rode o **G1d**, igual ao G1, só com a `111-rc2`. Para cada mundo `W` dos 4:
   ```
   pi-run.ts --world runs/W/world.json --out runs/W/framepi-r111r --replay runs/W/framepi --framepi <111-rc2>/src/pi/extension.ts
   ```
   Use temperatura 0 e o mesmo modelo e proxy do G1.
4. Rode `framebench score` nas 4 rodadas e depois `framebench compare` com A = `framepi-r110` e B = `framepi-r111r`, os 4 mundos juntos.
5. Monte o **g1d-pack**, como o g1-pack, com r110 contra r111r:
   - `g1d-resultado.md`: a tabela por mundo (1.1.0 replay, r111, r111r) e o compare;
   - os números abaixo, para r110, r111 e r111r em cada mundo;
   - `g1d-calls.jsonl`;
   - as `qsessions` dos dois lados nas perguntas que o r110 acertou e o r111r errou, mais até 15 que só o r111r cortou;
   - o `.tsv` de índice.

   Os números de cada rodada por mundo:
   - perguntas cortadas no teto;
   - `FALSE_UNKNOWN`;
   - perguntas com alguma chamada com `when` ou `as_of`;
   - chamadas por pergunta;
   - respostas do recall com `(all N with`.

O critério está no `goal.md` (G1d): pelo menos empatar com a 1.1.0, nenhum mundo pior que −3, cortes ≤ 120, `FALSE_UNKNOWN` ≤ 1.1.0.
