#!/usr/bin/env python3
"""A comparação com duas rodadas de cada lado, que o `compare` do bench não aceita.

    PYTHONPATH=bench python3 -I bench/runner/mean-compare.py --out g1h-media-C-ar.md C-ar \\
        framepi-r110 framepi-r110b framepi-r111q framepi-r111q2

Cada grupo passa a valer a média das duas rodadas do seu lado (0, 0,5 ou 1). O resto é o método do
`framebench compare`, copiado de `report.compare`: a diferença por dimensão, todas as dimensões
pesando o mesmo, e um bootstrap de 2 000 amostras a reamostrar dentro de cada dimensão, com o
intervalo de 95% nos percentis 50 e 1 949. O `mcnemar` e o Holm ficam de fora porque com duas
rodadas o resultado de um grupo já não é 0/1 — e é isso que se quer aqui: a referência deixa de ser
uma tiragem e passa a ser a média de duas.

Veredicto com a mesma régua: FAIL se o intervalo inteiro estiver abaixo de zero, PASS se a ponta de
baixo ficar acima de −margem (margem = o que um sistema mostra contra si mesmo), INCONCLUSIVE
se nem uma nem outra.
"""
import argparse
import json
import os
import random
import sys
from collections import defaultdict

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "bench"))
from framebench import report  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIMS = report.DIMS
WD = ""  # o mundo da corrida, posto no main antes de usar


def merged(world, runs):
    """o resultado de cada grupo: a média das rodadas desse lado."""
    per = [report.group_outcomes(report.score_run(world, os.path.join(ROOT, "runs", WD, r)))
           for r in runs]
    keys = set.intersection(*[set(p) for p in per]) if per else set()
    return {k: sum(p[k] for p in per) / len(per) for k in keys}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("--margin", type=float, default=0.03)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("world")
    ap.add_argument("runs", nargs=4, help="A1 A2 B1 B2 — os dois primeiros de um lado, os outros dois do outro")
    a = ap.parse_args()
    global WD
    wdir, runs, WD = a.world, a.runs, a.world
    world = json.load(open(os.path.join(ROOT, "runs", wdir, "world.json"), encoding="utf-8"))
    ga, gb = merged(world, runs[:2]), merged(world, runs[2:])

    rows = defaultdict(list)
    for k in ga.keys() & gb.keys():
        rows[k[0]].append((ga[k], gb[k]))
    rng = random.Random(a.seed)
    res = {}
    for d in DIMS:
        r = rows.get(d)
        if not r:
            continue
        diff = sum(bb - aa for aa, bb in r) / len(r)
        bs = sorted(sum(bb - aa for aa, bb in (rng.choice(r) for _ in r)) / len(r) for _ in range(2000))
        res[d] = dict(n=len(r), a=sum(aa for aa, _ in r) / len(r), b=sum(bb for _, bb in r) / len(r),
                      diff=diff, lo=bs[50], hi=bs[1949])
    dims = [d for d in DIMS if d in res]
    da = sum(res[d]["a"] for d in dims) / max(1, len(dims))
    db = sum(res[d]["b"] for d in dims) / max(1, len(dims))
    boot = []
    for _ in range(2000):
        s = 0.0
        for d in dims:
            r = rows[d]
            s += sum(bb - aa for aa, bb in (rng.choice(r) for _ in r)) / len(r)
        boot.append(s / max(1, len(dims)))
    boot.sort()
    lo, hi = boot[50], boot[1949]
    verdict = "FAIL" if hi < 0 else "PASS" if lo > -a.margin else "INCONCLUSIVE"

    L = [f"# média de duas rodadas: {wdir} · {' + '.join(runs[:2])} × {' + '.join(runs[2:])}", "",
         f"Overall {100 * da:.0f}% → {100 * db:.0f}%: **{100 * (db - da):+.1f} pontos "
         f"(95%: {100 * lo:+.1f} … {100 * hi:+.1f}, {sum(res[d]['n'] for d in dims)} grupos)**. "
         f"Veredicto: **{verdict}**", "",
         "Um grupo vale a média das duas rodadas do seu lado; sem mcnemar nem Holm, porque o resultado "
         "de um grupo deixa de ser 0/1. A margem é "
         f"{a.margin:.2f} — o que um sistema mostra contra si mesmo.", "",
         "| Dim | | grupos | A | B | B−A | 95% CI |", "|---|---|---|---|---|---|---|"]
    for d in dims:
        v = res[d]
        L.append(f"| {d} | {report.NAMES.get(d, '')} | {v['n']} | "
                 f"{100 * v['a']:.0f}% | {100 * v['b']:.0f}% | {100 * v['diff']:+.0f} | "
                 f"{100 * v['lo']:+.0f} … {100 * v['hi']:+.0f} |")
    L += ["", "PASS: a ponta de baixo do intervalo fica acima de −margem. FAIL: o intervalo inteiro "
          "abaixo de zero. INCONCLUSIVE: não se pode excluir uma queda maior que a margem."]
    out = a.out or "-"
    txt = "\n".join(L) + "\n"
    if out == "-":
        print(txt)
    else:
        open(os.path.join(ROOT, out), "w", encoding="utf-8").write(txt)
        print(f"escrito: {out}")


if __name__ == "__main__":
    main()
