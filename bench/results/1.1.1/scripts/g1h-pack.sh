#!/bin/bash
# O pacote do G1h: o r110 repetido, a base repetida, e as contas que as duas permitem.
#   bash bench/runner/g1h-pack.sh [NAME]    → NAME.tar.gz (default g1h-pack)
# Não corre nada no modelo: são ficheiros que as corridas já escreveram.
set -u
NAME=${1:-g1h-pack}
export PYTHONPATH=bench

if ls runs/*/*/running.pid >/dev/null 2>&1; then
  echo "a rodada ainda está rodando: $(ls runs/*/*/running.pid)"; exit 1
fi

O=$NAME; rm -rf "$O" "$O.tar.gz"; mkdir -p "$O"
err() { echo "$*" | tee -a "$O/erros.txt"; }

# o que vai em cada mundo: os lados repetidos, e o que estava lá antes
declare -A ROUNDS=([A-en]="framepi-r110 framepi-r111q" [B-pt]="framepi-r110 framepi-r111q framepi-r111b3" \
                   [C-ar]="framepi-r110 framepi-r110b framepi-r111q framepi-r111q2 framepi-r111s" \
                   [D-ja]="framepi-r110 framepi-r110b framepi-r111q framepi-r111u")
W="A-en B-pt C-ar D-ja"

# 1. o veredicto, as contas, o critério e como a corrida foi feita
for f in g1h-resultado.md g1h-media-C-ar.md g1h-perdas-C-ar.md \
         g1h-ruido-110-C-ar.md g1h-ruido-base-C-ar.md g1h-ruido-110-D-ja.md g1h-base-D-ja.md \
         g1h-check-runs.txt g1g-ambiente.md g1-ruido.md g1u-dja-vs110.md g1u-dja-vs-q.md \
         g4.md g4.tsv g1b3-B-pt.md g1b3-f4-B-pt.md g1b3-check-runs.txt runs/g1b3-drive.sh \
         g1s-vs-q.md g1s-vs110.md g1s-check-runs.txt runs/g1s2-drive.sh \
         goal.md backlog-framepi.md; do
  [ -f "$f" ] && cp "$f" "$O/" || err "sem $f"
done
[ -f docs/GOAL-1.1.1.md ] && cp docs/GOAL-1.1.1.md "$O/goal-atualizado.md" || err "sem docs/GOAL-1.1.1.md"
[ -f docs/BACKLOG.md ] && cp docs/BACKLOG.md "$O/backlog-atualizado.md" || err "sem docs/BACKLOG.md"
for f in runs/g1h-drive.sh runs/g1g-drive.sh runs/g1s-drive.sh runs/ESTADO.md \
         bench/runner/mean-compare.py bench/runner/stable-losses.py bench/runner/b3-f4.py \
         bench/runner/g4-atoms.py bench/runner/g4-report.py tools/g4-morph.ts tools/a15-gate.ts \
         bench/runner/g1h-pack.sh \
         bench/runner/smoke.sh bench/runner/pi-run.ts bench/runner/check-runs.py; do
  [ -f "$f" ] && cp "$f" "$O/$(basename "$f")" || err "sem $f"
done
for f in g1h-smoke.txt g1h-npm-test.txt g1f-smoke.txt g1f-npm-test.txt; do
  [ -f "$f" ] && cp "$f" "$O/" || err "sem $f (corre a smoke e o npm test antes de empacotar)"
done

