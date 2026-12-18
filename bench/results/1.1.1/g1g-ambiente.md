# Ambiente: mudou alguma coisa entre 9/12 13:00 UTC (o r110) e hoje?

Medido no processo, não de memória:

| o que | estado | o que quer dizer |
|---|---|---|
| `llama-server` (pid 3) | `ELAPSED 5-09:11:46`, arrancado ~**7/12 11:39** | o MESMO processo que serviu o r110 a 9/12; nunca foi reiniciado, logo as flags são as mesmas |
| contêiner | `/proc/uptime` 5,4 dias | mesmo boot desde 7/12 |
| `runs/nothink-proxy.py 18081 8080` (pid 228982) | arrancado **8/12 13:36:46**, 4 d 7 h | o mesmo proxy, sem reinício |
| flags em curso | `-c 262144 -b 9536 -ub 9536 -fa on -ctk q8_0 -ctv q4_0 --jinja --parallel 1 --spec-type draft-mtp --spec-draft-n-max 2 -ubd 256 -md MTP/… --ctx-checkpoints 48 --cache-ram 4096` | registadas aqui; como o processo não reiniciou, foram estas que serviram o r110 |
| o runner | o r110 (9/12 14:57) correu com o `pi-run.ts` de `3249c33` (09/12 01:02); hoje corre com o de `90ccc56` | a única diferença é o `FB_PROJECT` e o `--only`; nenhuma mexe no que é enviado ao modelo — e o `project` do r110 e do r110b é o mesmo, o que prova que a memória é a mesma |

**Conclusão:** nada no servidor, no contêiner, nas flags ou no proxy mudou entre as duas medições. O
que separa o r110 do r110b é só a tiragem do modelo (temperatura 0, mas o contexto de cada pergunta
muda com a primeira resposta diferente).
