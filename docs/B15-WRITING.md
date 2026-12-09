# B15 — a escrita: o que o modelo manda quando tem de salvar

80 casos por braço (20 por tipo, 10 em inglês e 10 em português), bloco de 3 a 6 notas, chamada de ferramenta obrigada (`framepi_remember`), temperature 0. O parser do braço `hoje` é o `Memory.remember` do framepi; o do braço `py` é a gramática pequena do B15 (`runs/b15-ops-py.py`), sem `eval` nem `ast`.

| tipo | braço | casos | sem chamada | não parseia | operação certa | duplicata | id errado |
|---|---|---|---|---|---|---|---|
| nova | hoje | 20 | 0 | 0 | 18 | 0 | 0 |
| nova | py | 20 | 0 | 0 | 19 | 0 | 0 |
| atual | hoje | 20 | 0 | 1 | 8 | 7 | 0 |
| atual | py | 20 | 0 | 0 | 12 | 1 | 0 |
| retrat | hoje | 20 | 0 | 2 | 1 | 7 | 0 |
| retrat | py | 20 | 0 | 0 | 16 | 1 | 0 |
| parcial | hoje | 20 | 0 | 1 | 15 | 4 | 0 |
| parcial | py | 20 | 0 | 0 | 18 | 1 | 0 |
| **todos** | **hoje** | 80 | 0 | 4 | 42 | 18 | 0 |
| **todos** | **py** | 80 | 0 | 0 | 65 | 3 | 0 |

## Uma saída crua por tipo e braço (as três primeiras de `atual` estão no ESTADO)

**nova-00 · hoje · alvo #None · key 'flat white'** — certa
```
{"frames":["drink(who=Ana, what=oat flat white, where=home, when=2026-06-11)", "preference(what=drinks only oat flat white at home, who=Ana)"],"scope":"global"}
```

**nova-01 · hoje · alvo #None · key 'passport'** — certa
```
{"frames":["need(who=user, what=renew passport, deadline=2026-09)"]}
```

**nova-02 · hoje · alvo #None · key 'Nadia'** — certa
```
{"frames":["dentist(who=user, name=Nadia, when=2026-06-11)"],"scope":"global"}
```

**atual-00 · hoje · alvo #1 · key 'Porto'** — certa
```
{"frames":["#1: lives_in(who=Ana, where=Porto, when=2026-03)", "#2: works_at(who=Ana, org=Vasko)"]}
```

**atual-01 · hoje · alvo #2 · key 'Northwind'** — duplicata
```
{"frames":["#2: works_at(who=Bruno, org=Kalmar Press, since=2024, until=2026-06-11)", "works_at(who=Bruno, org=Northwind, since=2026-06-11)"]}
```

**atual-02 · hoje · alvo #3 · key 'sold'** — duplicata
```
{"frames":["#3: has_car(who=Inês, car=none, when=2026-06-11)", "sold(who=Inês, item=the old Polo, when=2026-06)"]}
```

**retrat-00 · hoje · alvo #1 · key None** — duplicata
```
{"frames":["sold(who=Inês, item=Polo, when=2026-06-11)", "#1: has_car(who=Inês, car=none)"]}
```

**retrat-01 · hoje · alvo #2 · key None** — errada
```
{"frames":["#2: cancelled(who=Bruno, name=the gym, when=2026-06-11)"]}
```

**retrat-02 · hoje · alvo #3 · key None** — duplicata
```
{"frames":["#3: lives_in(who=Otto, where=the flat on Rua do Alecrim, when=until 2026-06)", "lives_in(who=Otto, where=not the flat on Rua do Alecrim, when=2026-06-11)", "event(who=Otto, did=moved out of, where=the flat on Rua do Alecrim, when=2026-06)"]}
```

**parcial-00 · hoje · alvo #1 · key 'Porto'** — certa
```
{"frames":["#1: lives_in(who=Ana, where=Porto, since=2026-06)", "lives_in(who=Ana, where=Porto, since=2026-06-11, when=2026-06-11)", "lived_in(who=Ana, where=Portugal, since=2019, until=now)", "pet(who=Ana, kind=cat, same=unchanged)"]}
```

**parcial-01 · hoje · alvo #2 · key 'Northwind'** — duplicata
```
{"frames":["moved(who=Bruno, to=Northwind, when=2026-06-11)", "#2: works_at(who=Bruno, org=Kalmar Press, role=editor, since=2024)"]}
```

**parcial-02 · hoje · alvo #3 · key 'packed lunch'** — duplicata
```
{"frames":["meal(who=Otto, lunch=packed lunch, when=weekdays, with=Elin)"]}
```

**nova-00 · py · alvo #None · key 'flat white'** — certa
```
{"python":"f4 = preference(who=user, drink=\"oat flat white\", where=home)\n"}
```

**nova-01 · py · alvo #None · key 'passport'** — certa
```
{"python":"went(what=\"passport renewal\", who=\"user\", deadline=\"2026-09\", when=\"2026-06-11\")"}
```

**nova-02 · py · alvo #None · key 'Nadia'** — certa
```
{"python":"f6 = person(who=Nadia, role=dentist, note=\"new dentist\")\n"}
```

**atual-00 · py · alvo #1 · key 'Porto'** — certa
```
{"python":"\nf2 = works_at(who=Ana, org=Vasko)\nf1 = lives_in(who=Ana, where=Porto)\nwent(who=Ana, action=moved, to=Porto, when=\"2026-03\")\n"}
```

**atual-01 · py · alvo #2 · key 'Northwind'** — certa
```
{"python":"f2 = works_at(who=Bruno, org=\"Northwind\", since=\"2026-06\")"}
```

**atual-02 · py · alvo #3 · key 'sold'** — errada
```
{"python":"del f3"}
```

**retrat-00 · py · alvo #1 · key None** — certa
```
{"python":"del f1"}
```

**retrat-01 · py · alvo #2 · key None** — certa
```
{"python":"del f2\ncancelled(who=Bruno, what=\"gym membership\", when=\"2026-06\")"}
```

**retrat-02 · py · alvo #3 · key None** — certa
```
{"python":"del f3\nmoved_out(who=Otto, from=\"the flat on Rua do Alecrim\", when=\"2026-06\")"}
```

**parcial-00 · py · alvo #1 · key 'Porto'** — certa
```
{"python":"\nf1 = lives_in(who=Ana, where=Porto, since=\"2019\")\n"}
```

**parcial-01 · py · alvo #2 · key 'Northwind'** — duplicata
```
{"python":"f5 = lives_in(who=Bruno, where=\"Northwind\")\nf2 = works_at(who=Bruno, org=\"Kalmar Press\", role=editor, since=\"2024\")"}
```

**parcial-02 · py · alvo #3 · key 'packed lunch'** — certa
```
{"python":"\nf3 = meal(who=Otto, lunch=\"packed lunch\", when=weekdays, with_=Elin)\n"}
```

