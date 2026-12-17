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


def overall_score(items):
    """**o mesmo placar do `compare` do g3** — e é este que manda na classificação.

    Não é a taxa de perguntas certas: um grupo (a pergunta e os seus pontos no tempo) só vale 1 quando
    todas as suas perguntas valem 1, e as dezasseis dimensões pesam todas o mesmo. No A-en, a 1.1.0 dá
    249/292 = 85,3% de perguntas certas mas **79,7** de placar — a diferença é isto, e foi o meu erro
    numa tabela dos rivais, que contou a taxa bruta ao lado do placar do bench."""
    per = {}
    for (d, _g), ok in report.group_outcomes(items).items():
        per.setdefault(d, []).append(bool(ok))
    dims = [sum(v) / len(v) for v in per.values()]
    return sum(dims) / len(dims) if dims else None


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
    L += ["Placar **como no compare do g3** (grupo a grupo, dimensões com o mesmo peso). O `core`",
          "(sem o M3) vai a seguir, entre parênteses, porque é o que o `table` do bench usa entre",
          "sistemas diferentes. O comando dos intervalos é o `report.compare` do bench, o mesmo do",
          "`framebench compare`, com a margem dada.", "",
          "| sistema | " + " | ".join(ws) + " | os juntos |", "|---|" + "--:|" * (len(ws) + 1)]
    for r in SYSTEMS:
        if r not in have:
            continue
        cells, ov, co = [], [], []
        for w in ws:
            its = have[r].get(w)
            if not its:
                cells.append("–")
                continue
            cells.append(f"{100 * overall_score(its):.1f} ({100 * core_score(its):.1f})")
            ov.append(overall_score(its))
            co.append(core_score(its))
        # "os juntos" é a **média dos mundos**, não as perguntas dos mundos todas no mesmo tabuleiro:
        # a chave dum grupo é `(dimensão, grupo)` e os mundos partilham os nomes — somar as perguntas
        # todas faz um grupo contar 1 só quando acerta em TODOS os mundos, e o placar caía para baixo
        # do de qualquer mundo (o `none` dava 11,7 com 13,5 e 36,0 ao lado). É a mesma razão por que o
        # `mean-compare.py` põe o mundo na chave quando junta dois.
        both = (f"**{100 * (sum(ov) / len(ov)):.1f}** ({100 * (sum(co) / len(co)):.1f})"
                f" · média de {len(ov)}") if ov else "–"
        L.append(f"| **{r}** | " + " | ".join(cells) + " | " + both + " |")
    L += ["", "## `framepi-111` contra o rival de busca", "",
          "| mundo | placar do rival | placar do framepi | diferença | 95% | veredicto |", "|---|--:|--:|--:|---|---|"]
    pooled_pairs, EXTRA = [], []
    for w in ws:
        x, y = have.get(a.rival, {}).get(w), have.get(a.ref, {}).get(w)
        if not x or not y:
            L.append(f"| {w} | – | – | – | falta uma ronda | – |")
            continue
        # entre sistemas diferentes o bench tira o M3 (a apresentação das personagens é dada de borla
        # ao rival, só o framepi a tem de construir) — é a regra do `table`, e mantém-se aqui. O
        # intervalo com o placar todo, o do compare do g3, vai na coluna seguinte para nada depender
        # de onde se lê.
        pairs = [(w, report.core(x), report.core(y))]
        pooled_pairs += pairs
        c = report.compare(pairs, margin=a.margin)
        call = report.compare([(w, x, y)], margin=a.margin)
        L.append(f"| {w} | {100 * c['overall_a']:.1f} | {100 * c['overall_b']:.1f} | "
                 f"{100 * (c['overall_b'] - c['overall_a']):+.1f} | {100 * c['lo']:+.0f} … {100 * c['hi']:+.0f} | "
                 f"**{c['verdict']}** |")
        EXTRA.append(f"| {w} | {100 * call['overall_a']:.1f} | {100 * call['overall_b']:.1f} | "
                     f"{100 * (call['overall_b'] - call['overall_a']):+.1f} | "
                     f"{100 * call['lo']:+.0f} … {100 * call['hi']:+.0f} | **{call['verdict']}** |")
    L += ["", "### O mesmo compare com o placar todo (com o M3, como no g3)", "",
          "| mundo | placar do rival | placar do framepi | diferença | 95% | veredicto |", "|---|--:|--:|--:|---|---|"]
    L += EXTRA
    L += ["", "### Os juntos"]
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
