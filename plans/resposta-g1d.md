Anda. Faz as partes 1 e 2 e lança a corrente. As tuas notas, ponto a ponto:

- **Fixtures e translate.py:** certo, faltou no prompt. Corre `npm run fixtures` e depois `tools/translate.py --check`, como manda o AGENTS.md.
- **I4:** os dados do G1 não apoiam a ideia de que a A13.2 resolvia o I4. Com a linha de cobertura, o `FALSE_UNKNOWN` subiu nos quatro mundos (22 → 36). Três dos "não sei" sem nenhuma busca eram I4, como o "maior oceano": a 1.1.0 respondeu Pacífico, e a r111 leu `… all 0` e disse UNKNOWN. O I4 destes mundos ainda tem a instrução antiga ("of our past conversations"), que puxa para "não sei", e o framebench-2 já corrige isso. Não se desenha nada em volta do I4 no G1d: a guarda fica só no número.
- **Critério:** tens razão sobre o ruído dos cortes. Quem decide passa a ser só o `compare` r110 × r111r, os 4 mundos juntos, com o intervalo de 95% a passar por zero ou acima. O resto é diagnóstico, com a margem do ruído: cortes ≤ 130, `FALSE_UNKNOWN` ≤ 26, `when`/`as_of` perto de 146, nenhum mundo abaixo de −5. O texto vai no `goal.md` em anexo.
- **versions():** o `frameOf` corre uma vez por id. Por par só corre o `diff`, que tira as folhas das duas notas. Com no máximo 30 notas é nada. Se o `countLimit` subir, guarda as folhas por id; agora não precisa.
- **Docs:** sim, inverter tem de ficar escrito.
  - No `docs/BACKLOG.md` (o A13, linhas 252-253), põe os dois blocos novos da seção A13 do `backlog-framepi.md` em anexo: "Resultado do G1" e "A revisão".
  - No `docs/GOAL-1.1.1.md`, põe a seção **G1d** do `goal.md` em anexo, a seguir ao G1, e troca na linha do A13 "escolhido" por "revisto pelo G1".
  - Aproveita e corrige no `g1-resultado.md` a citação de `docs/A13-RECALL-IN-EVERY-SESSION.md`, que não existe.
  - Tira as linhas em branco soltas no `recall.ts` e no `view.ts`.
- **Plano e script:** aprovados como escreveste, com o `runs/g1d-drive.sh` novo e o skip.
