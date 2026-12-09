# G2b — a escrita do A17: `f12 = …` e `del f12` no meio da notação de hoje

Os mesmos 80 casos do G2 (20 por tipo, 10 en / 10 pt), bloco de 3 a 6 notas, chamada de ferramenta obrigada, pelo `runs/nothink-proxy.py` (18081 → 8080), temperature 0. Três braços:

- **hoje** — o bloco do `View.render` (`#12 …`), o protocolo e a descrição do `framepi_remember` de hoje (`#12: frame` para editar, `retire: [ids]`), o parser de hoje (`Memory.remember`).
- **split** — o braço novo: o mesmo bloco, só com os ids escritos `f12`; o protocolo e a descrição de hoje com a linha de editar trocada por `edit it: f12 = lives_in(who=Ana, where=Porto)` e o `over: retire=[#12]` trocado por `over: del f12`; na descrição, `"f12 = frame" edits frame 12` e `retract: notes that are over, said the way you say them: del f12`. O parser é o de hoje, aceitando também `fN = relação(...)` (edita a nota N) e `del fN` (retira a nota N) — nada de gramática nova.
- **py** — o braço Python do G2 (a memória escrita como Python, parser do B15).

| tipo | braço | casos | sem chamada | não parseia | operação certa | duplicata | id errado |
|---|---|---|---|---|---|---|---|
| nova | hoje | 20 | 1 | 1 | 18 | 0 | 0 |
| nova | split | 20 | 1 | 2 | 18 | 0 | 0 |
| nova | py | 20 | 1 | 0 | 18 | 0 | 0 |
| atual | hoje | 20 | 0 | 1 | 10 | 4 | 0 |
| atual | split | 20 | 0 | 0 | 10 | 5 | 0 |
| atual | py | 20 | 0 | 0 | 11 | 3 | 0 |
| retrat | hoje | 20 | 0 | 0 | 1 | 6 | 0 |
| retrat | split | 20 | 0 | 1 | 4 | 0 | 0 |
| retrat | py | 20 | 0 | 0 | 17 | 2 | 0 |
| parcial | hoje | 20 | 0 | 1 | 16 | 3 | 0 |
| parcial | split | 20 | 0 | 1 | 15 | 4 | 0 |
| parcial | py | 20 | 0 | 0 | 18 | 1 | 0 |
| **todos** | **hoje** | 80 | 1 | 3 | **45** | **13** | 0 |
| **todos** | **split** | 80 | 1 | 4 | **47** | **9** | 0 |
| **todos** | **py** | 80 | 1 | 0 | **64** | **6** | 0 |

## O critério do G2b (goal.md)

> perto do braço Python (certas ≥ 60 de 80, duplicatas ≤ 5) e nenhuma saída que não parseia a mais que hoje.

| critério | split | resultado |
|---|---|---|
| certas ≥ 60 | 47 | **não passa** (hoje 45, py 64) |
| duplicatas ≤ 5 | 9 | **não passa** (hoje 13, py 6) |
| não parseia ≤ hoje | 4 vs 3 | **não passa** |

**Veredicto: o A17 tal como está no backlog não passa o portão do G2b.** Trocar só as duas linhas vale +2 notas certas e −4 duplicatas contra hoje, contra os +19 e −7 do braço Python — cerca de 1/9 do ganho. A retratação é onde se vê: hoje 1 de 20, split 4 de 20, Python 17 de 20. O modelo escreve na **língua do bloco**: com o bloco na notação de hoje, `del f12` é uma frase à margem; no braço Python a nota e a operação estão na mesma língua, e é isso que faz a retratação subir. É o aperto em que o G2 já tinha batido: a escrita só melhora com a leitura em Python, e a leitura em Python não ganha (−1,9, inconclusivo) e custa +1,3 a +1,7 tokens por nota.


## Três saídas cruas do split, em atualização

### atual-00 (en) — Ana moved to Porto in March, she still works at Vasko.

```
o modelo mandou: {"frames":["f1 = lives_in(who=Ana, where=Porto, when=2026-03)", "f2 = works_at(who=Ana, org=Vasko)"]}
o parser leu:     [["edit", 1, "f1 = lives_in(who=Ana, where=Porto, when=2026-03)"], ["dup", 2, "f2 = works_at(who=Ana, org=Vasko)"]]
veredicto:        certa
```

### atual-01 (en) — Bruno left Kalmar Press and joined Northwind.

```
o modelo mandou: {"frames":["works_at(who=Bruno, org=Northwind, since=2026-06-11)", "del f2"]}
o parser leu:     [["retire", 2, "#2 retired: works_at(who=Bruno, org=Kalmar Press, since=2024)"], ["create", null, "works_at(who=Bruno, org=Northwind, since=2026-06-11)"]]
veredicto:        duplicata
```

### atual-02 (en) — Inês sold the Polo, she has no car now.

```
o modelo mandou: {"frames":["f3 = has_car(who=Inês, car=none, when=2026-06-11)"]}
o parser leu:     [["edit", 3, "f3 = has_car(who=Inês, car=none, when=2026-06-11)"]]
veredicto:        errada
```


## Três saídas cruas do split, em retratação

### retrat-00 (en) — Inês sold the Polo and has no car at all.

```
o modelo mandou: {"frames":["f1 = no_car(who=Inês)", "del f1"]}
o parser leu:     [["retire", 1, "#1 retired: has_car(who=Inês, car=the old Polo)"]]
veredicto:        certa
```

### retrat-01 (en) — Bruno cancelled his gym membership.

```
o modelo mandou: {"frames":["f2 = subscription(who=Bruno, name=the gym, status=cancelled, when=2026-06-11)"],"retract":["del f2"]}
o parser leu:     [["retire", 2, "#2 retired: subscription(who=Bruno, name=the gym, when=monthly)"]]
veredicto:        certa
```

### retrat-02 (en) — Otto moved out of that flat, he does not live there any more.

```
o modelo mandou: {"frames":["f3 = lives_in(who=Otto, where=the flat on Rua do Alecrim, state=moved_out, when=2026-06-11)"]}
o parser leu:     [["edit", 3, "f3 = lives_in(who=Otto, where=the flat on Rua do Alecrim, state=moved_out, when=2026-06-11)"]]
veredicto:        errada
```

## Uma nota sobre a medida do G2

O conversor que tirava os textos do código (`runs/b15_texts.py`) cortava o `PROTOCOL` no primeiro acento grave, e o protocolo tem um acento grave escapado na linha de editar: os dois braços do G2 correram com o protocolo **partido aos 908 caracteres de 1 628** — faltava tudo o que vem depois de «edit it,». Corrigido, o braço de hoje sobe (42 → 45 certas) e o do Python fica-se (65 → 64). A conclusão do G2 não muda: o Python ganha a escrita e não ganha a leitura. E a leitura medida com a legenda de hoje (`b15-leitura.md`, −1,9) mediu um `hoje` coxo, portanto o prejuízo do Python na leitura é, se algo, **maior** do que se mediu.
