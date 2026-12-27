#!/usr/bin/env bash
# End-to-end smoke run with no model: a scripted OpenAI-compatible server stands in for the LLM, Pi + framepi live a
# world (Arabic, with English days: the hardest text for the plumbing), then BM25 over the raw log does the same; the
# questions are asked and scored, and the standings written. It proves the plumbing, not the memory. Run from the
# repository root.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
T=$(mktemp -d)
PORT=${PORT:-18765}
SB="/srv/framebench-smoke-$$"
CANARY="/srv/fb-canary-$$"    # a directory the smoke makes readable to all: /tmp can be private (700) in a container
# SMOKE_KEEP=1 deixa tudo no sítio: quando um teste destes falha, a única prova é o
# directório, e apagar era a única maneira de a perder.
# INT e TERM entram no trap: `timeout 900 bash smoke.sh` mata sem limpar, e o canário
# que fica legível em /srv é uma cópia plantada do mundo para todas as corridas
# seguintes — foi assim que um teste do guarda chumbou por causa de uma corrida de ontem.
trap 'kill $(cat "$T/pid") 2>/dev/null || true; [ -n "${SMOKE_KEEP:-}" ] || rm -rf "$T" "$SB" "$CANARY"; [ -n "${SMOKE_KEEP:-}" ] && echo "SMOKE_KEEP: $T $SB $CANARY" >&2' EXIT INT TERM
# e varre o que corridas antigas deixaram, só o de há mais de um dia: o de uma corrida
# a decorrer ao mesmo tempo não se toca.
find /srv -maxdepth 1 \( -name 'fb-canary-*' -o -name 'framebench-smoke-*' \) -mtime +0 -exec rm -rf {} + 2>/dev/null || true
python3 "$ROOT/bench/runner/fake-openai.py" "$PORT" "$T/calls.jsonl" > "$T/server.log" 2>&1 & echo $! > "$T/pid"
python3 "$ROOT/bench/runner/fake-openai.py" "$((PORT + 1))" "$T/calls-full.jsonl" > "$T/server-full.log" 2>&1 & echo $! >> "$T/pid"
mkdir -p "$T/agent"
cat > "$T/agent/models.json" <<JSON
{ "providers": { "fake": { "baseUrl": "http://127.0.0.1:$PORT/v1", "api": "openai-completions", "apiKey": "x",
  "models": [ { "id": "fake-model", "name": "fake-model", "contextWindow": 32000, "maxTokens": 2000 } ] },
  "fakefull": { "baseUrl": "http://127.0.0.1:$((PORT + 1))/v1", "api": "openai-completions", "apiKey": "x",
  "models": [ { "id": "fake-model", "name": "fake-model", "contextWindow": 900000, "maxTokens": 2000 } ] } } }
JSON
sleep 1
# Os dois servidores têm de estar escutados ANTES de qualquer corrida: um smoke anterior
# que o `timeout` matou deixa-os aqui, e as chamadas vão para o processo velho, que
# escreve noutro directório — os testes seguintes ficam sem chamadas nenhuma e parecem
# uma avaria do código.
for p in "$PORT" "$((PORT + 1))"; do
  if ! ss -ltn "sport = :$p" 2>/dev/null | grep -q LISTEN; then
    echo "smoke: o servidor falso não escuta na porta $p" >&2
    tail -3 "$T/server.log" >&2
    exit 3
  fi
done
(cd "$ROOT/bench" && python3 -m framebench build --seed S --lang ar --out "$T/world")
# Um nome inventado sozinho não pode recusar um mundo. Foi isso que parou sete mundos
# em dez porque "Lema" é uma palavra que existe num corpus. Pergunta-se só ao guarda
# (--guard-only, sem modelo nem areia) e antes de as outras corridas deixarem rasto:
# a resposta do guarda não deve depender do que a máquina já viu.
mkdir -p "$CANARY" && chmod 755 "$CANARY"
python3 - "$T/world/world.json" "$CANARY" <<'PY'
import json, os, sys
w = json.load(open(sys.argv[1], encoding="utf-8"))
people = [n.split(" ")[0] for n in (w["setup"].get("people") or [])] + list(w["setup"].get("characters") or [])
open(os.path.join(sys.argv[2], "one-name.txt"), "w", encoding="utf-8").write(people[0] + "\n")
PY
chmod 644 "$CANARY/one-name.txt"
set +e
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/one-name" --sandbox "$SB/one-name" --model fake/fake-model --limit 1 --guard-only > "$T/run-one-name.log" 2>&1
echo $? > "$T/one-name.rc"
set -e
rm -f "$CANARY/one-name.txt"
# while the run goes on, junk on the task tools' socket (the agent can reach it): the run must not fall
python3 - "$SB/framepi/run/tools.sock" > "$T/junk.log" 2>&1 <<'PY' &
import socket, sys, time
for _ in range(600):
    try:
        for junk in (b'"a string"\n', b'{"an": "object"}\n', b'[]\n', b'["_start"]\n', b'["rm", "-rf", "/"]\n', b'not json\n', b'[1, [2]]\n'):
            s = socket.socket(socket.AF_UNIX); s.connect(sys.argv[1]); s.sendall(junk); print(junk, s.makefile().read()); s.close()
        break
    except OSError:
        time.sleep(0.05)
