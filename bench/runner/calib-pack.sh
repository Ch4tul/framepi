#!/bin/bash
# The calibration package for review: scores, the verdicts, the costs and a sample of the sessions where framepi
# lost a question or hit the cap. Run it from the repo root after the chain has finished.
#   bash bench/runner/calib-pack.sh [NAME]      → NAME.tar.gz (default calib)
set -u
NAME=${1:-calib}
W="A-en B-pt C-ar D-ja"
export PYTHONPATH=bench

if ls runs/*/*/running.pid >/dev/null 2>&1; then
  echo "a rodada ainda está rodando: $(ls runs/*/*/running.pid)"; exit 1
fi
grep -q "VERSION = 'framebench-2'" bench/framebench/__main__.py || { echo "aplique o framebench-2.diff antes (o veredito novo está nele)"; exit 1; }

O=$NAME; rm -rf "$O" "$O.tar.gz"; mkdir -p "$O"
err() { echo "$*" | tee -a "$O/erros.txt"; }

for w in $W; do
  [ -f runs/$w/world.json ] || { err "sem mundo: $w"; continue; }
  python3 -m framebench score --world runs/$w/world.json runs/$w/*/ >/dev/null 2>>"$O/erros.txt" || err "score falhou: $w"
done

T=(); C=(); B=(); S=()
for w in $W; do
  [ -f runs/$w/world.json ] || continue
  T+=(runs/$w/world.json)
  for s in framepi none bm25 search full q-none q-oracle; do [ -d runs/$w/$s ] && T+=(runs/$w/$s); done
  [ -d runs/$w/none ] && [ -d runs/$w/framepi ] && C+=(runs/$w/world.json runs/$w/none runs/$w/framepi)
  done_() { python3 -c "import json,sys; sys.exit(0 if json.load(open('$1/progress.json')).get('end') else 1)" 2>/dev/null; }
  done_ runs/$w/bm25 && [ -d runs/$w/framepi ] && B+=(runs/$w/world.json runs/$w/bm25 runs/$w/framepi)
  done_ runs/$w/search && [ -d runs/$w/framepi ] && S+=(runs/$w/world.json runs/$w/search runs/$w/framepi)
done
python3 -m framebench table --ref framepi --out "$O/table.md" "${T[@]}" >/dev/null 2>>"$O/erros.txt" || err "table falhou"
python3 -m framebench compare --out "$O/framepi-vs-none.md" "${C[@]}" >/dev/null 2>>"$O/erros.txt"
[ -s "$O/framepi-vs-none.md" ] || err "compare framepi × none falhou"
if [ ${#S[@]} -gt 0 ]; then
  python3 -m framebench compare --out "$O/framepi-vs-search.md" "${S[@]}" >/dev/null 2>>"$O/erros.txt"
  [ -s "$O/framepi-vs-search.md" ] || err "compare framepi × search falhou"
fi
if [ ${#B[@]} -gt 0 ]; then
  python3 -m framebench compare --out "$O/framepi-vs-bm25.md" "${B[@]}" >/dev/null 2>>"$O/erros.txt"
  [ -s "$O/framepi-vs-bm25.md" ] || err "compare framepi × bm25 falhou"
fi
for w in $W; do
  [ -d runs/$w/framepi-2 ] || continue
  python3 -m framebench compare --out "$O/ruido-$w.md" runs/$w/world.json runs/$w/framepi runs/$w/framepi-2 >/dev/null 2>>"$O/erros.txt"
  [ -s "$O/ruido-$w.md" ] || err "compare do ruído falhou: $w"
done
python3 bench/runner/check-runs.py runs > "$O/check-runs.txt" 2>&1 || true

# per world: the world itself (to score again, e.g. a cut counted as UNKNOWN); per run: what it logged and how it scored
for w in $W; do [ -f runs/$w/world.json ] && mkdir -p "$O/runs/$w" && cp runs/$w/world.json "$O/runs/$w/"; done
for d in runs/*/*/; do
  r=${d#runs/}; r=${r%/}
  mkdir -p "$O/runs/$r"
  for f in meta.json summary.json report.md scores.jsonl answers.jsonl tasks.jsonl; do [ -f "$d$f" ] && cp "$d$f" "$O/runs/$r/"; done
done
# framepi's memory at the end of each world, if it is not huge
for w in $W; do
  fp=runs/$w/framepi/fp
  [ -d "$fp" ] || continue
  kb=$(du -sk "$fp" | cut -f1)
  if [ "$kb" -lt 20000 ]; then tar -C runs/$w/framepi -czf "$O/runs/$w/framepi/fp.tar.gz" fp; else err "fp de $w tem ${kb}k, ficou de fora"; fi
done

# a sample of sessions: questions framepi lost and none got right, and questions framepi hit the cap on
python3 - "$O" $W <<'EOF' 2>>"$O/erros.txt"
import json, os, shutil, sys, zlib
out, worlds = sys.argv[1], sys.argv[2:]
def load(f):
    if not os.path.exists(f): return []
    r = []
    for l in open(f, encoding='utf-8'):
        try: r.append(json.loads(l))
        except ValueError: pass
    return r
key = lambda pid: zlib.crc32(pid.encode())
idx = ['world\tkind\tprobe\tdim\tframepi\tnone\tcapped\tsession']
for w in worlds:
    fp = {s['id']: s for s in load(f'runs/{w}/framepi/scores.jsonl')}
    no = {s['id']: s for s in load(f'runs/{w}/none/scores.jsonl')}
    ans = {a['probe']: a for a in load(f'runs/{w}/framepi/answers.jsonl')}
    lost = sorted((i for i in fp if i in no and not fp[i]['ok'] and no[i]['ok'] and not fp[i].get('secondary')), key=key)
    capped = sorted((i for i, a in ans.items() if a.get('capped')), key=key)
    pick = {('lost', i) for i in lost[:6]} | {('capped', i) for i in capped[:4]}
    for kind, ids in (('lost', lost), ('capped', capped)):
        for i in ids:
            a, s = ans.get(i, {}), fp.get(i, {})
            src, got = a.get('session') or '', ''
            if (kind, i) in pick and src and os.path.exists(src):
                os.makedirs(f'{out}/sessions/{w}', exist_ok=True)
                got = f'sessions/{w}/{kind}-{i}.jsonl'
                shutil.copy(src, f'{out}/{got}')
            idx.append('\t'.join(map(str, (w, kind, i, s.get('dim', ''), s.get('cls', ''), no.get(i, {}).get('cls', ''),
                                           a.get('capped') or '', got))))
open(f'{out}/sessoes.tsv', 'w', encoding='utf-8').write('\n'.join(idx) + '\n')
EOF

# every framepi call of the framepi runs (days and questions), with what came back: how the model saves and searches,
# and what framepi answered (refusals, hints, empty searches), counted on the full text before it is clipped
python3 - "$O" <<'EOF' 2>>"$O/erros.txt"
import glob, json, os, re, sys
out = sys.argv[1]
FLAGS = dict(cap_call=r'ignored \(at most', cap_run=r'limit per run', not_saved=r'\bnot saved\b', failed=r'save failed',
             hint=r'\bhint:', again=r'same search as before', nothing=r'^\s*nothing\b')
n = 0
with open(f'{out}/framepi-calls.jsonl', 'w', encoding='utf-8') as f:
    for run in sorted(glob.glob('runs/*/framepi*/')):
        for phase, sub in (('day', 'sessions'), ('q', 'qsessions')):
            for s in sorted(glob.glob(os.path.join(run, sub, '**', '*.jsonl'), recursive=True)):
                msgs = []
                for line in open(s, encoding='utf-8', errors='replace'):
                    try: msgs.append(json.loads(line).get('message') or {})
                    except ValueError: pass
                res = {}
                for m in msgs:
                    if m.get('role') == 'toolResult':
                        c = m.get('content') if isinstance(m.get('content'), list) else []
                        res[str(m.get('toolCallId'))] = ' '.join(str(b.get('text', '')) for b in c if isinstance(b, dict) and b.get('type') == 'text')
                for m in msgs:
                    if m.get('role') != 'assistant' or not isinstance(m.get('content'), list): continue
                    for b in m['content']:
                        if not (isinstance(b, dict) and b.get('type') == 'toolCall' and 'framepi' in str(b.get('name', ''))): continue
                        a = b.get('arguments') if isinstance(b.get('arguments'), dict) else {}
                        r = res.get(str(b.get('id')), '')
                        fr = a.get('frames')
                        f.write(json.dumps(dict(run=run.strip('/').split('/', 1)[1], phase=phase, file=os.path.basename(s), name=b.get('name'),
                                                frames=len(fr) if isinstance(fr, list) else None,
                                                flags={k: len(re.findall(v, r, re.M)) for k, v in FLAGS.items() if re.search(v, r, re.M)},
                                                args=json.dumps(a, ensure_ascii=False)[:1500], result=r[:800]), ensure_ascii=False) + '\n')
                        n += 1
open(f'{out}/framepi-calls.count', 'w').write(f'{n}\n')
EOF

[ -f ESTADO.md ] && cp ESTADO.md "$O/"
tar -czf "$O.tar.gz" "$O"
echo "$(du -h "$O.tar.gz" | cut -f1)  $PWD/$O.tar.gz"
[ -s "$O/erros.txt" ] && { echo "erros:"; cat "$O/erros.txt"; }
exit 0
