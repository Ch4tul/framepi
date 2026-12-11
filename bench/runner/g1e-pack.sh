#!/bin/bash
# O pacote pequeno do G1e, sem sessões: a parte 1 do A13 é texto, não há nada para comparar
# mensagem a mensagem — o que decide é o compare e os números por ronda.
#   bash bench/runner/g1e-pack.sh [NAME]    → NAME.tar.gz (default g1e-pack)
# Não corre nada no modelo: são ficheiros que as corridas já escreveram.
set -u
NAME=${1:-g1e-pack}
W="A-en B-pt C-ar D-ja"
ROUNDS="framepi-r110 framepi-r111 framepi-r111r framepi-r111p"
export PYTHONPATH=bench

if ls runs/*/*/running.pid >/dev/null 2>&1; then
  echo "a rodada ainda está rodando: $(ls runs/*/*/running.pid)"; exit 1
fi

O=$NAME; rm -rf "$O" "$O.tar.gz"; mkdir -p "$O"
err() { echo "$*" | tee -a "$O/erros.txt"; }

# 1. o que decide, o que diz o goal e o backlog
for f in g1e-resultado.md g1e-memoria.md g1e-vs-r111r.md g1e-numeros.tsv g1e-check-runs.txt goal.md backlog-framepi.md; do
  [ -f "$f" ] && cp "$f" "$O/" || err "sem $f"
done

# 2. a candidata em código, contra a main: o texto que sai, o A15 que fica, e o FB_PROJECT que o
#    replay precisa — o `src` é o que se mede; os testes vão com ele
{ git diff main..111-p -- src docs; echo; git diff main..111-p --stat -- bench; } > "$O/g1e-branch.diff" || err "git diff falhou"
[ -s "$O/g1e-branch.diff" ] || err "g1e-branch.diff saiu vazio"
# o que o braço comparado é, de facto: da etiqueta 1.1.0 até à 111-p, em src. São quatro commits
# (radical japonês, helpers marcados, A9, parte 1 + A15) e é isto que o -4,5 aponta.
{ git log --oneline v1.1.0..111-p -- src; echo; git diff v1.1.0..111-p -- src; } > "$O/g1e-vs110.diff" \
  || err "git diff v1.1.0 falhou"
[ -s "$O/g1e-vs110.diff" ] || err "g1e-vs110.diff saiu vazio"

# 3. por mundo e por ronda: o que respondeu, como foi pontuado, e o que a ronda foi. O `project` do
#    meta.json é o que diz se a ronda abriu a memória da rodada ou uma vazia — foi isso que deixou o
#    primeiro G1e a medir framepi sem memória nenhuma (−59, 195 "não sei" de 235 no A-en).
for w in $W; do
  R=(); for r in $ROUNDS; do [ -d "runs/$w/$r" ] && R+=("runs/$w/$r"); done
  [ "${#R[@]}" -gt 0 ] || continue
  # o overall por mundo (média das dimensões, grupo-estrito) é o que o resultado cita na tabela
  echo "# a ordem dos blocos é esta: $ROUNDS" > "$O/score-$w.txt"
  python3 -m framebench score --world "runs/$w/world.json" "${R[@]}" >> "$O/score-$w.txt" 2>>"$O/erros.txt" \
    || err "score falhou: $w"
  for d in "${R[@]}"; do
    mkdir -p "$O/${d#runs/}"
    for f in meta.json answers.jsonl scores.jsonl; do [ -f "$d/$f" ] && cp "$d/$f" "$O/${d#runs/}/"; done
  done
done

# 4. o aviso, por escrito: um replay sem `project` no meta.json abriu uma memória vazia
python3 - "$O" $W <<'EOF' 2>>"$O/erros.txt"
import csv, json, os, sys
out, worlds = sys.argv[1], sys.argv[2:]
bad = []
for w in worlds:
    seen = {}
    for r in os.listdir(os.path.join(out, 'runs', w)) if os.path.isdir(os.path.join(out, 'runs', w)) else []:
        p = os.path.join(out, 'runs', w, r, 'meta.json')
        if not os.path.exists(p): continue
        try: m = json.load(open(p, encoding='utf-8'))
        except ValueError: continue
        seen[r] = m.get('project')
    if len({v for v in seen.values() if v}) > 1 or None in seen.values():
        bad.append((w, seen))
with open(os.path.join(out, 'g1e-projectos.tsv'), 'w', encoding='utf-8') as f:
    f.write('world\tround\tproject\n')
    for w in worlds:
        for r in ('framepi-r110', 'framepi-r111', 'framepi-r111r', 'framepi-r111p'):
            p = os.path.join(out, 'runs', w, r, 'meta.json')
            if os.path.exists(p):
                f.write(f"{w}\t{r}\t{json.load(open(p, encoding='utf-8')).get('project')}\n")
if bad:
    with open(os.path.join(out, 'erros.txt'), 'a', encoding='utf-8') as f:
        for w, seen in bad: f.write(f'{w}: nem todas as rondas abriram a mesma memória: {seen}\n')
EOF

tar -czf "$O.tar.gz" "$O"
echo "$(du -h "$O.tar.gz" | cut -f1)  $PWD/$O.tar.gz"
[ -s "$O/erros.txt" ] && { echo "erros:"; cat "$O/erros.txt"; }
exit 0
