#!/bin/bash
# O pacote do G3 — o release medido: a 1.1.0 (`framepi-110`) contra a 1.1.1 (`framepi-111`) nos dez
# mundos do framebench-2.
#
#   bash bench/runner/g3-pack.sh          # parte 1: logo que a 1.1.1 terminar
#   bash bench/runner/g3-pack.sh 2        # parte 2: a classificação, quando os sistemas terminarem
#
# Parte 1: os compares (mundo a mundo e os dez juntos, com o veredicto do bench), a tabela por dimensão,
# os números por ronda dos dois braços, as perdas da 1.1.1 por mundo com três sessões cada, a árvore de
# aprendizado de cada ronda, e o `meta.json` de cada ronda (que diz o commit de onde ela veio).
set -uo pipefail
ROOT=/root/framepi
cd "$ROOT"
W="A-en B-pt C-ar D-ja E-en F-pt G-ar H-ja I-en J-pt"
RIVALS="A-en B-pt C-ar D-ja"
PART=${1:-1}
OUT=g3-pack
mkdir -p "$OUT/perdas" "$OUT/sessoes" "$OUT/meta"

if [ "$PART" = 2 ]; then
  # a classificação é só nos mundos onde os sistemas de comparação correram; o C-ar e o D-ja saíram
  # da fila de propósito (16/12), e o `search` deles roda mais tarde, vizinho da 1.1.1
  DONE=""
  for w in $RIVALS; do
    [ -f "runs/fb2/$w/q-search/scores.jsonl" ] && DONE="$DONE $w"
  done
  [ -n "$DONE" ] || { echo "parte 2: nenhum mundo tem os sistemas de comparação completos"; exit 1; }
  PYTHONPATH=bench python3 -I bench/runner/g3-classify.py --out g3-classificacao.md $DONE > /dev/null 2>&1 \
    && cp g3-classificacao.md "$OUT/" && echo "g3-classificacao.md (${DONE## })"
  for w in $DONE; do
    (cd bench && PYTHONPATH=. python3 -m framebench table --out "../g3-tabela-$w.md" \
        "../runs/fb2/$w/world.json" "../runs/fb2/$w/framepi-110" "../runs/fb2/$w/framepi-111" \
        "../runs/fb2/$w/q-none" "../runs/fb2/$w/q-bm25" "../runs/fb2/$w/q-search" \
        "../runs/fb2/$w/q-full" > /dev/null 2>&1) \
      && cp "g3-tabela-$w.md" "$OUT/" && echo "g3-tabela-$w.md"
  done
  # o `-dirty` das rondas: o que estava (e não estava) nas duas árvores
  [ -f g3-dirty.diff ] && cp g3-dirty.diff "$OUT/" && echo "g3-dirty.diff"
  tar czf g3-pack.tar.gz "$OUT" && du -h g3-pack.tar.gz | cut -f1 | sed 's/^/g3-pack.tar.gz · /'
  exit 0
fi

# os compares e as dimensões
for w in $W; do
  for f in "g3-110x111-$w.md" "g3-dim-$w.md"; do
    [ -f "$f" ] && cp "$f" "$OUT/"
  done
done
[ -f g3-110x111-dez.md ] && cp g3-110x111-dez.md "$OUT/" && echo "g3-110x111-dez.md"

# os números por ronda, dos dois braços nos dez mundos
PYTHONPATH=bench python3 -I bench/runner/g6-numbers.py --runs "$ROOT/runs/fb2" \
  --rounds framepi-110,framepi-111 --out g3-numeros.tsv $W > /dev/null 2>&1 \
  && cp g3-numeros.tsv "$OUT/" && echo "g3-numeros.tsv (os dois braços, os dez mundos)"
python3 -I bench/runner/g3-tree.py --out g3-arvores.tsv framepi-110 framepi-111 > /dev/null 2>&1 \
  && cp g3-arvores.tsv "$OUT/" && echo "g3-arvores.tsv"

# as perdas da 1.1.1 por mundo, com as sessões dos tipos que mais aparecem
for w in $W; do
  [ -f "runs/fb2/$w/framepi-111/scores.jsonl" ] || continue
  PYTHONPATH=bench python3 -I bench/runner/g3-losses.py --out "g3-perdas-$w.md" "$w" framepi-110 framepi-111 > /dev/null 2>&1 \
    && cp "g3-perdas-$w.md" "$OUT/perdas/" && echo "perdas $w"
  d="g3-perdas-$w-sessoes"
  [ -d "$d" ] && for f in "$d"/*.jsonl; do cp "$f" "$OUT/sessoes/"; done
done

# o meta.json de cada ronda: que árvore, que commit, quanto demorou
for w in $W; do for r in framepi-110 framepi-111; do
  [ -f "runs/fb2/$w/$r/meta.json" ] && cp "runs/fb2/$w/$r/meta.json" "$OUT/meta/$w--$r.json"
done; done

tar czf g3-pack.tar.gz "$OUT" && du -h g3-pack.tar.gz | cut -f1 | sed 's/^/g3-pack.tar.gz · /'
echo "conteúdo: $(find "$OUT" -type f | wc -l) ficheiros · perdas $(ls "$OUT/perdas" | wc -l) · sessões $(ls "$OUT/sessoes" | wc -l) · metas $(ls "$OUT/meta" | wc -l)"
