#!/bin/bash
# O pack da fase G (parte 1): tudo o que a decisão precisa de ter à mão, num directório só.
#
# Regenera do princípio — pontua as rondas, tira os números por ronda, as perdas, as árvores
# e a classificação — e no fim copia o que já está escrito (veredito, A/A, fase V, meta.json).
# Não pergunta nada ao modelo: as rondas estão corridas, e um pack que voltasse a correr os
# mundos não seria um pack, era uma campanha.
#
#   bash bench/results/1.1.1/scripts/g-pack.sh        # escreve bench/results/1.1.1/g-pack/ e o .tar.gz
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../../.." && pwd)
cd "$ROOT"
OUT=bench/results/1.1.1/g-pack
S=bench/results/1.1.1/scripts
WORLDS="A-en B-pt C-ar D-ja E-en F-pt G-ar H-ja I-en J-pt"
ROUNDS="framepi-110,framepi-110b,framepi-111c"

say() { echo "· $*"; }
mkdir -p "$OUT" "$OUT/compares" "$OUT/fase-v" "$OUT/meta"

say "pontuar as rondas (o bench pontua; os tools lêem scores.jsonl)"
for w in $WORLDS; do
  runs=""
  for r in framepi-110 framepi-110b framepi-111c q-search-b; do
    [ -s "runs/fb2/$w/$r/answers.jsonl" ] && runs="$runs runs/fb2/$w/$r"
  done
  PYTHONPATH=bench python3 -m framebench score --world "runs/fb2/$w/world.json" $runs >/dev/null
done

say "os números de cada ronda"
python3 $S/g6-numbers.py --runs runs/fb2 --rounds "$ROUNDS" $WORLDS --out "$OUT/numeros.tsv"

say "a árvore de aprendizado de cada ronda"
python3 $S/g3-tree.py --root runs/fb2 framepi-110 framepi-110b framepi-111c --out "$OUT/arvores.tsv"

say "as perdas (1.1.0 acerta, 1.1.1 erra) e as sessões de cada mundo"
for w in $WORLDS; do
  rm -rf "$OUT/perdas-$w-sessoes"
  python3 $S/g3-losses.py $w framepi-110b framepi-111c --out "$OUT/perdas-$w.md" >/dev/null
done

say "a classificação contra o search (parte 2, nos mundos onde o search foi corrido)"
python3 $S/g3-classify.py --ref framepi-111c --rival q-search-b A-en C-ar D-ja --out "$OUT/classificacao.md" >/dev/null

say "os compares, a fase V e os meta.json"
for f in g-verdict.md g-interim.md g-progress.tsv g-vs-mean110.md g-core-noM3.md g-verdict-noM3.md; do
  [ -s "bench/results/1.1.1/$f" ] && cp "bench/results/1.1.1/$f" "$OUT/compares/$f"
done
for f in bench/results/1.1.1/v-veredito*.md; do [ -s "$f" ] && cp "$f" "$OUT/fase-v/$(basename "$f")"; done
for w in $WORLDS; do
  for r in framepi-110 framepi-110b framepi-111c q-search-b; do
    [ -s "runs/fb2/$w/$r/meta.json" ] && cp "runs/fb2/$w/$r/meta.json" "$OUT/meta/$w--$r.json"
  done
done

tar -czf "$OUT.tar.gz" "$OUT"
say "escrito: $OUT e $OUT.tar.gz ($(du -sh "$OUT.tar.gz" | cut -f1))"
