#!/usr/bin/env python3
"""O que o fechamento do A18 fez, para lá do placar: o subconjunto aberto nos DOIS lados, as
perguntas que o teto libertou, as regressões, os `FALSE_UNKNOWN` e os fechamentos por tipo.

    PYTHONPATH=bench python3 -I bench/runner/g6-closure.py C-ar framepi-r111q,framepi-r111q2 framepi-r111a,framepi-r111a2

O `overall_open` do `framebench score` não compara as duas metades do G6: o lado que corta menos tem
um conjunto de perguntas abertas maior e mais difícil, e isso puxa a média para baixo sem que nada
tenha piorado. Aqui comparam-se só as perguntas que ficaram abertas nos dois lados — é a régua do
critério 2 ("o placar sem as cortadas não cai mais que um ponto").
"""
import argparse
import collections
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def rounds(w, names):
    """id → por ronda: ok, cls, capped, dim, group"""
    per = []
    for r in names:
        d = {}
        for l in open(os.path.join(ROOT, "runs", w, r, "scores.jsonl"), encoding="utf-8"):
            x = json.loads(l)
            if x.get("secondary"):
                continue
            d[x["id"]] = x
        cap = {}
        for l in open(os.path.join(ROOT, "runs", w, r, "answers.jsonl"), encoding="utf-8"):
            a = json.loads(l)
            cap[a["probe"]] = bool(a.get("capped"))
        for k in d:
            d[k]["capped"] = cap.get(k, False)
        per.append(d)
    return per


def group_score(ids, per):
    """o placar do bench (grupo a grupo, todas as dimensões pesando o mesmo) num subconjunto"""
    g = collections.defaultdict(list)
    for k in ids:
        g[(per[0][k]["dim"], per[0][k]["group"])].append([1.0 if s[k]["ok"] else 0.0 for s in per])
    # um grupo vale 1 quando todas as suas perguntas valem 1 em todas as rondas do lado
    return 100 * sum(1 for v in g.values() if all(all(x == 1.0 for x in r) for r in v)) / max(len(g), 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("world")
    ap.add_argument("base", help="rondas do lado de trás, separadas por vírgula")
    ap.add_argument("cand", help="rondas do lado da candidata, separadas por vírgula")
    a = ap.parse_args()
    B = rounds(a.world, a.base.split(","))
    C = rounds(a.world, a.cand.split(","))
    keys = set.intersection(*[set(x) for x in B + C])
    both = [k for k in keys if not any(x[k]["capped"] for x in B + C)]
    freed = [k for k in keys if all(x[k]["capped"] for x in B) and not any(x[k]["capped"] for x in C)]
    still = [k for k in keys if all(x[k]["capped"] for x in B + C)]
    sb, sc = group_score(both, B), group_score(both, C)
    print(f"{a.world}: {len(both)} perguntas abertas nos dois lados · {len(freed)} libertadas do teto · {len(still)} ainda cortadas")
    print(f"  placar no mesmo subconjunto: base {sb:.1f} → A18 {sc:.1f} ({sc - sb:+.1f})")
    # o ganho vem das que o teto tinha congelado
    right = sum(1 for k in freed if any(s[k]["ok"] for s in C))
    print(f"  das libertadas, com alguma ronda certa no A18: {right}/{len(freed)}")
    # regressão honesta: certas em todas as rondas da base, erradas em todas do A18
    reg = [k for k in both if all(s[k]["ok"] for s in B) and not any(s[k]["ok"] for s in C)]
    print(f"  certas em todas as rondas da base e erradas em todas do A18: {len(reg)}"
          + (f" — {sorted(reg)[:8]}" if reg else ""))
    for name, S in (("base", B), ("A18", C)):
        fu = {k for k in both if any(s[k]["cls"] == "FALSE_UNKNOWN" for s in S)}
        dim = collections.Counter(B[0][k]["dim"] for k in fu)
        print(f"  FALSE_UNKNOWN ({name}) no mesmo subconjunto: {len(fu)} · por tipo: "
              + ", ".join(f"{d}:{c}" for d, c in sorted(dim.items(), key=lambda x: -x[1])))
    cort = collections.Counter(B[0][k]["dim"] for k in keys if all(x[k]["capped"] for x in B))
    cort2 = collections.Counter(B[0][k]["dim"] for k in keys if all(x[k]["capped"] for x in C))
    print("  cortadas por tipo — base:", ", ".join(f"{d}:{c}" for d, c in sorted(cort.items(), key=lambda x: -x[1])))
    print("  cortadas por tipo — A18 :", ", ".join(f"{d}:{c}" for d, c in sorted(cort2.items(), key=lambda x: -x[1])))


if __name__ == "__main__":
    main()
