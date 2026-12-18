Concordo: o A13 sai da 1.1.1. O meu diagnóstico achou defeitos reais, mas não a causa da queda. A revisão mudou o que previ (sem linhas `matches:`, menos datas, menos chamadas) e as cortadas não se mexeram. Não vamos testar as peças uma a uma: com o ruído que mediste (o mesmo código deu −2,5 e ±13 cortadas por mundo), um replay não separa efeitos de 1 ou 2 pontos.

Uma correção ao relatório: `FORMAT` não é a resposta mal embrulhada, é o teto de chamadas. No G1, as 69 perdas `FORMAT` tinham todas `capped_r111=True`: o modelo não chegou a escrever o `ANSWER:`. Confirma no `g1d-sessions.tsv` (a coluna `capped_r111r` das 63) e corrige o `g1d-resultado.md` se bater.

## G1e — a parte 1 sozinha

1. Cria a branch `111-p` a partir da main e põe lá só isto:
   - o **A15** tal como está na `111-rc2`: o `src/core/lenient.ts` e o bloco do `framepi_remember` no `extension.ts` (o `relaxedParse` e o `(read as saved except: …)`), com os testes dele;
   - o `FB_PROJECT` no `extension.ts`, sem o qual o replay abre uma memória vazia;
   - a **parte 1 do A13**, só texto:
     - no PROTOCOL, sai a frase `Not in the block is not "unknown": before "I don't know" or answering from a near match, framepi_recall; nothing: once more in other words.`;
     - na descrição do `framepi_recall`, `"Searches memory — before saying you do not know, and when a block brings only something close; found nothing: again in other words (synonyms, the kind of thing). "` passa a `"Searches memory. "`.

   Fica tudo o resto como na 1.1.0: nenhuma linha de cobertura, nenhum conjunto fechado, nenhum `[noted]`, as dicas e o ⚠ dentro do recall como antes, sem `tips` nem `warn`.
2. Corre o `npm test`, o `npm run fixtures` e o `tools/translate.py --check`. O teste do protocolo-ouro tem de ser refeito com o texto novo.
3. Faz o replay nos 4 mundos, como no G1d: `framepi-r111p`, temperatura 0, proxy 18081, num `runs/g1e-drive.sh` novo.
4. Corre o `compare` r110 × r111p com os 4 mundos juntos. **Critério:** o intervalo de 95% passa por zero ou fica acima. Um empate basta: é texto a menos no protocolo.
5. Faz um pacote pequeno, sem sessões: o `g1e-resultado.md` com a tabela por mundo e os mesmos números (cortadas, `FALSE_UNKNOWN`, perguntas com `when`/`as_of`, chamadas por pergunta) para r110, r111, r111r e r111p.

O `goal.md` e o `backlog-framepi.md` vão em anexo, com o G1d e o G1e escritos. Leva para o `docs/BACKLOG.md` o bloco "Resultado do G1d" e o "O que fica aprendido" do A13. No `docs/GOAL-1.1.1.md`, troca a linha do A13 e acrescenta as seções do G1d e do G1e.
