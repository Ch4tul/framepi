#!/usr/bin/env python3
"""
bench/runner/block-compare.py — o bloco de duas versões, nas mesmas sessões.

Lê dois `blocks.tsv` (o que `tools/golden.ts` escreve: um registo por pedido, com
os caracteres do bloco e quantos fatos/regras ele traz) e compara ronda a ronda.

  python3 bench/runner/block-compare.py golden golden-110 --index-a golden/index.tsv

`index.tsv` (de um ou dos dois) entra para os saves por sessão, que não cabem no
blocks.tsv.
"""
import argparse
import csv
import os
import statistics
import sys


def pct(xs, q):
    if not xs:
        return 0
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(q * (len(xs) - 1))))]


def load(path):
    if not os.path.exists(path):
        sys.exit(f"não há {path}")
    by = {}
    for r in csv.DictReader(open(path, encoding="utf-8"), delimiter="\t"):
        by.setdefault(r["world"], []).append(
            (int(r["chars"]), int(r["facts"]), int(r["rules"])))
    return by


def load_index(path):
    out = {}
    if not path or not os.path.exists(path):
        return out
    for r in csv.DictReader(open(path, encoding="utf-8"), delimiter="\t"):
        k = r.get("round") or r.get("world")
        if k:
            out[k] = r
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("a", help="directório do ouro de cima (a versão nova)")
    ap.add_argument("b", help="directório do ouro de baixo (a versão velha)")
    ap.add_argument("--label-a", default=None)
    ap.add_argument("--label-b", default=None)
    ap.add_argument("--index-a", default=None)
    ap.add_argument("--index-b", default=None)
    args = ap.parse_args()

    A, B = load(os.path.join(args.a, "blocks.tsv")), load(os.path.join(args.b, "blocks.tsv"))
    IA = load_index(args.index_a or os.path.join(args.a, "index.tsv"))
    IB = load_index(args.index_b or os.path.join(args.b, "index.tsv"))
    la = args.label_a or os.path.basename(args.a.rstrip("/"))
    lb = args.label_b or os.path.basename(args.b.rstrip("/"))

    print(f"# o bloco: `{la}` contra `{lb}`, nas mesmas sessões")
    print("")
    print("| ronda | pedidos | mediana de caracteres | p90 | máximo | fatos (mediana) | regras (mediana) |")
    print("|---|--:|--:|--:|--:|--:|--:|")
    tot = {"a": [], "b": []}
    for w in sorted(set(A) & set(B)):
        a, b = A[w], B[w]
        tot["a"] += a
        tot["b"] += b
        ca = [x[0] for x in a]
        cb = [x[0] for x in b]
        fa = statistics.median(x[1] for x in a)
        fb = statistics.median(x[1] for x in b)
        ra = statistics.median(x[2] for x in a)
        rb = statistics.median(x[2] for x in b)
        d = 100.0 * (statistics.median(ca) - statistics.median(cb)) / statistics.median(cb) if cb else 0
        print(f"| `{w}` | {len(a)} | {statistics.median(cb):.0f} → **{statistics.median(ca):.0f}** "
              f"({d:+.0f}%) | {pct(cb, 0.9):.0f} → {pct(ca, 0.9):.0f} | {max(cb)} → {max(ca)} | "
              f"{fb:.0f} → {fa:.0f} | {rb:.0f} → {ra:.0f} |")
    ca = [x[0] for x in tot["a"]]
    cb = [x[0] for x in tot["b"]]
    d = 100.0 * (statistics.median(ca) - statistics.median(cb)) / statistics.median(cb)
    print(f"| **todas** | {len(ca)} | {statistics.median(cb):.0f} → **{statistics.median(ca):.0f}** "
          f"({d:+.0f}%) | {pct(cb, 0.9):.0f} → {pct(ca, 0.9):.0f} | {max(cb)} → {max(ca)} | "
          f"{statistics.median(x[1] for x in tot['b']):.0f} → {statistics.median(x[1] for x in tot['a']):.0f} | "
          f"{statistics.median(x[2] for x in tot['b']):.0f} → {statistics.median(x[2] for x in tot['a']):.0f} |")

    if IA or IB:
        print("")
        print("E o que as sessões pediram (por sessão):")
        print("")
        print("| ronda | buscas | saves | fechamentos |")
        print("|---|--:|--:|--:|")
        for w in sorted(set(IA) & set(IB)):
            def per(idx, key):
                r = idx[w]
                sess = float(r.get("sessions") or 1) or 1
                return float(r.get(key) or 0) / sess
            row = [f"`{w}`"]
            for key in ("recalls", "remembers", "closing"):
                row.append(f"{per(IB, key):.1f} → {per(IA, key):.1f}")
            print("| " + " | ".join(row) + " |")
    return 0


if __name__ == "__main__":
    sys.exit(main())
