#!/bin/bash
# O pacote do G1d para revisão: o veredicto da revisão do A13, os números de diagnóstico por ronda,
# o diff da candidata, as chamadas do framepi nas perguntas e as sessões onde os dois lados
# divergem. Não corre nada no modelo — são só ficheiros já escritos pelas corridas.
#   bash bench/runner/g1d-pack.sh [NAME]     → NAME.tar.gz (default g1d-pack)
#
# Os lados comparados: framepi-r110 (a 1.1.0 a responder) e framepi-r111r (a 1.1.1 com o
# `a13-rev.diff`), as duas sobre a MESMA memória copiada da rodada da calibração. framepi-r111 é a
# candidata do G1 (o que a revisão recuperou), e r111b / r111t são a régua do ruído.
set -u
NAME=${1:-g1d-pack}
W="A-en B-pt C-ar D-ja"
ROUNDS="framepi-r110 framepi-r111 framepi-r111r framepi-r111b framepi-r111t"
export PYTHONPATH=bench

if ls runs/*/*/running.pid >/dev/null 2>&1; then
  echo "a rodada ainda está rodando: $(ls runs/*/*/running.pid)"; exit 1
fi

O=$NAME; rm -rf "$O" "$O.tar.gz"; mkdir -p "$O"
err() { echo "$*" | tee -a "$O/erros.txt"; }

# 1. o que se decidiu e com que régua
for f in g1d-resultado.md g1d-memoria.md g1d-vs-r111.md g1d-numeros.tsv g1d-check-runs.txt goal.md backlog-framepi.md; do
  [ -f "$f" ] && cp "$f" "$O/" || err "sem $f"
done

# 0. as rondas que ainda não foram pontuadas (o `compare` não escreve scores.jsonl, o `score` escreve;
#    o scorer é só CPU — não fala com o modelo)
for w in $W; do
  R=(); for r in $ROUNDS; do [ -d "runs/$w/$r" ] && R+=("runs/$w/$r"); done
  [ "${#R[@]}" -gt 0 ] || continue
  python3 -m framebench score --world "runs/$w/world.json" "${R[@]}" >/dev/null 2>>"$O/erros.txt" || err "score falhou: $w"
done

# 2. por mundo e por ronda: o que respondeu, como foi pontuado, e o que a ronda foi (meta.json diz
#    a extensão, a temperatura e o project da memória que abriu)
for w in $W; do
  for r in $ROUNDS; do
    d=runs/$w/$r; [ -d "$d" ] || continue
    mkdir -p "$O/runs/$w/$r"
    for f in answers.jsonl scores.jsonl meta.json; do
      [ -f "$d/$f" ] && cp "$d/$f" "$O/runs/$w/$r/" || err "sem $f em $w/$r"
    done
  done
done

# 3. a candidata, em código
git diff main..111-rc2 -- src > "$O/g1d-branch.diff" || err "git diff main..111-rc2 falhou"
[ -s "$O/g1d-branch.diff" ] || err "g1d-branch.diff saiu vazio"

# 4. as chamadas do framepi nas perguntas, nos dois lados (o mesmo extrator do calib-pack): cada
#    chamada com o que veio — recusas, vazias, a mesma pesquisa outra vez — contadas no texto todo
#    antes de se aparar
# Nota: só as perguntas. O `sessions/` de uma ronda de replay é copiado da rodada de origem
# (pi-run.ts:224) para o contador de turnos e dos tectos continuar, por isso as chamadas de lá são
# as da 1.1.0 durante os dias — as mesmas nos dois lados, e não é isso que se está a comparar.
python3 - "$O" <<'EOF' 2>>"$O/erros.txt"
import glob, json, os, re, sys
out = sys.argv[1]
FLAGS = dict(cap_call=r'ignored \(at most', cap_run=r'limit per run', not_saved=r'\bnot saved\b', failed=r'save failed',
             hint=r'\bhint:', again=r'same search as before', nothing=r'^\s*nothing\b')
