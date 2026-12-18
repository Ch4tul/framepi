#!/usr/bin/env python3
"""G6b — o A18b, medido só nas perguntas que chegam ao fechamento.

    PYTHONPATH=bench python3 -I bench/runner/g6b-compare.py --out g6b-compare.md C-ar,D-ja

Lado de trás: `framepi-r111a` + `framepi-r111a2` (o A18). Lado da frente: `framepi-r111b` +
`framepi-r111b2` (o A18b — o fechamento diz que o pedido do protocolo já foi cumprido). O subconjunto
é a lista que o runner usou (`runs/g6b/only-<mundo>.txt`): as perguntas em que o fechamento disparou
numa das duas rondas do A18 — 77 no C-ar, 67 no D-ja.

Por mundo, o que o pedido pedia:

· **as cortadas** no subconjunto, somando as duas rondas de cada lado (a régua: cair pela metade);
· **os acertos**, pela média das duas rodadas, no subconjunto e no grupo à moda do bench;
· os **`FALSE_UNKNOWN`** — o fechamento novo empurra para a abstenção, e é aí que uma abstenção
  errada se esconde;
· o **I1** (as perguntas em que "não sei" é a resposta), que é onde o laço custava mais;
· **chamadas por pergunta** (o `tools` de cada resposta), porque o laço era 13 chamadas;
· a lista das que **acertaram nas duas rondas do A18 e erram nas duas novas** — a regressão que o
  critério 3 não deixa passar de uma.

Os três critérios vêm no fim, por mundo e juntos.
"""
import argparse
import collections
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# este script foi arquivado em bench/results/1.1.1/scripts/; a raiz do repo está agora a
# quatro níveis, e o `g6-closure.py` que ele usa ficou em bench/runner.
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
_helper = os.path.join(HERE, "g6-closure.py")
if not os.path.exists(_helper):
    _helper = os.path.join(ROOT, "bench", "runner", "g6-closure.py")
_spec = importlib.util.spec_from_file_location("g6_closure", _helper)
g6c = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(g6c)   # rounds() e group_score() são os mesmos do fechamento


def calls(w, runs, ids):
    """chamadas por pergunta: todas as ferramentas, e o `framepi_recall` a solo"""
    tot = rec = n = 0
    for r in runs:
        for l in open(os.path.join(ROOT, "runs", w, r, "answers.jsonl"), encoding="utf-8"):
            a = json.loads(l)
            if a["probe"] not in ids:
                continue
            n += 1
            tl = a.get("tools") or []
            tot += len(tl)
            rec += sum(1 for t in tl if t == "framepi_recall")
    return (tot / n if n else 0.0, rec / n if n else 0.0, n)


def side(w, runs, ids):
    per = g6c.rounds(w, runs)
    have = [k for k in ids if all(k in p for p in per)]
    cap = sum(1 for p in per for k in have if p[k]["capped"])
    ok_mean = 100 * sum(sum(1.0 if p[k]["ok"] else 0.0 for p in per) / len(per) for k in have) / max(len(have), 1)
    grp = g6c.group_score(have, per)
    fu = sum(1 for p in per for k in have if p[k]["cls"] == "FALSE_UNKNOWN")
    i1 = [k for k in have if per[0][k]["dim"].startswith("I1")]
    i1_ok = sum(sum(1.0 if p[k]["ok"] else 0.0 for p in per) for k in i1)
    tool, rec, nq = calls(w, runs, set(have))
    return dict(per=per, ids=have, cap=cap, ok_mean=ok_mean, grp=grp, fu=fu,
                i1=len(i1), i1_ok=i1_ok, tool=tool, rec=rec, nq=nq)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("--base", default="framepi-r111a,framepi-r111a2")
    ap.add_argument("--cand", default="framepi-r111b,framepi-r111b2")
    ap.add_argument("--only", default=os.path.join(ROOT, "runs", "g6b", "only-{world}.txt"))
    ap.add_argument("worlds", help="C-ar, ou C-ar,D-ja")
    a = ap.parse_args()
    L = ["# G6b — as perguntas que chegam ao fechamento", "",
         f"Lado de trás: `{a.base}` (o A18). Frente: `{a.cand}` (o A18b).", ""]
    verdicts = []
    for w in a.worlds.split(","):
        ids = [x.strip() for x in open(a.only.format(world=w), encoding="utf-8") if x.strip()]
        B, C = side(w, a.base.split(","), ids), side(w, a.cand.split(","), ids)
        both_a18 = [k for k in set(B["ids"]) & set(C["ids"]) if all(p[k]["ok"] for p in B["per"])]
        regress = sorted(k for k in both_a18 if not any(p[k]["ok"] for p in C["per"]))
        freed = sorted(k for k in C["ids"] if k not in B["ids"])
        still = [k for k in C["ids"] if any(p[k]["capped"] for p in C["per"])]
        c1 = C["cap"] <= B["cap"] / 2
        c2 = C["ok_mean"] >= B["ok_mean"]
        c3 = len(regress) <= 1
        verdicts.append((w, c1, c2, c3))
        L += [f"## {w} — {len(ids)} perguntas na lista, {len(B['ids'])} com resposta dos dois lados", "",
              "| | A18 | A18b |", "|---|--:|--:|",
              f"| cortadas no subconjunto (2 rondas) | {B['cap']} | **{C['cap']}** ({100 * (C['cap'] - B['cap']) / max(B['cap'], 1):+.0f}%) |",
              f"| acertos, média das 2 rondadas | {B['ok_mean']:.1f} | **{C['ok_mean']:.1f}** ({C['ok_mean'] - B['ok_mean']:+.1f}) |",
              f"| placar do bench no subconjunto | {B['grp']:.1f} | {C['grp']:.1f} |",
              f"| `FALSE_UNKNOWN` | {B['fu']} | {C['fu']} |",
              f"| I1 ({len(B['ids']) and B['i1']} perguntas) · acertos nas 2 rondas | {B['i1']} · {B['i1_ok']:.0f} | {C['i1']} · {C['i1_ok']:.0f} |",
              f"| chamadas por pergunta (todas · `framepi_recall`) | {B['tool']:.1f} · {B['rec']:.1f} | {C['tool']:.1f} · {C['rec']:.1f} |",
              f"| ainda cortadas nas rondas novas | — | {len(still)} |",
              "",
              f"- **critério 1 · as cortadas caem pela metade**: {B['cap']} → {C['cap']} — "
              f"{'PASS' if c1 else 'FALTA'} (a régua é ≤ {B['cap'] / 2:.0f})",
              f"- **critério 2 · os acertos não caem**: {B['ok_mean']:.1f} → {C['ok_mean']:.1f} — {'PASS' if c2 else 'CAIU'}",
              f"- **critério 3 · no máximo 1 regressão**: {len(both_a18)} certas nas duas do A18, "
              f"{len(regress)} erradas nas duas novas — {'PASS' if c3 else 'PASSOU A MEDIDA'}"
              + (f"\n  · {regress}" if regress else ""),
              ""]
    L += ["## Veredicto", ""]
    for w, c1, c2, c3 in verdicts:
        L.append(f"- **{w}**: cortadas {'PASS' if c1 else 'FALTA'} · acertos {'PASS' if c2 else 'CAIU'} "
                 f"· regressões {'PASS' if c3 else 'PASSOU A MEDIDA'}")
    txt = "\n".join(L) + "\n"
    print(txt)
    if a.out:
        open(os.path.join(ROOT, a.out), "w", encoding="utf-8").write(txt)
        print(f"escrito: {a.out}")


if __name__ == "__main__":
    main()
