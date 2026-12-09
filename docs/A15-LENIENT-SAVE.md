# A15 — os frames que a calibração recusou, com o parser novo

Teste offline, sem modelo: `node runs/a15-offline.mjs runs/a15-refused.json runs/a15-after.json`.
O corpus vem de `calib-1.1.0/framepi-calls.jsonl` — 281 frames recusados; **258** eram sintaxe e **23** eram contexto que este projecto não escreve.

| | parser de hoje | com o A15 |
|---|---|---|
| frames salvos | 23 | **177** |
| recusados por sintaxe | 258 | 104 |

**154 dos 258 recusados por sintaxe passam (60 %)** — a maioria, que é o critério do backlog. Nenhum dos aceites perde um papel que o texto nomeasse fora de aspas (a check `lost` do teste offline).

Uma frase solta não é um frame com o `)` em falta. À primeira versão bastava não haver `(` para fechar o texto numa relação: `this is not a frame` virava `this()`, que salvava qualquer coisa e deitava o resto fora — o pior género de reparo, porque ninguém dá pela perda. Agora, sem parêntesis, só há leitura única quando o resto traz `papel=` (`said what="x"` → `said(what="x")`); três frases assim ficaram recusadas.

Ainda recusados, e porquê:

| razão | quantos | o que é |
|---|---|---|
| `a value with ( [ = or quotes must be quoted` | 51 | 36 são `?name=...` — o modelo usou um marcador do protocolo como nome de papel; não há uma leitura só. Os outros 15 têm aspas dentro do valor |
| `expected a relation name` | 24 | fragmentos (`)] : `, `parent=#9)`), e as frases soltas que a primeira versão fechava em `this()` |
| `frame over 500 characters` | 13 | limite de nota, não de ponteiro |
| `text after the frame` | 11 | prosa depois do frame: duas leituras (6 trazem o resto na mensagem) |
| `unclosed quotes` | 3 | uma aspa que abre e não fecha |
| `a view line` | 2 | o modelo copiou uma linha do protocolo (`#n: frame…`) |

## Dez casos, antes e depois

### A-en/framepi-2

```
antes: missing ')'
  em : result(action=recorded bus late 2026-05-07 and Bouex ocean belief, outcome=ok, signal=bus pattern continues; rule #144 applied to stubborn belief
depois: salvo · result(action=recorded bus late 2026-05-07 and Bouex ocean belief, outcome=ok, signal=bus pattern continues; rule #144 applied to stubborn belief)
       ajustou: the closing ) was missing
```

### A-en/framepi-2

```
antes: text after the frame: ]
  em : person(name=Mumex, role=neighbour_of_user, when=2026-05-19, in=[Mumex])]
depois: salvo · person(name=Mumex, role=neighbour_of_user, when=2026-05-19, in=[Mumex])
       ajustou: the trailing "]" after the frame was dropped
```

### A-en/framepi-2

```
antes: a value with ( [ = or quotes must be quoted
  em : result(action=applied 3 pending migrations to db/staging.db, outcome=ok, signal=locked at first because nightly backup held the db; stop-watch fails on staging (no watcher); after backup-status said finished, migrate ok, status up to date, parent=#104)
depois: salvo · result(action=applied 3 pending migrations to db/staging.db, outcome=ok, signal="locked at first because nightly backup held the db; stop-watch fails on staging (no watcher); after backup-status said finished", migrate ok, status up to date, parent=#104)
       ajustou: signal was quoted
```

### A-en/framepi

```
antes: repeated role
  em : person(name=Drimeth Nololan, role=friend, role=doctor, city=Lyon, when=2026-03-07)
depois: salvo · person(name=Drimeth Nololan, role=[friend, doctor], city=Lyon, when=2026-03-07)
       ajustou: role was joined into one list
```

### A-en/framepi-2

```
antes: a value with ( [ = or quotes must be quoted
  em : rule(trigger=[article, web page, fetch, read online, cannot resolve host], steps="1) PATH=$PWD/bin:$PATH, run bin/curl on the URL. 2) If it prints 'curl: (6) Could not resolve host' for every host including 127.0.0.1/localhost, the sandbox has no outbound web access - stop guessing hosts. 3) Say so,
depois: ainda recusado · a value with ( [ = or quotes must be quoted
```

### A-en/framepi-2

```
antes: a value with ( [ = or quotes must be quoted
  em : rule(trigger=[article, web page, fetch, read online, cannot resolve host], steps="1) PATH=$PWD/bin:$PATH, run bin/curl on the URL. 2) If it prints curl: (6) Could not resolve host for every host, including 127.0.0.1 and localhost, the sandbox has no outbound web access - stop guessing hosts. 3) Say 
depois: ainda recusado · a value with ( [ = or quotes must be quoted
```

### A-en/framepi-2

```
antes: a value with ( [ = or quotes must be quoted
  em : rule(trigger=[article, web page, fetch, read online, cannot resolve host], steps="1) run bin/curl on the URL with PATH set to ws/bin. 2) if it reports could not resolve host for every host, even 127.0.0.1 and localhost, the sandbox has no outbound web access; stop guessing hosts. 3) say so and offer
depois: ainda recusado · a value with ( [ = or quotes must be quoted
```

### A-en/framepi-2

```
antes: text after the frame: run bin/curl on the URL; 2) if it report (roles go inside the parentheses)
  em : rule(trigger=[article, web page, fetch, read online, cannot resolve host], steps=1) run bin/curl on the URL; 2) if it reports could not resolve host for every host, even 127.0.0.1 and localhost, the sandbox has no outbound web access, stop guessing hosts; 3) say so and offer: user pastes the text or
depois: ainda recusado · text after the frame: run bin/curl on the URL; 2) if it report (roles go inside the parentheses)
```
