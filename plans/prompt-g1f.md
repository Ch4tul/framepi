Li o G1e. O número está certo, mas a leitura do relatório não está. **A queda é a parte 1, não o tronco.**

- Os três braços da 1.1.1 (r111, r111r e r111p) ficam a ±0,6 um do outro, e todos a ~4,5 abaixo do r110. O que os três têm em comum **não é só o tronco: é a parte 1**. As duas regras de busca saíram em todos.
- O tronco não explica a queda:
  - o A9 disparou **4 vezes em 940 respostas** (r111r: 1 no A-en e 3 no C-ar; conta pelo texto `nothing (same search as before).` no `g1d-calls.jsonl`);
  - o radical japonês só age em japonês (`learn.ts` só acrescenta o mapa J; nada da lógica de terminações e começos mudou), e o A-en, o B-pt e o C-ar também caíram;
  - o `dbce79b` não muda comportamento.
- Os sinais batem com tirar as regras: I1 −21, `nothing.` 465 → 629, cortadas 112 → 162. "Uma vez mais com outras palavras" é o que fecha a busca de uma pergunta sem resposta.

**Decisão:** a parte 1 sai, e as duas frases ficam no PROTOCOL e na descrição do recall como na 1.1.0. O A13 acabou inteiro. Atualize o `g1e-resultado.md`, o `docs/GOAL-1.1.1.md` e o `docs/BACKLOG.md` com essa leitura. O `goal.md` em anexo já a traz, com o G1f.

Os dois bissects não precisam rodar. Em vez deles, uma corrida que confirma a base da 1.1.1 e serve de base para o G1c e o G1b:

## G1f — main + A15, com as regras (~3,5 h)

1. **Branch `111-q` a partir da main**, com:
   - o A15 (`lenient.ts`, o bloco do `relaxedParse`, os testes);
   - o `FB_PROJECT`;
   - o runner e a smoke com a checagem da memória (`b7deddc`).

   **Sem** a parte 1: o PROTOCOL e a `RECALL_DESCRIPTION` iguais aos da main. Rode o `npm test` e a smoke.
2. **Replays `framepi-r111q`** nos 4 mundos, como no G1e: temperatura 0, proxy 18081, e o `meta.json` tem de trazer o `project`.
3. **Compare r110 × r111q** nos 4 mundos juntos, e r111p × r111q, que é o efeito da parte 1 isolada.
4. **Pacote pequeno, como o do G1e:** o `g1f-resultado.md` e os números (cortadas, `FALSE_UNKNOWN`, `nothing.`, perguntas com data, chamadas por pergunta, I1) para r110, r111p e r111q.

**Critério:** r110 × r111q com o intervalo passando por zero ou acima.
- **Se empatar:** a base está limpa, e o G1c e o G1b passam a rodar sobre a `111-q`, comparando contra o `r111q`.
- **Se perder:** só então um bissect, começando pelo radical japonês **só no D-ja** (~1 h), que é o único item do tronco capaz de mexer num mundo inteiro.
