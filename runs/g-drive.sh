#!/bin/bash
# G — 1.1.0 (a árvore de trás) contra o candidato, em 10 mundos, duas rondas vizinhas por mundo.
#
# A ordem, do plano (fase G): alternar por mundo —
#
#   A-en 111c → 110b | B-pt 110b → 111c | C-ar 111c → 110b | D-ja 110b → 111c | … até J-pt
#
# Intercalado é por RODADA (um mundo inteiro), nunca por pergunta: o G3 é vivido, cada versão
# escreve a sua memória, e perguntas alternadas fariam as duas lerem a memória uma da outra.
#
# Depois, o `search` de novo no A-en, C-ar e D-ja (`q-search-b`), vizinho das rondas da 1.1.1:
# a memória que qualquer agente apanha de graça, medida no mesmo tempo que a nossa.
#
# Antes de cada ronda: o HEAD da árvore é o commit esperado — esperado FIXO no lançamento, não
# re-lido, para uma árvore que se mexa a meio da campanha parar a campanha —, nenhum ficheiro
# rastrejado modificado, e o servidor a responder. O `meta.json` de cada ronda escreve o commit
# da árvore, o do bench, quanto tempo o servidor tinha e quem lançou a ronda (`--note`).
#
# O veredito é `bench/runner/g-verdict.py`, commiteado ANTES da primeira ronda correr; a regra
# está escrita lá. Se um portão falhar, este script PARA: não há volta nem ronda de favor.
#
# Parar tem de ser DITO, e escrito num ficheiro. O cão de guarda relança o driver quando este
# morre, e não sabe distinguir duas mortes que se parecem: uma ronda cortada a meio (relançar é
# continuar) e um guarda que recusou a ronda (relançar 74 vezes é gastar 14 horas a fazer a
# mesma pergunta ao mesmo muro). O código 4 do `pi-run.ts` é o guarda; esse caso escreve
# `runs/g-drive.gate` e ninguém volta a lançar enquanto ele existir. As outras falhas contam
# três tentativas por ronda e depois escrevem o mesmo ficheiro.
#
#   cat runs/g-drive.gate       # por que é que a campanha está parada
#   rm runs/g-drive.gate        # depois de arranjar o motivo: o cão retoma
set -uo pipefail
#
#   bash runs/g-drive.sh        # detached; logs for runs/g-drive.log
#   touch runs/PAUSE            # devolve o slot do servidor a quem pergunta
set -uo pipefail
ROOT=/root/framepi
cd "$ROOT"
exec >> runs/g-drive.log 2>&1

M=avalon/qwen3.8-flash-next-avalon
CAND=/root/fp-111rc          # 111-rel: o candidato a publicar
BASE=/root/fp-110b           # bench/110b: 8286ee3 + o enxerto do runner, commiteado
CAND_WANT=$(git -C "$CAND" rev-parse HEAD)
BASE_WANT=$(git -C "$BASE" rev-parse HEAD)
WORLDS=(A-en B-pt C-ar D-ja E-en F-pt G-ar H-ja I-en J-pt)

SAY() { echo "== $* · $(date -u '+%Y-%m-%d %H:%M:%S')"; }

GATE=runs/g-drive.gate
STRIKES=runs/g-drive.strikes

strike() { # <chave> — quantas vezes esta ronda já falhou (as falhas contam por ronda, não em conjunto)
  local key=$1 n
  n=$(awk -v k="$key" '$1 == k { print $2 }' "$STRIKES" 2>/dev/null)
  n=$(( ${n:-0} + 1 ))
  { grep -v "^$key " "$STRIKES" 2>/dev/null; echo "$key $n"; } > "$STRIKES.new" 2>/dev/null && mv "$STRIKES.new" "$STRIKES"
  echo "$n"
}
forgive() { grep -v "^$1 " "$STRIKES" 2>/dev/null > "$STRIKES.new" 2>/dev/null && mv "$STRIKES.new" "$STRIKES"; }

