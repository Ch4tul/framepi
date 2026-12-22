#!/bin/bash
# G — o cão de guarda da campanha. Quarenta horas de GPU não podem depender de alguém
# acordado, e muito menos de alguém a dar prompts.
#
#   · relança o driver se ele morrer com rondas por correr — o driver salta rondas
#     terminadas e pára à primeira falha, por isso relançar é continuar, não repetir;
#   · NUNCA relança com `runs/g-drive.gate` escrito: um portão (o guarda do sandbox, três
#     tentativas numa ronda) é uma resposta, não uma morte. Foi isto que faltou: em D-ja o
#     guarda recusou a mesma ronda 74 vezes e o cão relançou 73, porque ver o driver morto
#     com rondas por acabar era, para este script, sempre "continua". Catorze horas de GPU
#     e nenhuma pergunta feita ao modelo.
#   · não relança se `runs/PAUSE` existir (o slot é de quem pergunta), se o veredito
#     estiver decidido, ou se o motivo da morte for a campanha ter acabado;
#   · se o servidor não responder, espera em vez de rebentar contra ele de dez em dez
#     minutos — uma ronda que falha por falta de modelo não é um resultado;
#   · diz se a ronda viva avança: uma ronda com `running.pid` cujo `ingest.jsonl` não
#     cresce há duas horas está presa, e isso tem de estar escrito num ficheiro, não
#     descoberto três dias depois.
#
# Tudo o que este script faz é ler e lançar. Não mata rondas, não apaga nada, não publica
# nada. O veredito é `bench/runner/g-verdict.py`, chamado pelo próprio driver no fim.
#
#   bash runs/g-watch.sh      # detached; log em runs/g-watch.log
set -uo pipefail
ROOT=/root/framepi
cd "$ROOT"
exec >> runs/g-watch.log 2>&1   # sem isto, o cão grita para /dev/null e ninguém sabe que esteve lá
SAY() { echo "== $* · $(date -u '+%Y-%m-%d %H:%M:%S')"; }
VERDICT=bench/results/1.1.1/g-verdict.md
STOP_AT=$(( $(date +%s) + 46 * 3600 ))   # a campanha cabe aqui; se não couber, o cão sai e diz

decided() { # a régua escreve `VEREDITO: PASS|FAIL|NAO_DECIDIDO` numa linha só
  [ -s "$VERDICT" ] && grep -Eq "^VEREDITO: (PASS|FAIL)$" "$VERDICT"
}

driver_alive() { pgrep -f "bash runs/g-drive.sh" >/dev/null 2>&1; }

round_alive() {
  local p pid
  for p in $(find runs/fb2 -name running.pid 2>/dev/null); do
    pid=$(cat "$p" 2>/dev/null)
    [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null && return 0
  done
  return 1
}

server_up() { curl -s -o /dev/null --max-time 20 http://127.0.0.1:8080/v1/models; }

SAY "cão de guarda a vigiar $(grep -c 'a começar' runs/g-drive.log 2>/dev/null || echo 0) arranques, até $(date -u -d "@$STOP_AT" '+%d/%m %H:%M') UTC"

while [ "$(date +%s)" -lt "$STOP_AT" ]; do
  if decided; then
    SAY "veredito decidido em $VERDICT — o cão pára"
    break
  fi
  if [ -e runs/PAUSE ]; then
    SAY "runs/PAUSE existe — não lanço nada"
    sleep 600
    continue
  fi
  if [ -s runs/g-drive.gate ]; then
    SAY "PORTÃO: $(cat runs/g-drive.gate) — não relanço; arranja o motivo e apaga o ficheiro"
    sleep 1800
    continue
  fi
  if round_alive; then
    if ! find runs/fb2 -name ingest.jsonl -newermt '-120 minutes' 2>/dev/null | grep -q .; then
      SAY "AVISO: ronda viva mas sem escrever há 120 min ($(find runs/fb2 -name running.pid | head -1))"
    fi
  elif driver_alive; then
    : # o driver está entre rondas (a escrever o veredito, ou à espera do slot)
  else
    if grep -q "G acabada" runs/g-drive.log 2>/dev/null; then
      SAY "o driver acabou a campanha — o cão sai"
      break
    fi
    if ! server_up; then
      SAY "o llama-server não responde — espero 30 min em vez de rebentar contra ele"
      sleep 1800
      continue
    fi
    n=$(( $(cat runs/g-watch.count 2>/dev/null || echo 0) + 1 ))
    if [ "$n" -gt 40 ]; then
      SAY "já relancei $n vezes — alguma coisa não é um acidente; durmo 1 h em vez de martelar"
      sleep 3600
      continue
    fi
    echo "$n" > runs/g-watch.count
    SAY "driver morto com rondas por correr — relanço (lançamento $n)"
    (setsid nohup bash runs/g-drive.sh >/dev/null 2>&1 &)
    sleep 120
  fi
  sleep 600
done

SAY "cão de guarda sai ($(date -u '+%H:%M UTC'))"
