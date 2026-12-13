#!/usr/bin/env python3
"""G4, a parte do B22: que perguntas têm um identificador inteiro no texto.

    python3 -I bench/runner/g4-atoms.py          # escreve g4-atoms.json

A regra de identificador é a do B22, no `atoms.py` do fim do prompt do revisor — não reinventada
aqui. O `tools/g4-morph.ts` lê este ficheiro e mede, com o índice e o ranking reais da extensão, se
a nota que tem a resposta volta entre as 12 primeiras com o átomo na consulta e sem ele.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from atoms import atoms  # type: ignore[import-not-found]  # noqa: E402

WORLDS = ["A-en", "B-pt", "C-ar", "D-ja"]

out: dict[str, dict[str, list[str]]] = {}
for w in WORLDS:
    world = json.load(open(os.path.join(ROOT, "runs", w, "world.json"), encoding="utf-8"))
    got: dict[str, list[str]] = {}
    for p in world["probes"]:
        if p.get("secondary"):
            continue
        a = atoms(p["q"])
        if a:
            got[p["id"]] = a
    out[w] = got
    print(f"{w}: {len(got)} perguntas com identificador no texto")

with open(os.path.join(ROOT, "g4-atoms.json"), "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False)
print("escrito: g4-atoms.json")
