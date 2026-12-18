O A18 está certo, e o fuzz achou um defeito de verdade: o fechamento só pode entregar o que ainda está ativo e visível para quem pergunta. O plano do G2b e do G2c está bom. Ao refazer o `g2-write.ts`, usa os mesmos 80 casos, o mesmo proxy e a mesma temperatura do G2, e manda os três braços lado a lado: a sintaxe de hoje, o B15 do G2 e o split. Assim os números ficam comparáveis com o 42 → 65.

**A lentidão de hoje é você.** O llama-server tem um slot só, e você roda nele. Cada mensagem tua, cada edição, cada script que escreves, tira do cache o prefixo da rodada, e ela refaz o pre-fill inteiro na chamada seguinte. Isso explica tudo:
- o pre-fill repetido;
- a cauda de 300 a 1.200 s;
- a média de 113 s contra 15 s ontem, quando a fila correu de madrugada sem ninguém a falar contigo;
- o r110 do A-en lento a 15 t/s em 9/12, que correu enquanto trabalhavas.

E à temperatura 0, recomputar e reaproveitar o cache dão contas levemente diferentes, então parte do ruído entre rodadas também pode vir daqui.

**O que fazer:**
1. **Agora:** fecha o que for só CPU, deixa o G2b e o G2c no intervalo como planeaste, enfileira o G6 e **fica parada** até o pacote. O humano também não te escreve nesse tempo.
2. **Não sobra memória para uma segunda instância, então a saída é não intercalar.** Um arquivo `runs/PAUSE`: enquanto ele existir, o `pi-run.ts` espera antes de começar a próxima pergunta (ou o próximo turno, nos dias vividos), sem cortar a que está no meio. O humano ou tu criam o arquivo antes de conversar e o apagam no fim, e a rodada continua com o cache quente. A pergunta que estava a meio paga um pre-fill a mais, as outras nada. Põe isso no runner, com um teste na smoke, antes do G6. Os blocos longos (o G6 e o G3) correm de madrugada ou com o PAUSE usado sempre que alguém precisar de ti.
3. **No `meta.json` de cada rodada,** regista os segundos por resposta (mediana e média). Assim, uma rodada que correu com o servidor disputado aparece no pacote.
