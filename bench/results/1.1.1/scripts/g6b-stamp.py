#!/usr/bin/env python3
"""Põe no `meta.json` das rondas do G6b o bloco que a drive escreve: a lista que as limitou, quantas
perguntas tinham, e o **tempo real**. Idempotente — pode correr sobre rondas já acabadas.

    python3 -I bench/runner/g6b-stamp.py C-ar/framepi-r111b C-ar/framepi-r111b2 ...

Sem argumentos, percorre `runs/{C-ar,D-ja}/framepi-r111b*`. O tempo vem do `started`/`finished` que o
runner escreveu; se faltar o `finished`, usa o último `at` do `answers.jsonl`.
"""
import datetime as dt
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BRANCH = "111-ab (111-a + A18b)"


def f(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def stamp(raw):
    path = raw.strip("/")
    w = path.strip("/").split("/")[-2]
    only = os.path.join(ROOT, "runs", "g6b", f"only-{w}.txt")
    if not os.path.exists(only):
        return f"{path}: sem {os.path.relpath(only, ROOT)}"
    n = sum(1 for l in open(only, encoding="utf-8") if l.strip())
    mp = os.path.join(ROOT, "runs", path, "meta.json")
    if not os.path.exists(mp):
        return f"{path}: sem meta.json"
    m = json.load(open(mp, encoding="utf-8"))
    if "fp-111ab" not in (m.get("framepi") or ""):
        return f"{path}: a extensão não é a da 111-ab ({m.get('framepi')}) — fica como está"
    secs = None
    if m.get("started") and m.get("finished"):
        secs = (f(m["finished"]) - f(m["started"])).total_seconds()
    else:
        ans = os.path.join(ROOT, "runs", path, "answers.jsonl")
        at = [json.loads(l).get("at") for l in open(ans, encoding="utf-8")] if os.path.exists(ans) else []
        at = [a for a in at if a]
        if len(at) > 1:
            secs = (f(at[-1]) - f(at[0])).total_seconds()
    have = sum(1 for _ in open(os.path.join(ROOT, "runs", path, "answers.jsonl"), encoding="utf-8")) \
        if os.path.exists(os.path.join(ROOT, "runs", path, "answers.jsonl")) else 0
    m["g6b"] = {"only": os.path.relpath(only, ROOT), "questions": n, "answers": have,
                "seconds": int(secs) if secs is not None else None, "branch": BRANCH}
    json.dump(m, open(mp, "w", encoding="utf-8"), indent=2)
    return f"{path}: {have} respostas de {n} perguntas · {'' if secs is None else f'{secs/3600:.2f} h real'} · {m.get('project')}"


targets = sys.argv[1:] or [p[len(ROOT) + 5: -10] for p in
                           sorted(glob.glob(os.path.join(ROOT, "runs", "C-ar", "framepi-r111b*", "meta.json"))) +
                           sorted(glob.glob(os.path.join(ROOT, "runs", "D-ja", "framepi-r111b*", "meta.json")))]
for t in targets:
    if ".fb1-" in t:
        continue
    print(stamp(t))
