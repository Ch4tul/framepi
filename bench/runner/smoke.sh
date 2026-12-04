#!/usr/bin/env bash
# End-to-end smoke run with no model: a scripted OpenAI-compatible server stands in for the LLM, Pi + framepi live a
# world (Arabic, with English days: the hardest text for the plumbing), then BM25 over the raw log does the same; the
# questions are asked and scored, and the standings written. It proves the plumbing, not the memory. Run from the
# repository root.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
T=$(mktemp -d)
PORT=${PORT:-18765}
trap 'kill $(cat "$T/pid") 2>/dev/null || true; rm -rf "$T"' EXIT
python3 "$ROOT/bench/runner/fake-openai.py" "$PORT" "$T/calls.jsonl" > "$T/server.log" 2>&1 & echo $! > "$T/pid"
mkdir -p "$T/agent"
cat > "$T/agent/models.json" <<JSON
{ "providers": { "fake": { "baseUrl": "http://127.0.0.1:$PORT/v1", "api": "openai-completions", "apiKey": "x",
  "models": [ { "id": "fake-model", "name": "fake-model", "contextWindow": 32000, "maxTokens": 2000 } ] } } }
JSON
sleep 1
(cd "$ROOT/bench" && python3 -m framebench build --seed S --lang ar --out "$T/world")
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/framepi" --model fake/fake-model --limit 2 > "$T/run.log"
PI_CODING_AGENT_DIR="$T/agent" node --experimental-strip-types --no-warnings "$ROOT/bench/runner/pi-run.ts" \
  --world "$T/world/world.json" --out "$T/world/bm25" --model fake/fake-model --system bm25 --limit 2 > "$T/run-bm25.log"
(cd "$ROOT/bench" && python3 -m framebench score --world "$T/world/world.json" "$T/world/framepi" > "$T/report.md")
(cd "$ROOT/bench" && python3 -m framebench table --out "$T/table.md" "$T/world/world.json" "$T/world/framepi" "$T/world/bm25" > /dev/null)
python3 - "$T" <<'PY'
import json, os, sqlite3, sys
t = sys.argv[1]; r = os.path.join(t, 'world', 'framepi')
n = lambda f: sum(1 for _ in open(os.path.join(r, f)))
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
          'refused saves counted': 0 < sum(json.loads(l).get('saves', {}).get('refused', 0) for l in open(os.path.join(r, 'ingest.jsonl')))
                                   < sum(json.loads(l).get('saves', {}).get('sent', 0) for l in open(os.path.join(r, 'ingest.jsonl'))),
          'standings written': 'framepi against each' in open(os.path.join(t, 'table.md')).read(),
          'loops stopped at the cap': any(a.get('capped') and len(a.get('tools') or []) <= 25 for a in map(json.loads, open(os.path.join(r, 'answers.jsonl'))))
                                      and 'stopped at the tool-call cap' in open(os.path.join(r, 'report.md')).read()}
for k, v in checks.items():
    print(('ok   ' if v else 'FAIL ') + k)
sys.exit(0 if all(checks.values()) else 1)
PY
