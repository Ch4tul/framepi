#!/usr/bin/env python3
"""A classificação: o placar **core** de cada sistema nos mundos A a D, e o `framepi-111 − search`
com intervalo, mundo a mundo e os quatro juntos.

    PYTHONPATH=bench python3 -I bench/runner/g3-classify.py --out g3-classificacao.md A-en B-pt C-ar D-ja

O `core` é o placar sem o M3 — o bench dá de borla a apresentação das personagens, e só o framepi
tem de a construir (§o placar do `table`). Comparar sistemas diferentes pelo placar todo é comparar
duas coisas: uma memória contra outra, e a apresentação contra nada. É o `core` que o `table` do bench
usa quando os sistemas são diferentes, e é o que aqui se usa.

O intervalo vem do `report.compare` do bench, sem mudar o método: média das diferenças por dimensão,
cada dimensão a pesar o mesmo, bootstrap de 2 000 reamostragens dentro de cada dimensão, intervalo
nos percentis 50 e 1 949, Holm por dimensão, veredicto de não inferioridade com a margem dada.
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "bench"))
from framebench import report  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SYSTEMS = ["q-none", "q-bm25", "q-search", "q-full", "framepi-110", "framepi-111"]


def core_score(items):
    """o placar do bench (grupo a grupo, cada dimensão a pesar o mesmo) sem o M3 — o `core` do `table`"""
    per = {}
    for (d, _g), ok in report.group_outcomes(items).items():
        if d not in report.SETUP_DIMS:
            per.setdefault(d, []).append(bool(ok))
    dims = [sum(v) / len(v) for v in per.values()]
    return sum(dims) / len(dims) if dims else None


def items(world, w, run):
    try:
        return report.score_run(world, os.path.join(ROOT, "runs", "fb2", w, run))
    except OSError:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("--margin", type=float, default=0.03)
    ap.add_argument("--ref", default="framepi-111")
    ap.add_argument("--rival", default="q-search")
    ap.add_argument("worlds", nargs="*", default=["A-en", "B-pt", "C-ar", "D-ja"])
    a = ap.parse_args()
    ws = a.worlds or ["A-en", "B-pt", "C-ar", "D-ja"]
    L = ["# Classificação — o placar core (sem o M3)", "",
         f"Margem {a.margin:.2f}; veredicto de não inferioridade com o método do bench "
         "(média das diferenças por dimensão, bootstrap 2 000, Holm).", ""]
    have = {}
    for w in ws:
        world = None
        for r in SYSTEMS:
            p = os.path.join(ROOT, "runs", "fb2", w, r, "scores.jsonl")
            if not os.path.exists(p):
                continue
            if world is None:
                import json
                world = json.load(open(os.path.join(ROOT, "runs", "fb2", w, "world.json"), encoding="utf-8"))
            it = items(world, w, r)
            if it:
                have.setdefault(r, {})[w] = it
    L += ["| sistema | " + " | ".join(ws) + " | os juntos |", "|---|" + "--:|" * (len(ws) + 1)]
    for r in SYSTEMS:
        if r not in have:
            continue
        cells, pooled = [], []
        for w in ws:
            its = have[r].get(w)
            cells.append(f"{100 * core_score(its):.1f}" if its else "–")
            pooled += [(w, its)]
        all_core = [100 * core_score([it for _w, xs in pooled for it in xs])] if pooled else []
        L.append(f"| **{r}** | " + " | ".join(cells) + " | " + (f"**{all_core[0]:.1f}**" if all_core else "–") + " |")
    L += ["", "## `framepi-111` contra o rival de busca", "",
          "| mundo | core do rival | core do framepi | diferença | 95% | veredicto |", "|---|--:|--:|--:|---|---|"]
    pooled_pairs = []
    for w in ws:
        x, y = have.get(a.rival, {}).get(w), have.get(a.ref, {}).get(w)
        if not x or not y:
            L.append(f"| {w} | – | – | – | falta uma ronda | – |")
            continue
        pairs = [(w, report.core(x), report.core(y))]  # o compare do bench trata core() como a filtragem do M3
        pooled_pairs += pairs
        c = report.compare(pairs, margin=a.margin)
        L.append(f"| {w} | {100 * c['overall_a']:.1f} | {100 * c['overall_b']:.1f} | "
                 f"{100 * (c['overall_b'] - c['overall_a']):+.1f} | {100 * c['lo']:+.0f} … {100 * c['hi']:+.0f} | "
                 f"**{c['verdict']}** |")
    if pooled_pairs:
        c = report.compare(pooled_pairs, margin=a.margin)
        L.append(f"| **os {len(pooled_pairs)} juntos** | {100 * c['overall_a']:.1f} | {100 * c['overall_b']:.1f} | "
                 f"{100 * (c['overall_b'] - c['overall_a']):+.1f} | {100 * c['lo']:+.0f} … {100 * c['hi']:+.0f} | "
                 f"**{c['verdict']}** |")
        L += ["", "Dimensões em que o framepi é **melhor** / **pior** (Holm p<0,05): "
              + ", ".join(c['better']) + (" · pior: " + ", ".join(c['worse']) if c['worse'] else " · nenhuma dimensão pior"), ]
    txt = "\n".join(L) + "\n"
    print(txt)
    if a.out:
        open(os.path.join(ROOT, a.out), "w", encoding="utf-8").write(txt)
        print(f"escrito: {a.out}")


if __name__ == "__main__":
    main()
