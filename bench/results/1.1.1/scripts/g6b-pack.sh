#!/bin/bash
# O pacote do G6b — o A18b medido nas perguntas que chegam ao fechamento.
#
#   bash bench/runner/g6b-pack.sh        # corre depois das quatro rondas (framepi-r111b, r111b2)
#
# Vai lá dentro:
#   · o compare do subconjunto, por mundo, e os números de cada ronda;
#   · o compare da 1.1.0 × A18 (os três que já estão na raiz: é a pergunta do release);
#   · 5 sessões em que o laço virou resposta CERTA e 5 em que virou resposta ERRADA, por mundo;
#   · o diff da `111-ab` contra a `111-a` — tem de ser texto no `recall.ts` e o teste dele.
set -uo pipefail
ROOT=/root/framepi
cd "$ROOT"
OUT=g6b-pack
rm -rf "$OUT"; mkdir -p "$OUT/sessoes"

# 1) o compare do subconjunto e os números por ronda
for w in C-ar D-ja; do
  PYTHONPATH=bench python3 -I bench/runner/g6b-compare.py --out "g6b-compare-$w.md" "$w" > /dev/null 2>&1 \
    && cp "g6b-compare-$w.md" "$OUT/" && echo "g6b-compare-$w.md"
  for r in framepi-r111a framepi-r111a2 framepi-r111b framepi-r111b2; do
    [ -f "runs/$w/$r/scores.jsonl" ] || continue
    (cd bench && PYTHONPATH=. python3 -m framebench score --world "../runs/$w/world.json" "../runs/$w/$r" \
      > "../$OUT/score-$w-$r.txt" 2>&1) && echo "score $w $r"
  done
done
PYTHONPATH=bench python3 -I bench/runner/g6b-compare.py --out "$OUT/g6b-compare-dois-mundos.md" C-ar,D-ja > /dev/null 2>&1 \
  && echo "g6b-compare-dois-mundos.md"

# 2) a 1.1.0 × o A18 — os três compares que já correm sem GPU
cp g6b-110x111a-C-ar.md g6b-110x111a-D-ja.md g6b-110x111a-dois-mundos.md "$OUT/" 2>/dev/null && echo "os três 110×111a"

# 3) as sessões: o laço que virou resposta, certa e errada
python3 - "$ROOT" "$OUT" <<'PY'
import json, os, shutil, sys
root, out = sys.argv[1], sys.argv[2]
def scores(w, r):
    p = os.path.join(root, "runs", w, r, "scores.jsonl")
    d = {}
    for l in open(p, encoding="utf-8"):
        x = json.loads(l)
        if not x.get("secondary"): d[x["id"]] = x
    return d
def sessions(w, r):
    p = os.path.join(root, "runs", w, r, "answers.jsonl")
    return {json.loads(l)["probe"]: json.loads(l).get("session") for l in open(p, encoding="utf-8")}
for w in ("C-ar", "D-ja"):
    ids = {l.strip() for l in open(os.path.join(root, "runs", "g6b", f"only-{w}.txt"), encoding="utf-8") if l.strip()}
    A = [scores(w, r) for r in ("framepi-r111a", "framepi-r111a2")]
    B = [scores(w, r) for r in ("framepi-r111b", "framepi-r111b2")]
    sB = sessions(w, "framepi-r111b"), sessions(w, "framepi-r111b2")
    have = [k for k in ids if all(k in p for p in A + B)]
    right = [k for k in have if not any(p[k]["ok"] for p in A) and any(p[k]["ok"] for p in B)]
    wrong = [k for k in have if all(p[k]["ok"] for p in A) and not any(p[k]["ok"] for p in B)]
    for kind, lst in (("certa", right), ("errada", wrong)):
        for k in sorted(lst)[:5]:
            for i, ss in enumerate(sB):
                f = ss.get(k)
                if not f or not os.path.exists(f): continue
                dst = os.path.join(out, "sessoes", f"{w}-{kind}-{k.replace('@','_')}-r{i + 1}.jsonl")
                shutil.copy(f, dst)
        print(f"{w}: laço virou resposta {kind} em {len(lst)} perguntas (copiadas {min(len(lst), 5)})")
PY

# 4) o diff da branch medida contra a que o G6 mediu
git diff 111-a 111-ab > "$OUT/111-ab-contra-111-a.diff" 2>/dev/null && echo "111-ab-contra-111-a.diff"
git log --format='%h %s' 111-a..111-ab > "$OUT/111-ab-commits.txt" 2>/dev/null
for w in C-ar D-ja; do for r in framepi-r111b framepi-r111b2; do
  [ -f "runs/$w/$r/meta.json" ] && cp "runs/$w/$r/meta.json" "$OUT/meta-$w-$r.json"
done; done
tar czf g6b-pack.tar.gz "$OUT" && du -h g6b-pack.tar.gz | cut -d$'\t' -f1 | sed 's/^/g6b-pack.tar.gz · /'