busy() { # uma ronda viva? `runs/*/*/running.pid` não chega: os mundos do fb2 estão uma
         #directoría mais fundo, e um pid de uma ronda rebentada não ocupa o servidor.
  local p pid
  for p in $(find runs -name running.pid 2>/dev/null); do
    pid=$(cat "$p" 2>/dev/null)
    [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null && return 0
  done
  return 1
}

slot() { # um servidor, uma fila
  while busy; do sleep 60; done
  while [ -e runs/PAUSE ]; do SAY "runs/PAUSE existe — o slot é de quem pergunta"; sleep 120; done
}

preflight() { # <tree> <wanted HEAD> <label>
  local t=$1 want=$2 l=$3
  if [ "$(git -C "$t" rev-parse HEAD)" != "$want" ]; then
    SAY "PREFLIGHT $l: $(basename "$t") está em $(git -C "$t" rev-parse --short HEAD), esperava $(git -C "$t" rev-parse --short "$want")"
    return 1
  fi
  if [ -n "$(git -C "$t" status --porcelain --untracked-files=no)" ]; then
    SAY "PREFLIGHT $l: $(basename "$t") tem ficheiros rastreados modificados"
    git -C "$t" status --porcelain --untracked-files=no | sed 's/^/+ /'
    return 1
  fi
  if ! curl -s -o /dev/null http://127.0.0.1:8080/v1/models; then
    SAY "PREFLIGHT $l: o llama-server não responde"
    return 2   # 2 = não é culpa do mundo nem da árvore: volta a tentar-se
  fi
}

outcome() { # <código> <chave> — 0 continua; 1 para o driver; 2 tenta outra vez.
             # A distinção é o que faltou na noite em que 74 rondas morreram no guarda.
  local rc=$1 key=$2 n
  [ "$rc" = 0 ] && { forgive "$key"; return 0; }
  if [ "$rc" = 4 ]; then
    echo "$key: o guarda do sandbox recusou (código 4) — $(date -u '+%F %T')" > "$GATE"
    SAY "PORTÃO $key: o guarda recusa esta ronda; escreve $GATE e para — relançar não muda a resposta"
    return 1
  fi
  n=$(strike "$key")
  SAY "FALHA $key (código $rc, tentativa $n de 3)"
  if [ "$n" -ge 3 ]; then
    echo "$key: falhou $n vezes com o código $rc — $(date -u '+%F %T')" > "$GATE"
    SAY "PORTÃO: três tentativas em $key — $GATE escrito"
    return 1
  fi
  return 2
}

finished() { # <mundo> <label>
  local d="runs/fb2/$1/$2"
  [ -s "$d/answers.jsonl" ] && [ ! -e "$d/running.pid" ] && grep -q '"finished"' "$d/meta.json" 2>/dev/null
}

cost() { # <mundo> <label> — o que a ronda custou, na linha do fim e no registo versionado
  python3 - "runs/fb2/$1/$2" "$ROOT" <<'EOF'
import json, os, sys
d, root = sys.argv[1], sys.argv[2]
m = json.load(open(os.path.join(d, "meta.json"), encoding="utf-8"))
rows = [json.loads(l) for l in open(os.path.join(d, "answers.jsonl"), encoding="utf-8") if l.strip()]
cut = sum(1 for r in rows if r.get("capped"))
saves = sum(len(r.get("saves") or []) for r in rows)
print(f"{len(rows)} respostas · {cut} cortadas · {saves} saves · "
      f"commit {m.get('framepiCommit', '?')} · servidor {m.get('serverUptimeS', '?')} s")

# Uma linha por ronda, num ficheiro versionado: quem chega daqui a 40 horas vê o que correu,
# com que árvore e com que servidor, sem ter de abrir vinte `meta.json`.
part = d.split(os.sep)                      # runs · fb2 · <mundo> · <ronda>
out = os.path.join(root, "bench", "results", "1.1.1", "g-progress.tsv")
head = ["world", "round", "answers", "cut", "saves", "framepiCommit", "benchCommit",
        "serverUptimeS", "started", "finished"]
new = not os.path.exists(out)
row = [part[2], part[3], str(len(rows)), str(cut), str(saves),
       str(m.get("framepiCommit", "?")), str(m.get("benchCommit", "?")),
       str(m.get("serverUptimeS", "?")), str(m.get("started", "?")), str(m.get("finished", "?"))]
with open(out, "a", encoding="utf-8") as f:
    if new:
        f.write("\t".join(head) + "\n")
    f.write("\t".join(row) + "\n")
EOF
}
round() { # <mundo> <label> <tree> <wanted HEAD>
  local w=$1 l=$2 t=$3 want=$4
  if finished "$w" "$l"; then
    SAY "$w/$l já terminada — saltada"
    return 0
  fi
  slot
  while :; do preflight "$t" "$want" "$l"; rc=$?; [ $rc = 0 ] && break; [ $rc = 2 ] && { sleep 300; continue; }; return 1; done
  SAY "$w/$l a começar ($(git -C "$t" rev-parse --short HEAD), $(git -C "$t" rev-parse --abbrev-ref HEAD))"
  node --experimental-strip-types "$ROOT/bench/runner/pi-run.ts" \
       --world "$ROOT/runs/fb2/$w/world.json" --out "$ROOT/runs/fb2/$w/$l" \
       --model "$M" --system framepi --framepi "$t/src/pi/extension.ts" \
       --temperature 0 --thinking off --note "g:$w:$l"
  local oc; outcome $? "$w/$l"; oc=$?
  [ $oc = 1 ] && return 1          # portão: o driver pára e diz porquê
  [ $oc = 2 ] && return 0          # falhou uma vez: segue, o cão volta a esta ronda
  SAY "$w/$l acabada — $(cost "$w" "$l")"
}

search_round() { # <mundo> — bm25 + memory_search, sem framepi
  local w=$1 l=q-search-b
  if finished "$w" "$l"; then
    SAY "$w/$l já terminada — saltada"
    return 0
  fi
  while ! curl -s -o /dev/null http://127.0.0.1:8080/v1/models; do SAY "PREFLIGHT $w/$l: sem servidor — espero"; sleep 300; done
  SAY "$w/$l a começar (sistema search, sem framepi)"
  node --experimental-strip-types "$ROOT/bench/runner/pi-run.ts" \
       --world "$ROOT/runs/fb2/$w/world.json" --out "$ROOT/runs/fb2/$w/$l" \
       --model "$M" --system search --temperature 0 --thinking off --note "g:$w:$l"
  local oc; outcome $? "$w/$l"; oc=$?
  [ $oc = 1 ] && return 1
  [ $oc = 2 ] && return 0
  SAY "$w/$l acabada — $(cost "$w" "$l")"
}

SAY "G na fila: candidato $(git -C "$CAND" rev-parse --short HEAD) · trás $(git -C "$BASE" rev-parse --short HEAD) · 10 mundos"

i=0
for w in "${WORLDS[@]}"; do
  if (( i % 2 == 0 )); then
    round "$w" framepi-111c "$CAND" "$CAND_WANT" || { SAY "G parado em $w (frente)"; exit 1; }
    round "$w" framepi-110b "$BASE" "$BASE_WANT" || { SAY "G parado em $w (trás)"; exit 1; }
  else
    round "$w" framepi-110b "$BASE" "$BASE_WANT" || { SAY "G parado em $w (trás)"; exit 1; }
    round "$w" framepi-111c "$CAND" "$CAND_WANT" || { SAY "G parado em $w (frente)"; exit 1; }
  fi
  case "$w" in A-en|C-ar|D-ja) search_round "$w" || { SAY "G parado no search de $w"; exit 1; } ;; esac
  i=$((i + 1))
done

missing=0
for w in "${WORLDS[@]}"; do
  for l in framepi-111c framepi-110b; do finished "$w" "$l" || missing=$((missing + 1)); done
  case "$w" in A-en|C-ar|D-ja) finished "$w" q-search-b || missing=$((missing + 1)) ;; esac
done
if [ "$missing" -gt 0 ]; then
  SAY "passada acabada, faltam $missing rondas — o cão relança e elas são retomadas"
  exit 1
fi

SAY "veredito com a régua pré-registrada"
python3 "$ROOT/bench/runner/g-verdict.py" || SAY "g-verdict falhou"
SAY "G acabada"
