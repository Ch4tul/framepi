#!/usr/bin/env python3
"""A árvore de aprendizado de cada ronda — os números que a regra de aprendizado deixa atrás de si.

    python3 -I bench/runner/g3-tree.py --out g3-arvores.tsv framepi-110 framepi-111

Lê o `memory-end/framepi/framepi.sqlite` de cada ronda (a memória tal como ela ficou no fim do mundo)
e conta, por mundo e ronda:

· **regras** — quantas regras activas há;
· **pares duplicados** — dois pares de regras que disparam com as mesmas 2+ palavras. É o que o A16
  queria mostrar ao modelo no momento do save; medido à posteriori, é a árvore a engordar;
· **ramos fora do pai** — uma regra com pai que não divide nenhuma palavra com ele: foi ligada ao
  sítio errado;
· **pai ausente** — o pai já não está na memória (foi retirada, e o ramo ficou órfão);
· **novas / edições** — do `log` (op 0 escreve, op 1 edita) e a **razão edições/novas**: editar em
  vez de escrever de novo é o comportamento que se quer;
· **notas** — o total de frames activos, para a duplicata se ler como fracção.

Sem o `--out`, imprime a tabela. Um tsv com estas colunas entra no pacote.
"""
import argparse
import itertools
import json
import os

import sqlite3
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from repo import root
ROOT = root(__file__)
sys.path.insert(0, os.path.join(ROOT, "bench"))

W = ["A-en", "B-pt", "C-ar", "D-ja", "E-en", "F-pt", "G-ar", "H-ja", "I-en", "J-pt"]


def words(trig):
    return {w for w in (trig or "").lower().replace(",", " ").replace("[", " ").replace("]", " ").split() if w}


def tree(db):
    rules = [(r[0], r[1], words(r[2])) for r in db.execute(
        "SELECT id, scope, trigger FROM current WHERE kind='rule'")]
    by_id = {r[0]: r for r in rules}
    allp = samep = 0
    for a, b in itertools.combinations(rules, 2):
        shared = a[2] & b[2]
        if len(shared) >= 2:
            allp += 1
            if a[1] == b[1]:
                samep += 1
    off = orphan = withparent = 0
    for rid, parent in db.execute("SELECT id, parent FROM current WHERE kind='rule' AND parent>0"):
        withparent += 1
        p = by_id.get(parent)
        if p is None:
            orphan += 1
        elif not (p[2] & by_id[rid][2]):
            off += 1
    ops = dict(db.execute("SELECT op, count(*) FROM log GROUP BY op"))
    notes = db.execute("SELECT count(*) FROM current").fetchone()[0]
    new, edit = ops.get(0, 0), ops.get(1, 0)
    return dict(rules=len(rules), dup_any=allp, dup_same=samep, ramos=withparent,
                fora=off, orfos=orphan, novas=new, edicoes=edit,
                ratio=(edit / new if new else 0.0), notas=notes)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("--root", default=os.path.join(ROOT, "runs", "fb2"))
    ap.add_argument("rounds", nargs="+", help="framepi-110 framepi-111")
    a = ap.parse_args()
    cols = ["mundo", "ronda", "notas", "regras", "pares_duplicados", "dup_mesmo_contexto",
            "ramos_com_pai", "ramos_fora_do_pai", "pai_ausente", "novas", "edicoes", "razao_edicoes"]
    L = ["\t".join(cols)]
    for w in W:
        for r in a.rounds:
            p = os.path.join(a.root, w, r, "memory-end", "framepi", "framepi.sqlite")
            if not os.path.exists(p):
                continue
            db = sqlite3.connect(f"file:{p}?mode=ro", uri=True)
            t = tree(db)
            db.close()
            L.append("\t".join([w, r, str(t["notas"]), str(t["rules"]), str(t["dup_any"]), str(t["dup_same"]),
                                str(t["ramos"]), str(t["fora"]), str(t["orfos"]), str(t["novas"]),
                                str(t["edicoes"]), f"{t['ratio']:.3f}"]))
    txt = "\n".join(L) + "\n"
    print(txt)
    if a.out:
        open(os.path.join(ROOT, a.out), "w", encoding="utf-8").write(txt)
        print(f"escrito: {a.out}")


if __name__ == "__main__":
    main()
