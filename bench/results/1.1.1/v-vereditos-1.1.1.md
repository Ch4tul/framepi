# A escada do fechamento — as rondas do G6b, no mesmo subconjunto

As cinco rondas correm sobre a mesma memória gravada (replay de `runs/<mundo>/framepi`),
temperatura 0, thinking off, e limitadas à lista que o runner usou (`runs/g6b/only-<mundo>.txt`).
O que cada uma mudou, na ordem:

| ronda | o que o modelo leu no fechamento | árvore |
|---|---|---|
| `framepi-r111b` | `no more searches in this request` — a linha seguinte com o buraco `.:` | `111-ab` (A18b) |
| `framepi-r111b2` | o mesmo código, segunda vez — é a régua do ruído | `111-ab` (A18b) |
| `framepi-r111c` | `no more searches **for now**` — o texto do C1, literais | `111-ab` + C1/C2.1/C2.2 |
| `framepi-r111d` | `no more searches` — sem palavra de tempo | `111-ab` + C1/C2.1/C2.2 |
| `framepi-r111e` | `no more searches in this request` — as palavras medidas, sem o buraco | `111-ab` + C1/C2.1/C2.2 |

Critério (pré-registrado): cortadas ≤ as da melhor referência; acertos ≥ os da pior.

## C-ar · 74 perguntas em comum (de 77 da lista)

| ronda | cortadas | acertos | FALSE_UNKNOWN | I1 acertadas | chamadas | placar do bench | commit | tempo real |
|---|--:|--:|--:|--:|--:|--:|---|--:|
| `framepi-r111b` ref | 7 | 63.5 | 14 | 5/7 | 10.0 | 60.6 | `111-ab (111-a + A18b)` | 42 min |
| `framepi-r111b2` ref | 5 | 58.1 | 18 | 5/7 | 10.1 | 54.5 | `111-ab (111-a + A18b)` | 25 min |
| `framepi-r111c`  | 19 | 48.6 | 12 | 5/7 | 12.9 | 45.5 | `83ef6df+untracked` | 30 min |
| `framepi-r111d`  | 13 | 54.1 | 12 | 4/7 | 12.7 | 50.0 | `ec32d7d+untracked` | 40 min |
| `framepi-r111e`  | 5 | 58.1 | 19 | 7/7 | 10.3 | 59.1 | `ae0f5c2+untracked` | 22 min |
- **framepi-r111c**: cortadas 19 ≤ máx(7, 5) FALHA · acertos 48.6 ≥ mín(63.5, 58.1) FALHA → **FALHA** · perde 12, ganha 3 · perde: F2.026@end, F3.039@end, F3.041@end, F3.046@end, F4.051@end, F4.057@end
- **framepi-r111d**: cortadas 13 ≤ máx(7, 5) FALHA · acertos 54.1 ≥ mín(63.5, 58.1) FALHA → **FALHA** · perde 12, ganha 7 · perde: F1.006@end, F2.026@end, F3.041@end, F3.046@end, F3.048@end, F4.075@end
- **framepi-r111e**: cortadas 5 ≤ máx(7, 5) PASS · acertos 58.1 ≥ mín(63.5, 58.1) PASS → **PASS** · perde 7, ganha 5 · perde: F3.042@end, F3.046@end, M2.163@end, M4.186@end, M4.187@end, T1.093@end
- a banda das duas referências: cortadas 5–7, acertos 58.1–63.5

## D-ja · 67 perguntas em comum (de 67 da lista)

| ronda | cortadas | acertos | FALSE_UNKNOWN | I1 acertadas | chamadas | placar do bench | commit | tempo real |
|---|--:|--:|--:|--:|--:|--:|---|--:|
| `framepi-r111b` ref | 8 | 62.7 | 10 | 5/7 | 10.8 | 60.3 | `111-ab (111-a + A18b)` | 27 min |
| `framepi-r111b2` ref | 5 | 70.1 | 11 | 6/7 | 9.5 | 68.3 | `111-ab (111-a + A18b)` | 25 min |
| `framepi-r111c`  | 25 | 52.2 | 4 | 3/7 | 14.6 | 50.8 | `83ef6df+untracked` | 32 min |
| `framepi-r111d`  | 22 | 50.7 | 7 | 3/7 | 14.4 | 47.6 | `ec32d7d+untracked` | 32 min |
| `framepi-r111e`  | 5 | 71.6 | 8 | 4/7 | 9.8 | 71.4 | `ae0f5c2+untracked` | 17 min |
- **framepi-r111c**: cortadas 25 ≤ máx(8, 5) FALHA · acertos 52.2 ≥ mín(62.7, 70.1) FALHA → **FALHA** · perde 11, ganha 2 · perde: F2.015@mid, F3.035@end, F3.045@end, F3.047@end, F3.049@end, I1.196@end
- **framepi-r111d**: cortadas 22 ≤ máx(8, 5) FALHA · acertos 50.7 ≥ mín(62.7, 70.1) FALHA → **FALHA** · perde 10, ganha 0 · perde: F2.015@mid, F2.031@mid, F3.036@end, F3.045@end, F3.047@end, I1.196@end
- **framepi-r111e**: cortadas 5 ≤ máx(8, 5) PASS · acertos 71.6 ≥ mín(62.7, 70.1) PASS → **PASS** · perde 3, ganha 4 · perde: F3.047@end, I1.196@end, M2.157@end
- a banda das duas referências: cortadas 5–8, acertos 62.7–70.1

## Leitura

As três rondas novas correm na mesma árvore com as mesmas duas mudanças — o contador por
acto de trabalho e a resposta de busca que é só texto a não levar `details.hashes` — e
diferem entre si **só no texto do fechamento**. Nenhuma destas sessões contém uma chamada
que altere o workspace, por isso o contador comporta-se como o antigo: o que se vê aqui é
palavra, não mecânica.

- `for now` (r111c) custa 10 a 15 pontos e triplica as cortadas: lê-se como "ainda não".
- tirar a palavra de tempo (r111d) recupera parte, mas não chega.
- as palavras que o G6b mediu, **sem o buraco na linha seguinte** (r111e), passam nos dois
  mundos e em todos os eixos: cortadas no fundo da banda, acertos dentro dela no C-ar e
  acima dela no D-ja, menos chamadas por pergunta, e o placar do bench o melhor do D-ja.

Ou seja: o buraco `request.: answer` não fazia parte do efeito — era mesmo um bug — e o
conserto dos hashes (C2.1) não custou nada medível nestas sessões.