# 1b. as sessões das perguntas que se perdem dos dois lados: é o único conjunto de sessões que
#     interessa nesta resolução, e são poucas — vão no tar
if [ -d g1h-perdas-C-ar-sessoes ]; then
  mkdir -p "$O/sessoes-perdas"
  cp g1h-perdas-C-ar-sessoes/* "$O/sessoes-perdas/" 2>/dev/null || err "a copied as sessões"
  echo "file\tlines\tnothing\tsame_search\tread_as_saved\tover_16000" > "$O/sessoes-perdas/README.tsv"
  for f in g1h-perdas-C-ar-sessoes/*.jsonl; do
    python3 - "$f" >> "$O/sessoes-perdas/README.tsv" <<'EOF'
import os, re, sys
f = sys.argv[1]
txt = open(f, encoding='utf-8', errors='replace').read()
print(f"{os.path.basename(f)}\t{txt.count(chr(10))}\t{len(re.findall(r'nothing\\.', txt))}\t"
      f"{len(re.findall(r'same search as before', txt))}\t{len(re.findall(r'read as saved except', txt))}\t"
      f"{sum(1 for l in txt.splitlines() if len(l) > 16000)}")
EOF
  done
else
  err "sem g1h-perdas-C-ar-sessoes"
fi

# 2. a candidata em código: contra a etiqueta 1.1.0 (o que se compara) e os braços cortados
{ git log --oneline v1.1.0..111-q -- src; echo; git diff v1.1.0..111-q -- src; } > "$O/g1h-vs110.diff" || err "git diff v1.1.0 falhou"
[ -s "$O/g1h-vs110.diff" ] || err "g1h-vs110.diff saiu vazio"
{ git log --oneline 111-q..111-u; echo; git diff 111-q..111-u -- src; } > "$O/g1u-vs-q.diff" 2>/dev/null || err "git diff 111-u falhou"
{ git log --oneline 111-q..111-s; echo; git diff 111-q..111-s -- src; } > "$O/g1s-vs-q.diff" 2>/dev/null || err "git diff 111-s falhou"
{ git log --oneline 111-q..b3-affix-facts; echo; git diff 111-q..b3-affix-facts -- src test; } > "$O/g1b3-vs-q.diff" 2>/dev/null || err "git diff b3-affix-facts falhou"
{ git diff main..111-q --stat -- src bench docs; } > "$O/g1h-branch-stat.txt" || err "git diff main falhou"

# 3. por mundo e por ronda: o overall, o que respondeu, como foi pontuado, e que memória abriu
for w in $W; do
  R=(); for r in ${ROUNDS[$w]}; do [ -d "runs/$w/$r" ] && R+=("runs/$w/$r"); done
  [ "${#R[@]}" -gt 0 ] || continue
  echo "# a ordem dos blocos é esta: ${ROUNDS[$w]}" > "$O/score-$w.txt"
  python3 -m framebench score --world "runs/$w/world.json" "${R[@]}" >> "$O/score-$w.txt" 2>>"$O/erros.txt" \
    || err "score falhou: $w"
  for d in "${R[@]}"; do
    mkdir -p "$O/${d#runs/}"
    for f in meta.json answers.jsonl scores.jsonl; do [ -f "$d/$f" ] && cp "$d/$f" "$O/${d#runs/}/"; done
  done
done

# 3b. a aterragem, contada nas sessões das perguntas — as sessões não vão no tar (centenas de MB)
echo "world	round	sessions	nothing	same_search	read_as_saved	over_16000" > "$O/g1h-landing.tsv"
for w in $W; do
  for r in ${ROUNDS[$w]} framepi-r111 framepi-r111p framepi-r111r framepi-r111s-parcial; do
    d="runs/$w/$r/qsessions"
    [ -d "$d" ] || continue
    python3 - "$w" "$r" "$d" >> "$O/g1h-landing.tsv" <<'EOF'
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
# o braço do A9, ainda que parcial: é a única prova de que sem o A9 a espiral volta
[ -d runs/C-ar/framepi-r111s-parcial ] && echo "# nota: C-ar/framepi-r111s-parcial tem 188 de 235 respostas e não foi pontuado; é o braço sem o A9, parado porque uma pergunta passou de 14 minutos" >> "$O/g1h-landing.tsv"

# 4. o aviso, por escrito: um replay sem `project` no meta.json abriu uma memória vazia
python3 - "$O" $W <<'EOF' 2>>"$O/erros.txt"
import json, os, sys
out, worlds = sys.argv[1], sys.argv[2:]
bad = []
with open(os.path.join(out, 'g1h-projectos.tsv'), 'w', encoding='utf-8') as f:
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
