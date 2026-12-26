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


def merged(arg, runs, pool=False):
    if isinstance(arg, str):
        return _merged(arg, runs, pool)
    out = {}
    for w in arg:
        out.update(_merged(w, runs, pool))
    return out


def _merged(wname, runs, pool=False):
    """o resultado de cada grupo: a média das rodadas desse lado.

    `pool=True` junta vários mundos num só compare: a chave passa a `(dimensão, mundo:grupo)`, que
    agrupa pela mesma dimensão e não deixa dois mundos partilharem um grupo. É a pergunta do release
    — a 1.1.0 contra a 1.1.1 — respondida com os mundos os dois a contar."""
    world = json.load(open(os.path.join(ROOT, "runs", wname, "world.json"), encoding="utf-8"))
    per = [report.group_outcomes(report.score_run(world, os.path.join(ROOT, "runs", wname, r)))
           for r in runs]
    if pool:
        per = [{(k[0], f"{wname}:{k[1]}"): v for k, v in p.items()} for p in per]
    keys = set.intersection(*[set(p) for p in per]) if per else set()
    return {k: sum(p[k] for p in per) / len(per) for k in keys}


def compare_groups(ga: dict, gb: dict, seed: int = 7, drop: list | None = None) -> dict:
    """O método do `framebench compare`, com um grupo a valer a média das rodadas do seu lado:
    diferença por dimensão, todas as dimensões a pesarem o mesmo, bootstrap de 2 000 amostras a
    reamostrar dentro de cada dimensão, intervalo nos percentis 50 e 1 949.

    Está separado do `main` porque a fase G precisa do mesmo número para dois pares diferentes
    (o A/A e o veredito) e os dois têm de sair do mesmo código — uma régua escrita duas vezes é
    duas réguas. `drop` tira dimensões do placar conjunto (o "core" sem o M3) sem escrever
    segunda régua: `res` continua a mostrá-las, só o conjunto as não conta. Devolve `da`, `db`,
    `lo`, `hi`, `res`, `dims`."""
    rows = defaultdict(list)
    for k in ga.keys() & gb.keys():
        rows[k[0]].append((ga[k], gb[k]))
    rng = random.Random(seed)
    res = {}
    for d in DIMS:
        r = rows.get(d)
        if not r:
            continue
        diff = sum(bb - aa for aa, bb in r) / len(r)
        bs = sorted(sum(bb - aa for aa, bb in (rng.choice(r) for _ in r)) / len(r) for _ in range(2000))
        res[d] = dict(n=len(r), a=sum(aa for aa, _ in r) / len(r), b=sum(bb for _, bb in r) / len(r),
                      diff=diff, lo=bs[50], hi=bs[1949])
    dims = [d for d in DIMS if d in res and d not in (drop or [])]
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
    return dict(da=da, db=db, lo=boot[50], hi=boot[1949], res=res, dims=dims)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("--margin", type=float, default=0.03)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("world", help="o mundo, ou vários separados por vírgula (C-ar,D-ja) para contar os dois juntos")
    ap.add_argument("--drop", default="", help="dimensões fora do placar core, separadas por vírgula (M3)")
    ap.add_argument("runs", nargs=4, help="A1 A2 B1 B2 — os dois primeiros de um lado, os outros dois do outro")
    a = ap.parse_args()
    global WD
    runs, WD, wdir = a.runs, a.world, a.world
    worlds = a.world.split(",")
    pool = len(worlds) > 1
    drop = [x for x in a.drop.split(",") if x]
    ga, gb = merged(worlds, runs[:2], pool) if pool else merged(worlds[0], runs[:2]), \
             merged(worlds, runs[2:], pool) if pool else merged(worlds[0], runs[2:])
    c = compare_groups(ga, gb, a.seed, drop)
    res, dims, da, db, lo, hi = c["res"], c["dims"], c["da"], c["db"], c["lo"], c["hi"]
    verdict = "FAIL" if c["hi"] < 0 else "PASS" if lo > -a.margin else "INCONCLUSIVE"

    L = [f"# média de duas rodadas: {wdir} · {' + '.join(runs[:2])} × {' + '.join(runs[2:])}", "",
         f"Overall {100 * da:.0f}% → {100 * db:.0f}%: **{100 * (db - da):+.1f} pontos "
         f"(95%: {100 * lo:+.1f} … {100 * hi:+.1f}, {sum(res[d]['n'] for d in dims)} grupos"
         + (f", sem {', '.join(drop)}" if drop else "") + ")**. "
         f"Veredicto: **{verdict}**"
         + (f" — placar core sem {', '.join(drop)}; as dimensões excluídas continuam na tabela."
            if drop else "") + ",", ""
         "Um grupo vale a média das duas rodadas do seu lado; sem mcnemar nem Holm, porque o resultado "
         "de um grupo deixa de ser 0/1. A margem é "
         f"{a.margin:.2f} — o que um sistema mostra contra si mesmo.", "",
         "| Dim | | grupos | A | B | B−A | 95% CI |", "|---|---|---|---|---|---|---|"]
    for d in [x for x in DIMS if x in res]:
        v = res[d]
        L.append(f"| {d}{' · fora do core' if d in drop else ''} | {report.NAMES.get(d, '')} | {v['n']} | "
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
