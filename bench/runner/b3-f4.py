#!/usr/bin/env python3
"""O critério do B3, lido pergunta a pergunta: a penalidade de morfologia e o par `plain`/`forms`.

    PYTHONPATH=bench python3 -I bench/runner/b3-f4.py --out g1b3-f4.md B-pt framepi-r111q framepi-r111b3

O `compare` do bench dá o overall; o que o item pede é mais estreito: **a penalidade de morfologia
do F4 cai** (a mesma pergunta com outra forma da palavra custava menos) e **nada piora**. Aqui sai o
par — a pergunta dita com as palavras do facto e a mesma pergunta com outra forma — para as duas
rondas, mais a penalidade que o `summarize` calcula, mais o número de cortadas e o placar sem elas.

Não inference nada: lê `scores.jsonl` e `summary.json` de cada ronda.
"""
import argparse
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def scores(run_dir):
    out = {}
    p = os.path.join(run_dir, "scores.jsonl")
    if not os.path.exists(p):
        return out
    for line in open(p, encoding="utf-8"):
        try:
            r = json.loads(line)
        except ValueError:
            continue
        out[r.get("probe") or r.get("id")] = r
    return out


def caps(run_dir):
    n = tot = 0
    p = os.path.join(run_dir, "answers.jsonl")
    if not os.path.exists(p):
        return 0, 0
    for line in open(p, encoding="utf-8"):
        try:
            r = json.loads(line)
        except ValueError:
            continue
        tot += 1
        n += 1 if r.get("capped") else 0
    return n, tot


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("world")
    ap.add_argument("runs", nargs=2, help="a base e o braço do B3")
    a = ap.parse_args()
    world = json.load(open(os.path.join(ROOT, "runs", a.world, "world.json"), encoding="utf-8"))
    probes = {p["id"]: p for p in world["probes"]}
    rounds = a.runs
    dirs = [os.path.join(ROOT, "runs", a.world, r) for r in rounds]
    sc = [scores(d) for d in dirs]
    summ = []
    for d in dirs:
        p = os.path.join(d, "summary.json")
        summ.append(json.load(open(p, encoding="utf-8"))["summary"] if os.path.exists(p) else {})

    def num(pid):
        return int(pid.split(".")[1].split("@")[0])

    forms = [pid for pid, p in probes.items() if p.get("mode") == "forms" and not p.get("secondary")]
    L = [f"# B3 no {a.world}: a pergunta com as palavras do facto e com outra forma", "",
         f"Rondas: **{' × '.join(rounds)}**. O critério do item é a penalidade de morfologia a cair e "
         "nada piorar; o overall é o do `compare`.", "",
         "| penalidade de morfologia (F4) | " + " | ".join(f"**{r.replace('framepi-', '')}**" for r in rounds) + " |",
         "|---|" + "---|" * len(rounds)]
    for key, label in (("morph_penalty", "penalidade de forma: quanto a outra forma custa a mais (menos é melhor)"),
                       ("word_gap_penalty", "penalidade de outras palavras (menos é melhor)"),
                       ("xlang_penalty", "penalidade de noutra língua (menos é melhor)")):
        vals = []
        for s in summ:
            v = (s.get("extra") or {}).get(key)
            vals.append(f"{100 * v:+.0f} pontos" if isinstance(v, (int, float)) else "—")
        L.append(f"| {label} | " + " | ".join(vals) + " |")
    ov = [f"{100 * s.get('overall', 0):.0f}%" for s in summ]
    op = [f"{100 * s['overall_open']:.0f}%" if s.get("overall_open") is not None else "—" for s in summ]
    cp = [f"{caps(d)[0]} de {caps(d)[1]}" for d in dirs]
    L.append("| **overall (o do `compare`)** | " + " | ".join(ov) + " |")
    L.append(f"| overall sem as cortadas pelo tecto | " + " | ".join(op) + " |")
    L.append(f"| cortadas pelo tecto | " + " | ".join(cp) + " |")
    L += ["", "## O par, pergunta a pergunta", "",
          "| pergunta | gémea `plain` | " + " | ".join(r.replace("framepi-", "") + " forma" for r in rounds) + " | " +
          " | ".join(r.replace("framepi-", "") + " plain" for r in rounds) + " |",
          "|---|---|" + "---|" * (2 * len(rounds))]
    moved = 0
    for pid in sorted(forms, key=num):
        twin = next((q for q, p in probes.items() if p.get("mode") == "plain" and p["dim"] == probes[pid]["dim"]
                     and p["at"] == probes[pid]["at"] and num(q) == num(pid) - 1), None)
        cells = []
        for s in sc:
            cells.append("✓" if (s.get(pid) or {}).get("ok") else "✗")
        plains = ["✓" if (s.get(twin) or {}).get("ok") else "✗" for s in sc] if twin else ["—"] * len(rounds)
        if len(set(cells)) > 1:
            moved += 1
        L.append(f"| {pid} | {twin or '—'} | " + " | ".join(cells) + " | " + " | ".join(plains) + " |")
    L += ["", f"Perguntas de forma em que o resultado mudou entre as duas rondas: **{moved} de {len(forms)}**. "
          f"Uma pergunta destas vale {100 // max(len(forms),1)} pontos de penalidade: é dentro do que uma ronda se move a si mesma.",
          "", f"Na ronda de trás, **{sum(1 for pid in forms if (sc[0].get(pid) or {}).get('ok'))} de {len(forms)}** perguntas de "
          "forma já estavam certas sem o B3: a resposta chegou por outro caminho — o bloco que vem sem pedir, "
          "outra nota, ou o modelo adivinhar o ofício. É por isso que o replay de seis perguntas não mostra o "
          "ganho que a porta offline mede (0 de 13 notas de forma alcançadas pelo índice, 10 com os afixos): "
          "o que ele pode mostrar é se fez mal.",
          "", "A leitura não é automática: com 6 perguntas de forma por mundo, uma mudança de duas perguntas "
          "é o que o ruído de uma ronda dá. O que pesa é a direção — se as que mudam são as de forma e não "
          "as `plain` — e o que a porta offline já disse (`g4.md`): 0 de 13 notas de forma alcançadas hoje, "
          "10 com os afixos ligados aos fatos, 0 regressões."]
    out = a.out or "b3-f4.md"
    open(os.path.join(ROOT, out), "w", encoding="utf-8").write("\n".join(L) + "\n")
    print(f"escrito: {out} — {moved} de {len(forms)} perguntas de forma mudaram")


if __name__ == "__main__":
    main()