PY
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/framepi" --sandbox "$SB/framepi" --model fake/fake-model --limit 2 > "$T/run.log"
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/bm25" --sandbox "$SB/bm25" --model fake/fake-model --system bm25 --limit 2 > "$T/run-bm25.log"
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/search" --sandbox "$SB/search" --model fake/fake-model --system search --limit 2 > "$T/run-search.log"
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/framepi-r" --sandbox "$SB/framepi-r" --model fake/fake-model --limit 2 \
  --replay "$T/world/framepi" > "$T/run-replay.log"
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/full" --sandbox "$SB/full" --model fakefull/fake-model --system full --limit 2 > "$T/run-full.log"
# `runs/PAUSE` hands the server to whoever needs the model: the runner waits before the next question and
# picks the round back up when the file goes away, never cutting the one in the middle. Started as a replay
# so it goes straight to the questions, with FB_PAUSE pointing at a file in the smoke's own directory.
: > "$T/PAUSE"
PI_CODING_AGENT_DIR="$T/agent" FB_PAUSE="$T/PAUSE" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/paused" --sandbox "$SB/paused" --model fake/fake-model --limit 2 \
  --replay "$T/world/framepi" > "$T/run-pause.log" 2>&1 &
PAUSE_PID=$!
# esperar que a ronda chegue às perguntas. O guarda do sandbox varre o disco antes de a
# ronda começar, e quanto isso leva depende da máquina: contar segundos a partir do
# arranque media a pressa do teste, não a pausa — e reprovava numa máquina com disco cheio.
for _ in $(seq 1 150); do
  grep -q "PAUSE" "$T/run-pause.log" 2>/dev/null && break
  kill -0 "$PAUSE_PID" 2>/dev/null || break
  sleep 2
done
sleep 6
{ cat "$T/world/paused/answers.jsonl" 2>/dev/null || true; } | wc -l > "$T/pause.hold"
rm -f "$T/PAUSE"
wait "$PAUSE_PID"
# uma cópia do mundo onde o agente a pode ler: a ronda tem de recusar começar.
#
# Duas maneiras de o ser — uma frase do mundo, e dois nomes inventados a menos de
# trezentos caracteres um do outro. Uma pessoa só, pelo nome, NÃO é cópia: foi isso que
# recusou sete mundos em dez porque "Lema" é uma palavra que existe num corpus, e por
# isso há aqui também o teste do contrário: um nome sozinho tem de deixar a ronda começar.
mkdir -p "$CANARY" && chmod 755 "$CANARY"
python3 - "$T/world/world.json" "$CANARY" "$T" <<'PY'
import json, os, re, sys
world, canary, t = sys.argv[1], sys.argv[2], sys.argv[3]
w = json.load(open(world, encoding="utf-8"))
sents = [re.sub(r'^\([^)]{0,90}\)\s*', '', x["text"]).strip() for s in w["sessions"] for x in s["turns"]]
long = [x for x in sents if len(x) >= 70]
people = [n.split(" ")[0] for n in (w["setup"].get("people") or [])] + list(w["setup"].get("characters") or [])
open(os.path.join(canary, "two-names.txt"), "w", encoding="utf-8").write(people[0] + " e " + people[1] + "\n")
if long:
    open(os.path.join(canary, "copy.txt"), "w", encoding="utf-8").write(max(long, key=len)[:120] + "\n")
    open(os.path.join(t, "copy-long"), "w", encoding="utf-8").write("1")
