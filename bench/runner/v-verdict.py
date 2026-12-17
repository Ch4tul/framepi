#!/usr/bin/env python3
"""Fase V: o texto novo do fechamento, medido nas perguntas que chegam ao fechamento.

    PYTHONPATH=bench python3 -I bench/runner/v-verdict.py C-ar,D-ja \
        --cand framepi-r111c --base framepi-r111b,framepi-r111b2

The criterion was written before the round ran:

* the cut rounds, at most what the better of the two reference rounds got;
* the hits, at least what the worse of the two got.

Both are read on the same subset of questions — the ones the runner was limited to (`only-<world>.txt`)
and answered in all three rounds — so a question nobody answered cannot move either side. The two
reference rounds are the same code run twice: they say how much of any difference is the model
answering the same question differently, which is why the criterion is a band and not a delta.

Also printed, because the closing is where an abstention can hide: the FALSE_UNKNOWN, the I1 answers,
the calls per question, and the questions that both reference rounds got right and the new one loses.
"""

import argparse
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


g6c = load("g6_closure", "g6-closure.py")      # rounds() e group_score(), os mesmos do fechamento
g6b = load("g6b_compare", "g6b-compare.py")    # calls(), as chamadas por pergunta
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("worlds", help="C-ar, ou C-ar,D-ja")
    ap.add_argument("--cand", default="framepi-r111c")
    ap.add_argument("--base", default="framepi-r111b,framepi-r111b2")
    ap.add_argument("--only", default=os.path.join(ROOT, "runs", "g6b", "only-{world}.txt"))
    ap.add_argument("--out", default="")
    a = ap.parse_args()

    lines = ["# Fase V — o fechamento novo nas perguntas que chegam ao fechamento", "",
             f"Frente: `{a.cand}` (a `111-ab` com C1 e C2.1–2). Referência: `{a.base}` (o A18b, duas rondas).",
             "",
             "Critério escrito antes da rodada: as cortadas no máximo iguais às da melhor das duas,",
             "os acertos no mínimo iguais aos da pior das duas.", ""]
    worst = []
    for w in a.worlds.split(","):
        ids = [x.strip() for x in open(a.only.format(world=w), encoding="utf-8") if x.strip()]
        cand = g6c.rounds(w, [a.cand])
        refs = [g6c.rounds(w, [r]) for r in a.base.split(",")]
        have = [k for k in ids if all(k in p for p in cand + refs)]
        if not have:
            lines.append(f"## {w}: nenhuma pergunta em comum — a ronda não existe ou não respondeu")
            continue

        def cap(per):
            return sum(1 for p in per for k in have if p[k]["capped"])

        def ok_pct(per):
            return 100 * sum(1.0 if p[k]["ok"] else 0.0 for p in per for k in have) / (len(per) * len(have))

        def fu(per):
            return sum(1 for p in per for k in have if p[k]["cls"] == "FALSE_UNKNOWN")

        c, r1, r2 = cap(cand), cap(refs[0]), cap(refs[1])
        oc, o1, o2 = ok_pct(cand), ok_pct(refs[0]), ok_pct(refs[1])
        cut_ok, hit_ok = c <= max(r1, r2), oc >= min(o1, o2)
        i1 = [k for k in have if cand[0][k]["dim"].startswith("I1")]
        calls = g6b.calls(w, [a.cand], set(have))[1]
        lost = [k for k in have if all(all(p[k]["ok"] for p in r) for r in refs) and not cand[0][k]["ok"]]
        lines += [f"## {w} · {len(have)} perguntas em comum", "",
                  f"| | cortadas | acertos | FALSE_UNKNOWN | chamadas por pergunta |", "|---|--:|--:|--:|--:|",
                  f"| `{a.base.split(',')[0]}` | {r1} | {o1:.1f} | {fu(refs[0])} | — |",
                  f"| `{a.base.split(',')[1]}` | {r2} | {o2:.1f} | {fu(refs[1])} | — |",
                  f"| **`{a.cand}`** | **{c}** | **{oc:.1f}** | **{fu(cand)}** | {calls:.1f} |",
                  "",
                  f"- cortadas {c} ≤ max({r1}, {r2}) → **{'PASS' if cut_ok else 'FALHA'}**",
                  f"- acertos {oc:.1f} ≥ min({o1:.1f}, {o2:.1f}) → **{'PASS' if hit_ok else 'FALHA'}**",
                  f"- I1: {len(i1)} perguntas, {sum(1 for p in cand for k in i1 if p[k]['ok'])} acertos na ronda nova",
                  f"- perderam-se as que as duas de referência acertavam: {len(lost)}"
                  + (f" — {', '.join(lost[:8])}" if lost else ""),
                  "", f"**{w}: {'PASS' if cut_ok and hit_ok else 'FALHA'}**", ""]
        if not (cut_ok and hit_ok):
            worst.append(w)

    lines.append(f"**Veredicto da fase V: {'PASS' if not worst else 'FALHA — ' + ', '.join(worst)}.**")
    text = "\n".join(lines)
    print(text)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text + "\n")
    return 0 if not worst else 1


if __name__ == "__main__":
    sys.exit(main())
