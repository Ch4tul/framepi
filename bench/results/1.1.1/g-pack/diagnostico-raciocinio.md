# A hora de raciocínio — as perguntas que cortavam, com e sem thinking

As perguntas são as que a ronda **cortou** no tecto de chamadas, voltadas a perguntar sobre a memória que a própria ronda deixou (`--replay`). Mesmo mundo, mesma memória, mesmas perguntas: só o raciocínio mudou (médio).

| mundo | lado | cortadas | cortadas com thinking | acertadas antes | acertadas depois | tempo mediano e custo, antes → depois |
|---|---|--:|--:|--:|--:|---|
| C-ar | 110b | 45 | 1 | 0 | 24 | 39 s · 25.3 chamadas · 10,359 tokens → 18 s · 5.1 chamadas · 6,618 tokens |
| C-ar | 111c | 8 | 0 | 0 | 6 | 49 s · 25.0 chamadas · 10,479 tokens → 15 s · 4.8 chamadas · 4,878 tokens |
| D-ja | 110b | 62 | 0 | 0 | 38 | 44 s · 25.2 chamadas · 15,262 tokens → 12 s · 4.1 chamadas · 4,220 tokens |
| D-ja | 111c | 15 | 0 | 0 | 8 | 52 s · 25.0 chamadas · 10,768 tokens → 13 s · 5.3 chamadas · 5,379 tokens |

**No total:** 130 perguntas cortadas → **1** voltam a cortar com raciocínio médio; acertadas **0 → 76** (76 passaram a acertar, 0 passaram a errar).

Lê-se com três ressalvas, e a terceira é a que limita a conclusão:

1. Uma pergunta cortada é pontuada como respondida sem resposta, por isso o 'antes' está perto de zero por construção — o número que importa é quantas deixam de cortar.
2. O replay é uma sessão nova: o prefixo em cache não é o da conversa original, por isso os tokens de conversa não se comparam; só as chamadas e os segundos.
3. **A memória do replay é a que a ronda deixou, não a que tinha quando a pergunta foi feita.** O `--replay` copia o `fp` inteiro, e nesse `fp` estão os notes que as outras perguntas do fim gravaram — no D-ja foram 88, no C-ar 119. Uma pergunta que no original vinha *antes* dessas notas tem, no replay, notas que não tinha. Por isso '76 de 130 acertam' é um tecto, não o efeito do raciocínio.

O que **não** é artefacto da memória é o custo: 129 de 130 deixam de bater o tecto de 25 chamadas e a mediana cai de 25 chamadas / 39‑52 s para 4‑5 chamadas / 12‑18 s. Isso diz que o corte não era falta de capacidade de resposta — era o modelo sem raciocínio a procurar sem parar. Para medir o efeito do raciocínio sem a memória emprestada era preciso um instantâneo da memória antes das perguntas do fim (o runner guarda `memory-mid` para as do meio; do fim não guarda) — fica no backlog.

