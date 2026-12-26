#!/usr/bin/env python3
"""As perdas de uma ronda para outra: o que a 1.1.0 acertava e a 1.1.1 erra, pergunta a pergunta.

    PYTHONPATH=bench python3 -I bench/runner/g3-losses.py --out g3-perdas-A-en.md A-en framepi-110 framepi-111

O `stable-losses.py` pede duas rondas de cada lado, porque lá havia duas; aqui o G3 tem **uma** ronda
por braço, por isso esta versão pede uma de cada e diz-no na própria saída: uma pergunta que muda
entre duas rondadas do mesmo código é ruído, e aqui não há duas rondadas — o que se lista é o que
mudou de versão, e a classe do erro é o que diz se foi a memória ou a sorte.

Escolhe também as **sessões** a mandar: das classes de erro que mais se repetem no mundo, uma sessão
por classe (até 3), copiadas para `<out>-sessoes/`. É a parte que se lê de facto.
"""
import argparse
import collections
import json
import os
import shutil
import sys




sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from repo import root
ROOT = root(__file__)
sys.path.insert(0, os.path.join(ROOT, "bench"))
def scores(w, r):
    d = {}
    for l in open(os.path.join(ROOT, "runs", "fb2", w, r, "scores.jsonl"), encoding="utf-8"):
        x = json.loads(l)
        if not x.get("secondary"):
            d[x["id"]] = x
    return d


def answers(w, r):
    d = {}
    for l in open(os.path.join(ROOT, "runs", "fb2", w, r, "answers.jsonl"), encoding="utf-8"):
        a = json.loads(l)
        d[a["probe"]] = a
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("--worlds", default="", help="todos os dez se vazio; senão A-en,B-pt")
    ap.add_argument("rest", nargs="*", help="<mundo> <a> <b> — uma ronda de cada lado")
    a = ap.parse_args()
    pairs = []
    if a.rest:
        pairs.append((a.rest[0], a.rest[1], a.rest[2]))
    else:
        for w in (a.worlds.split(",") if a.worlds else
                  ["A-en", "B-pt", "C-ar", "D-ja", "E-en", "F-pt", "G-ar", "H-ja", "I-en", "J-pt"]):
            pairs.append((w, "framepi-110", "framepi-111"))
    for w, ra, rb in pairs:
        try:
            A, B = scores(w, ra), scores(w, rb)
        except OSError as e:
            print(f"{w}: {e}")
            continue
        AN, BN = answers(w, ra), answers(w, rb)
        keys = set(A) & set(B)
        losses = [k for k in keys if A[k]["ok"] and not B[k]["ok"]]
        gains = [k for k in keys if B[k]["ok"] and not A[k]["ok"]]
        cls = collections.Counter(B[k]["cls"] for k in losses)
        L = [f"# {w} — {ra} → {rb}: uma ronda de cada lado", "",
             f"{len(keys)} perguntas em comum · **perdidas {len(losses)}** · ganhas {len(gains)}", "",
             "| pergunta | tipo | classe na 1.1.1 | cortada | esperava-se | resposta da 1.1.1 |",
             "|---|---|---|---|---|---|"]
        for k in sorted(losses, key=lambda x: (B[x]["dim"], x)):
            got = (BN.get(k) or {}).get("text", "")
            want = (A[k].get("a") or A[k].get("expected") or "")
            L.append(f"| {k} | {A[k]['dim']} | {B[k]['cls']} | {'sim' if (BN.get(k) or {}).get('capped') else 'não'} "
                     f"| `{str(want)[:46]}` | `{got[:60].replace('|', '/').replace(chr(10), ' ')}` |")
        L += ["", "**classes de erro na 1.1.1:** " + (", ".join(f"{c}:{n}" for c, n in cls.most_common()) or "nenhuma")]
        # as sessões que valem a pena: uma por classe, das classes que mais aparecem
        picked, out = [], None
        if a.out:
            out = os.path.join(ROOT, a.out.replace(".md", "") + "-sessoes")
            os.makedirs(out, exist_ok=True)
        for c, _ in cls.most_common(3):
            for k in sorted(losses, key=lambda x: (B[x]["dim"], x)):
                if B[k]["cls"] != c:
                    continue
                f = (BN.get(k) or {}).get("session")
                if f and os.path.exists(f):
                    picked.append(f"{c} · {k}")
                    if out:
                        shutil.copy(f, os.path.join(out, f"{w}-{c}-{k.replace('@', '_')}.jsonl"))
                break
        L += ["", "**sessões copiadas (uma por classe, as três mais frequentes):**"] + [f"- {p}" for p in picked]
        txt = "\n".join(L) + "\n"
        print(txt)
        if a.out and len(pairs) == 1:
            open(os.path.join(ROOT, a.out), "w", encoding="utf-8").write(txt)
            print(f"escrito: {a.out}")


if __name__ == "__main__":
    main()
