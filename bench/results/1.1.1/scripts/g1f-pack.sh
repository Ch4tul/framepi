#!/bin/bash
# O pacote do G1f, sem sessões: o que decide é o compare e os números por ronda.
#   bash bench/runner/g1f-pack.sh [NAME]    → NAME.tar.gz (default g1f-pack)
# Não corre nada no modelo: são ficheiros que as corridas já escreveram.
set -u
NAME=${1:-g1f-pack}
W="A-en B-pt C-ar D-ja"
ROUNDS="framepi-r110 framepi-r111p framepi-r111q"
export PYTHONPATH=bench

if ls runs/*/*/running.pid >/dev/null 2>&1; then
  echo "a rodada ainda está rodando: $(ls runs/*/*/running.pid)"; exit 1
fi

O=$NAME; rm -rf "$O" "$O.tar.gz"; mkdir -p "$O"
err() { echo "$*" | tee -a "$O/erros.txt"; }

# 1. o que decide, o que diz o goal e o backlog, e como a corrida foi feita
for f in g1f-resultado.md g1f-memoria.md g1f-vs-r111p.md g1f-numeros.tsv g1f-check-runs.txt \
         goal.md backlog-framepi.md; do
  [ -f "$f" ] && cp "$f" "$O/" || err "sem $f"
done
[ -f docs/GOAL-1.1.1.md ] && cp docs/GOAL-1.1.1.md "$O/goal-atualizado.md" || err "sem docs/GOAL-1.1.1.md"
# o ruído do replay é a régua: sem ele o +1,1 e o −3,4 não se lêem
[ -f g1-ruido.md ] && cp g1-ruido.md "$O/g1-ruido.md" || err "sem g1-ruido.md"
for f in runs/g1f-drive.sh runs/g1u-drive.sh runs/ESTADO.md bench/runner/g1f-pack.sh \
         bench/runner/smoke.sh bench/runner/pi-run.ts bench/runner/check-runs.py tools/a15-gate.ts; do
  [ -f "$f" ] && cp "$f" "$O/$(basename "$f")" || err "sem $f"
done
for f in g1f-smoke.txt g1f-npm-test.txt; do
  [ -f "$f" ] && cp "$f" "$O/" || err "sem $f (corre a smoke e o npm test antes de empacotar)"
done

# 2. a candidata em código: contra a main (o que o braço é) e contra a etiqueta 1.1.0 (o que se
#    compara) — em src é o A15; contra a etiqueta são A9, o radical japonês e o A15
{ git diff main..111-q -- src docs; echo; git diff main..111-q --stat -- bench; } > "$O/g1f-branch.diff" || err "git diff falhou"
[ -s "$O/g1f-branch.diff" ] || err "g1f-branch.diff saiu vazio"
{ git log --oneline v1.1.0..111-q -- src; echo; git diff v1.1.0..111-q -- src; } > "$O/g1f-vs110.diff" || err "git diff v1.1.0 falhou"
[ -s "$O/g1f-vs110.diff" ] || err "g1f-vs110.diff saiu vazio"
# e o braço do bissect que está a correr: o radical japonês fora
{ git log --oneline 111-q..111-u; echo; git diff 111-q..111-u -- src; } > "$O/g1u-vs-q.diff" 2>/dev/null || err "git diff 111-u falhou"

# 3. por mundo e por ronda: o overall, o que respondeu, como foi pontuado, e que memória abriu
for w in $W; do
  R=(); for r in $ROUNDS; do [ -d "runs/$w/$r" ] && R+=("runs/$w/$r"); done
  [ "${#R[@]}" -gt 0 ] || continue
  echo "# a ordem dos blocos é esta: $ROUNDS" > "$O/score-$w.txt"
  python3 -m framebench score --world "runs/$w/world.json" "${R[@]}" >> "$O/score-$w.txt" 2>>"$O/erros.txt" \
    || err "score falhou: $w"
  for d in "${R[@]}"; do
    mkdir -p "$O/${d#runs/}"
    for f in meta.json answers.jsonl scores.jsonl; do [ -f "$d/$f" ] && cp "$d/$f" "$O/${d#runs/}/"; done
  done
done

# 3b. a aterragem, contada nas sessões das perguntas — as sessões não vão no tar (centenas de MB) e
#     é nelas que vivem as respostas do recall: vazias (`nothing.`), repetidas (o A9), e o A15.
echo "world	round	sessions	nothing	same_search	read_as_saved	over_16000" > "$O/g1f-landing.tsv"
for w in $W; do
  for r in $ROUNDS framepi-r111 framepi-r111r framepi-r111u; do
    d="runs/$w/$r/qsessions"
    [ -d "$d" ] || continue
    python3 - "$w" "$r" "$d" >> "$O/g1f-landing.tsv" <<'EOF'
import glob, re, sys
w, r, d = sys.argv[1], sys.argv[2], sys.argv[3]
files = glob.glob(d + '/*.jsonl')
pats = {
    'nothing': re.compile(r'nothing\.'),
    'same_search': re.compile(r'same search as before'),
    'read_as_saved': re.compile(r'read as saved except'),
}
counts = {k: 0 for k in pats}
over = 0
for f in files:
    with open(f, encoding='utf-8') as fh:
        for line in fh:
            if len(line) > 16000:
                over += 1
            for k, p in pats.items():
                counts[k] += len(p.findall(line))
print(f"{w}\t{r}\t{len(files)}\t{counts['nothing']}\t{counts['same_search']}\t{counts['read_as_saved']}\t{over}")
EOF
  done
done

# 4. o aviso, por escrito: um replay sem `project` no meta.json abriu uma memória vazia
python3 - "$O" $W <<'EOF' 2>>"$O/erros.txt"
import json, os, sys
out, worlds = sys.argv[1], sys.argv[2:]
bad = []
with open(os.path.join(out, 'g1f-projectos.tsv'), 'w', encoding='utf-8') as f:
    f.write('world\tround\tproject\n')
    for w in worlds:
        seen = {}
        for r in sorted(os.listdir(os.path.join(out, w))) if os.path.isdir(os.path.join(out, w)) else []:
            p = os.path.join(out, w, r, 'meta.json')
            if not os.path.exists(p): continue
            try: pr = json.load(open(p, encoding='utf-8')).get('project')
            except ValueError: pr = None
            seen[r] = pr
            f.write(f"{w}\t{r}\t{pr}\n")
        if len({v for v in seen.values() if v}) > 1 or None in seen.values():
            bad.append((w, seen))
if bad:
    with open(os.path.join(out, 'erros.txt'), 'a', encoding='utf-8') as f:
        for w, seen in bad: f.write(f'{w}: nem todas as rondas abriram a mesma memória: {seen}\n')
EOF

tar -czf "$O.tar.gz" "$O"
echo "$(du -h "$O.tar.gz" | cut -f1)  $PWD/$O.tar.gz"
[ -s "$O/erros.txt" ] && { echo "erros:"; cat "$O/erros.txt"; }
exit 0