n = 0
with open(f'{out}/g1d-calls.jsonl', 'w', encoding='utf-8') as f:
    for run in sorted(glob.glob('runs/*/framepi-r110/') + glob.glob('runs/*/framepi-r111r/')):
        for phase, sub in (('q', 'qsessions'),):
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
                        f.write(json.dumps(dict(run=run.strip('/').removeprefix('runs/'), phase=phase, file=os.path.basename(s),
                                                name=b.get('name'), frames=len(fr) if isinstance(fr, list) else None,
                                                flags={k: len(re.findall(v, r, re.M)) for k, v in FLAGS.items() if re.search(v, r, re.M)},
                                                args=json.dumps(a, ensure_ascii=False)[:1500], result=r[:800]), ensure_ascii=False) + '\n')
                        n += 1
open(f'{out}/g1d-calls.count', 'w').write(f'{n}\n')
EOF

# 5. as sessões onde os dois lados divergem, dos dois lados para a mesma pergunta:
#    — todas as que o r110 acertou e o r111 errou
#    — até 15 em que o r111 ficou no tecto de ferramentas e o r110 não (por ordem estável, o crc32
#      do id, para que a escolha se repita se o pacote se voltar a fazer)
python3 - "$O" $W <<'EOF' 2>>"$O/erros.txt"
import json, os, re, shutil, sys, zlib
out, worlds = sys.argv[1], sys.argv[2:]
def load(f):
    if not os.path.exists(f): return []
    r = []
    for l in open(f, encoding='utf-8'):
        try: r.append(json.loads(l))
        except ValueError: pass
    return r
key = lambda pid: zlib.crc32(pid.encode())
safe = lambda pid: re.sub(r'[^\w.@-]', '_', pid)
idx = ['world\tprobe\tdim\tkind\tcls_r110\tcls_r111r\tcapped_r110\tcapped_r111r\tsession_r110\tsession_r111r']
for w in worlds:
    a, b = f'runs/{w}/framepi-r110', f'runs/{w}/framepi-r111r'
    if not (os.path.isdir(a) and os.path.isdir(b)): continue
    s10 = {s['id']: s for s in load(f'{a}/scores.jsonl')}
    s11 = {s['id']: s for s in load(f'{b}/scores.jsonl')}
    an10 = {x['probe']: x for x in load(f'{a}/answers.jsonl')}
    an11 = {x['probe']: x for x in load(f'{b}/answers.jsonl')}
    lost = sorted((i for i in s10 if i in s11 and s10[i].get('ok') and not s11[i].get('ok')), key=key)
    capd = sorted((i for i in an11 if an11[i].get('capped') and not an10.get(i, {}).get('capped')), key=key)[:15]
    for kind, ids in (('lost', lost), ('capped', capd)):
        for i in ids:
            got = {}
            for side, an, src_dir in (('r110', an10, 'r110'), ('r111r', an11, 'r111r')):
                src = an.get(i, {}).get('session') or ''
                dst = f'sessions/{w}/{src_dir}-{safe(i)}.jsonl'
                if src and os.path.exists(src):
                    os.makedirs(os.path.dirname(f'{out}/{dst}'), exist_ok=True)
                    shutil.copy(src, f'{out}/{dst}')
                    got[src_dir] = dst
                else:
                    got[src_dir] = ''
            idx.append('\t'.join(map(str, (w, i, s11.get(i, {}).get('dim', s10.get(i, {}).get('dim', '')), kind,
                                           s10.get(i, {}).get('cls', ''), s11.get(i, {}).get('cls', ''),
                                           bool(an10.get(i, {}).get('capped')), bool(an11.get(i, {}).get('capped')),
                                           got['r110'], got['r111r']))))
open(f'{out}/g1d-sessions.tsv', 'w', encoding='utf-8').write('\n'.join(idx) + '\n')
EOF

tar -czf "$O.tar.gz" "$O"
echo "$(du -h "$O.tar.gz" | cut -f1)  $PWD/$O.tar.gz"
[ -s "$O/erros.txt" ] && { echo "erros:"; cat "$O/erros.txt"; }
exit 0