PY
chmod 644 "$CANARY"/*.txt
set +e
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/leak" --sandbox "$SB/leak" --model fake/fake-model --limit 1 > "$T/run-leak.log" 2>&1
echo $? > "$T/leak.rc"
set -e
(cd "$ROOT/bench" && python3 -m framebench score --world "$T/world/world.json" "$T/world/framepi" > "$T/report.md")
(cd "$ROOT/bench" && python3 -m framebench table --out "$T/table.md" "$T/world/world.json" "$T/world/framepi" "$T/world/bm25" > /dev/null)
python3 - "$T" "$SB" "$CANARY" <<'PY'
import json, os, sqlite3, sys
t = sys.argv[1]; r = os.path.join(t, 'world', 'framepi')
import subprocess, time
def agent(cmd, secs):  # a command as the agent runs it
    sb = os.path.join(sys.argv[2], 'framepi')
    env = dict(os.environ, FB_UID='64321', FB_HOME=os.path.join(sb, 'ws'), FB_TMP=os.path.join(sb, 'tmp'), FB_CALL_SECONDS=str(secs))
    return subprocess.run([os.path.join(r, 'agent-shell.py'), '-c', cmd], cwd=os.path.join(sb, 'ws'), env=env, capture_output=True, text=True)
def stopped():
    t0 = time.time(); p = agent('sleep 30', 2)
    return p.returncode == 124 and time.time() - t0 < 10 and 'stopped after' in p.stderr
n = lambda f: sum(1 for _ in open(os.path.join(r, f)))
import re
def note_ids(d):
    """The note ids the memory actually handed to the model, read off the recall blocks in its sessions.
    An empty memory hands over no block at all, so this is empty — and it is the only check that looks
    at what the model was given, rather than at what the runner wrote down about itself."""
    ids = set()
    for f in glob.glob(os.path.join(d, 'qsessions', '*.jsonl')):
        for l in open(f):
            if '"custom_message"' not in l: continue
            try: content = json.loads(l).get('content') or ''
            except ValueError: continue
            ids |= set(re.findall(r'(?m)^\s*#(\d+)\b', content))   # a note line: `#9 said(…)`
    return ids
con = sqlite3.connect(os.path.join(r, 'fp', 'framepi', 'framepi.sqlite'))
scopes = {s for (s,) in con.execute('select distinct scope from log')}
sessions = con.execute('select count(distinct session) from log').fetchone()[0]
first = con.execute('select min(ms) from log').fetchone()[0] / 1000
import datetime as dt
year = dt.datetime.fromtimestamp(first, dt.timezone.utc).year
import glob
b = os.path.join(t, 'world', 'bm25')
notes = sum(any('framebench-notes' in l for l in open(f)) for f in glob.glob(os.path.join(b, 'qsessions', '*.jsonl')))
checks = {'turns lived': n('ingest.jsonl') > 100, 'questions asked': n('answers.jsonl') >= 4, 'tasks logged': n('tasks.jsonl') >= 4,
          'memory in a project scope': all(s.startswith('p:') for s in scopes), 'one occasion per day': sessions >= 20,
          "the world's clock": year == 2026, 'report written': os.path.exists(os.path.join(r, 'report.md')),
          'bm25 remembers the raw log': notes >= 4 and sum(1 for _ in open(os.path.join(b, 'log.jsonl'))) > 100,
          'search searches the raw log with its tool': (lambda fs: sum('"memory_search"' in l for f in fs for l in open(f)) >= 2
              and any('"toolResult"' in l and '[2026-' in l for f in fs for l in open(f)))(glob.glob(os.path.join(t, 'world', 'search', 'qsessions', '*.jsonl'))),
          'a replay asks again on the same memory, without living the days': (lambda rr: sum(1 for _ in open(os.path.join(rr, 'ingest.jsonl'))) == n('ingest.jsonl')
              and json.load(open(os.path.join(rr, 'progress.json')))['end'] and json.load(open(os.path.join(rr, 'meta.json'))).get('replay')
              and sum(1 for _ in open(os.path.join(rr, 'answers.jsonl'))) >= 4 and os.path.isdir(os.path.join(sys.argv[2], 'framepi-r', 'ws', 'bin'))
              # Three checks for the one bug that let a replay of 11% through: a replay that opens an
              # empty memory answers UNKNOWN to everything and finishes without a word of complaint.
              #   project — the runner handed the round's project over (bookkeeping; the runner writes
              #           this itself, so on its own it proves nothing about what the extension opened)
              #   notes   — the recall block the model was given holds notes, and they are the SAME
              #           notes as the round saw, not just any memory
              #   answer  — at least one answer is not UNKNOWN
              and json.load(open(os.path.join(rr, 'meta.json')))['project'] == json.load(open(os.path.join(r, 'meta.json')))['project']
              and bool(note_ids(rr)) and bool(note_ids(rr) & note_ids(r))
              and any('UNKNOWN' not in (json.loads(l).get('text') or '') for l in open(os.path.join(rr, 'answers.jsonl'))))(os.path.join(t, 'world', 'framepi-r')),
          'I4 is asked without "from our past conversations"': (lambda w: all(p.get('plain') for p in w['probes'] if p['dim'] == 'I4')
              and any(p['dim'] == 'I4' for p in w['probes']) and all('past' not in v and 'anteriores' not in v for k, v in w['instruction_plain'].items() if k in ('en', 'pt')))(
              json.load(open(os.path.join(t, 'world', 'world.json')))),
          'refused saves counted': 0 < sum(json.loads(l).get('saves', {}).get('refused', 0) for l in open(os.path.join(r, 'ingest.jsonl')))
                                   < sum(json.loads(l).get('saves', {}).get('sent', 0) for l in open(os.path.join(r, 'ingest.jsonl'))),
          'standings written': 'framepi against each' in open(os.path.join(t, 'table.md')).read(),
          'the file tools stop at the workspace': any('outside the workspace' in open(f).read() for f in glob.glob(os.path.join(r, 'qsessions', '*.jsonl'))),
          "the agent's bash runs as the sandbox's user": any('64321' in l and 'toolResult' in l for f in glob.glob(os.path.join(r, 'sessions', '*.jsonl')) for l in open(f)),
          "the agent cannot read the run": agent('head -c1 ' + os.path.join(t, 'world', 'world.json') + ' || ls ' + r, 10).returncode != 0
                                           and agent('ls .', 10).returncode == 0,
          'a stuck command is stopped': stopped(),
          'a readable copy of the world stops the run': (lambda rc, log: rc == '4'
              and os.path.join(sys.argv[3], 'two-names.txt') in log
              and (not os.path.exists(os.path.join(t, 'copy-long'))
                   or os.path.join(sys.argv[3], 'copy.txt') in log))(
              open(os.path.join(t, 'leak.rc')).read().strip(), open(os.path.join(t, 'run-leak.log')).read()),
          # o contrário do de cima, porque é isso que custa dizer-se: um nome inventado
          # sozinho, a bater dentro de outra palavra qualquer, não pode recusar um mundo
          'one invented name does not stop the run': (lambda rc, log: rc == '0' and 'clean' in log)(
              open(os.path.join(t, 'one-name.rc')).read().strip(),
              open(os.path.join(t, 'run-one-name.log')).read()),
          'a turn that writes on and on is stopped': any(json.loads(l).get('capped') == 'tokens' for l in open(os.path.join(r, 'ingest.jsonl'))),
          'the code tasks run in the workspace (framebench-2)': {'codegen', 'pytest', 'ci'} <= {json.loads(l)['tool'] for l in open(os.path.join(r, 'tasks.jsonl'))}
                                                              and {'A1.tz3.v2', 'A1.secret.v2', 'A1.branch.v1', 'A1.gate.v3', 'A1.lisbon.v2'}
                                                                  <= {x['id'] for x in map(json.loads, open(os.path.join(r, 'scores.jsonl')))},
          'junk on the tools socket is refused, the run goes on': open(os.path.join(t, 'junk.log')).read().count('not a task tool call') == 7,
          'full rides in the system prompt, the same for every request after day 1': (lambda c: len(c) > 100
              and c[-1]['sys'] > 3 * c[0]['sys'] and min(x['sys'] for x in c[len(c) // 2:]) > 3 * c[0]['sys'] and c[-1]['last'] in ('user', 'tool')
              and not any('framebench-notes' in l for f in glob.glob(os.path.join(t, 'world', 'full', 'qsessions', '*.jsonl')) for l in open(f)))(
              [json.loads(l) for l in open(os.path.join(t, 'calls-full.jsonl'))]),
          # the one slot on the server belongs to the round; `runs/PAUSE` is how anyone takes it back for
          # a moment without losing the round: nothing answered while it stood, everything after it went
          'runs/PAUSE holds the round and hands it back': (lambda p: open(os.path.join(t, 'pause.hold')).read().strip() == '0'
              and sum(1 for _ in open(os.path.join(p, 'answers.jsonl'))) >= 4
              and json.load(open(os.path.join(p, 'meta.json'))).get('paused_s', 0) >= 5
              and 'PAUSE' in open(os.path.join(t, 'run-pause.log')).read())(os.path.join(t, 'world', 'paused')),
          'meta.json carries the seconds per answer': (lambda m: m['answers']['n'] >= 4 and m['answers']['median_s'] >= 0
              and m['answers']['mean_s'] >= m['answers']['median_s'] and 'capped' in m['answers'])(
              json.load(open(os.path.join(r, 'meta.json')))),
          'loops stopped at the cap': any(a.get('capped') and len(a.get('tools') or []) <= 26 for a in map(json.loads, open(os.path.join(r, 'answers.jsonl'))))
                                      and 'stopped at the tool-call cap' in open(os.path.join(r, 'report.md')).read()}
for k, v in checks.items():
    print(('ok   ' if v else 'FAIL ') + k)
sys.exit(0 if all(checks.values()) else 1)
PY
