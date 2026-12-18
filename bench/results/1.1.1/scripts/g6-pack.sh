#!/bin/bash
# O pacote pequeno do G6: o resultado, os compares, os números, os fechamentos e as sessões.
#
#   bash bench/runner/g6-pack.sh
#
# Das perguntas em que o fechamento disparou, vão **10 sessões em que a resposta saiu certa e 10 em que
# saiu errada** por mundo, tiradas da primeira ronda de cada mundo e escolhidas por tipo de pergunta
# diferente — é o que se lê a olho para saber o que o fechamento entrega quando funciona e quando não.
set -uo pipefail
ROOT=/root/framepi
cd "$ROOT"
O=/tmp/g6-pack
rm -rf "$O" && mkdir -p "$O"
err=""

for f in g6-resultado.md g6-numeros.tsv g6-fechamentos.tsv g6-check-runs.txt \
         g6-media-C-ar.md g6-media-D-ja.md g6-media-dois-mundos.md g6-media-base-D-ja.md \
         g6-111q-x-111a-C-ar.md g6-111q-x-111a-D-ja.md g6-111s-x-111a-C-ar.md g6-ruido-base-D-ja.md \
         bench/runner/g6-closure.py bench/runner/g6-numbers.py bench/runner/g6-pack.sh runs/g6-drive.sh; do
  [ -f "$f" ] && cp "$f" "$O/" || err="$err sem $f"
done

# 10 certas e 10 erradas por mundo, tipos diferentes sempre que houver
python3 - "$O" <<'PY'
import collections, os, shutil, sys
o = sys.argv[1]
rows = [l.split("\t") for l in open("g6-fechamentos.tsv", encoding="utf-8").read().splitlines()[1:]]
by = collections.defaultdict(lambda: collections.defaultdict(list))
for w, r, p, dim, ok, sess in rows:
    by[w]["errado" if ok == "0" else "certa"].append((dim, p, sess))
for w, d in by.items():
    first = {}
    for kind, lst in d.items():
        seen, take = set(), []
        for dim, p, sess in sorted(lst):        # tipos diferentes primeiro
            if dim in seen and len(take) < 10:
                continue
            seen.add(dim)
            take.append((dim, p, sess))
        first[kind] = take[:10]
    for kind, lst in first.items():
        dst = os.path.join(o, "sessoes-fechamento", w, kind)
        os.makedirs(dst, exist_ok=True)
        for dim, p, sess in lst:
            if sess and os.path.exists(sess):
                shutil.copy(sess, os.path.join(dst, f"{dim}-{p}.jsonl"))
            else:
                print(f"sem sessão: {w} {kind} {p}")
        print(f"{w}/{kind}: {len(lst)} sessões ({', '.join(sorted({d for d, _, _ in lst}))})")
PY

tar czf g6-pack.tar.gz -C /tmp g6-pack
echo "g6-pack.tar.gz: $(du -h g6-pack.tar.gz | cut -f1) · $(tar tzf g6-pack.tar.gz | wc -l) ficheiros"
tar tzf g6-pack.tar.gz | grep -vE "sessoes" | sed 's#g6-pack/##' | sort | tr '\n' ' ' | cut -c1-400
echo
[ -z "$err" ] || echo "quebras:$err"
