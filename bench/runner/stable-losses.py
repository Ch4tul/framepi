#!/usr/bin/env python3
"""As perdas **estáveis** de um mundo: o que as duas rodadas de um lado acertam e as duas do outro erram.

    PYTHONPATH=bench python3 -I bench/runner/stable-losses.py --out g1h-perdas-C-ar.md C-ar \\
        framepi-r110 framepi-r110b framepi-r111q framepi-r111q2

Uma pergunta que muda entre duas rodadas do mesmo código é ruído. O que sobra quando se pedem **as
duas** rodadas de cada lado é a única coisa que diz alguma coisa nesta resolução. O script escreve a
lista com a classe do erro e a cortada de cada lado, o texto da pergunta e a resposta esperada, e
copia as sessões das perguntas estáveis dos dois lados para `<out>-sessoes/` — são poucas, dá para
mandar.

Também escreve o espelho (as que as duas bases acertam e as duas 1.1.0 erram): se o espelho for do
mesmo tamanho, o conjunto "estável" é simétrico e não diz nada.
"""
import argparse
import json
import os
import shutil
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "bench"))
from framebench import report  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def outcomes(run_dir):
    """id → (ok, classe), tal como o bench pontua."""
    world = json.load(open(os.path.join(os.path.dirname(run_dir), "world.json"), encoding="utf-8"))
    items = report.score_run(world, run_dir)
    return {it["id"]: (bool(it.get("ok")), it.get("cls") or "") for it in items if not it.get("secondary")}


def capped(run_dir):
    out = {}
    p = os.path.join(run_dir, "answers.jsonl")
    if not os.path.exists(p):
        return out
    for line in open(p, encoding="utf-8"):
        try:
            a = json.loads(line)
        except ValueError:
            continue
        out[a.get("probe")] = a.get("capped") or ""
    return out


def sessions(run_dir):
    out = {}
    p = os.path.join(run_dir, "answers.jsonl")
    if not os.path.exists(p):
        return out
    for line in open(p, encoding="utf-8"):
        try:
            a = json.loads(line)
        except ValueError:
            continue
        out[a.get("probe")] = a.get("session") or ""
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("world")
    ap.add_argument("runs", nargs=4, help="A1 A2 B1 B2 — as duas rodadas de cada lado")
    a = ap.parse_args()
    wdir, runs = a.world, a.runs
    dirs = [os.path.join(ROOT, "runs", wdir, r) for r in runs]
    for d in dirs:
        if not os.path.isdir(d):
            sys.exit(f"sem run: {d}")
    world = json.load(open(os.path.join(ROOT, "runs", wdir, "world.json"), encoding="utf-8"))
    probes = {p["id"]: p for p in world["probes"]}
    ok = [outcomes(d) for d in dirs]
    cap = [capped(d) for d in dirs]
    ses = [sessions(d) for d in dirs]

    ids = set.intersection(*[set(o) for o in ok])
    losses = [i for i in sorted(ids) if ok[0][i][0] and ok[1][i][0] and not ok[2][i][0] and not ok[3][i][0]]
    mirror = [i for i in sorted(ids) if not ok[0][i][0] and not ok[1][i][0] and ok[2][i][0] and ok[3][i][0]]
    changed = [i for i in ids if len({ok[0][i][0], ok[1][i][0]}) > 1 or len({ok[2][i][0], ok[3][i][0]}) > 1]

    out_md = a.out or "stable-losses.md"
    sess_dir = out_md.replace(".md", "") + "-sessoes"
    os.makedirs(os.path.join(ROOT, sess_dir), exist_ok=True)
    copied = 0
    for i in losses:
        for side in (0, 1, 2, 3):
            src = ses[side].get(i) or ""
            if src and os.path.exists(src):
                dst = os.path.join(ROOT, sess_dir, f"{runs[side]}__{i.replace('@', '_at_')}.jsonl")
                shutil.copy(src, dst)
                copied += 1

    L = [f"# Perdas estáveis em {wdir}: {' + '.join(runs[:2])} × {' + '.join(runs[2:])}", "",
         f"- perguntas com resultado nos quatro lados: **{len(ids)}**",
         f"- **estáveis** (os dois lados concordam dentro de si): **{len(ids) - len(changed)}**",
         f"- mudam entre as duas rodadas de um mesmo código (ruído puro): **{len(changed)}**",
         f"- **perdas estáveis** — as duas {runs[0].replace('framepi-', '')} acertam, as duas "
         f"{runs[2].replace('framepi-', '')} erram: **{len(losses)}**",
         f"- espelho — as duas bases acertam, as duas da frente erram: **{len(mirror)}**",
         f"- sessões copiadas para `{sess_dir}/`: {copied} ficheiros", ""]
    if losses:
        L += ["| pergunta | dim | momento | classe nas duas de trás | cortada (frente / trás) | o que foi pedido |",
              "|---|---|---|---|---|---|"]
        for i in losses:
            p = probes.get(i, {})
            cls = "/".join(ok[2][i][1] or "?" for _ in (0,)) + "/" + (ok[3][i][1] or "?")
            cp = f"{cap[2].get(i, '') or '—'} / {cap[0].get(i, '') or '—'}"
            q = " ".join(str(p.get("q") or "").split())[:110]
            L.append(f"| {i} | {p.get('dim', '')} | {p.get('at', '')} | {cls} | {cp} | {q} |")
        if mirror:
            L += ["", f"O espelho tem {len(mirror)}: " + ", ".join(mirror[:20])]
    else:
        L += ["Nenhuma pergunta é perdida pelos dois lados ao mesmo tempo: nesta resolução o que se "
              "vê entre estas rodadas é tiragem."]
    open(os.path.join(ROOT, out_md), "w", encoding="utf-8").write("\n".join(L) + "\n")
    print(f"escrito: {out_md} ({len(losses)} perdas estáveis, {len(mirror)} no espelho, "
          f"{len(changed)} a mudar dentro do mesmo código, {copied} sessões copiadas)")


if __name__ == "__main__":
    main()
