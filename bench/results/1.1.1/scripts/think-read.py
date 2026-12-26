#!/usr/bin/env python3
"""A hora de raciocínio, lida: as mesmas perguntas que cortaram, com e sem raciocínio.

Não decide nada da 1.1.1 — a régua está pré-registrada e não olha para isto. Serve para
as notas dizerem com causa o que era o tecto de chamadas: se as perguntas cortadas
passam a acertar quando o modelo pensa, ou se só gastam mais tempo a dizer o mesmo.

O `--replay` volta a perguntar sobre a memória que a própria ronda deixou, por isso o
lado de trás (`framepi-110b`) e o da frente (`framepi-111c`) são comparados consigo
próprios: mesma ronda, mesma memória, mesmas perguntas, só o thinking mudou. O que não
é comparável é o prefixo em cache — o replay é uma sessão nova, e os tokens de cache
não valem como custo de conversa.
"""
import argparse
import json
import os
import statistics
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from repo import root  # noqa: E402
ROOT = root(__file__)
sys.path.insert(0, os.path.join(ROOT, "bench"))
from framebench import report  # noqa: E402

SIDES = [("C-ar", "framepi-110b"), ("C-ar", "framepi-111c"),
         ("D-ja", "framepi-110b"), ("D-ja", "framepi-111c")]


def answers(d: str) -> dict:
    p = os.path.join(ROOT, d, "answers.jsonl")
    if not os.path.exists(p):
        return {}
    out = {}
    for l in open(p, encoding="utf-8"):
        if l.strip():
            r = json.loads(l)
            out[r["probe"]] = r
    return out


def scored(d: str, world: str) -> dict:
    """id → certo/errado, tal como o bench pontua (o replay ainda não tem `scores.jsonl`)."""
    return {it["id"]: bool(it["ok"]) for it in report.score_run(
        json.load(open(os.path.join(ROOT, world), encoding="utf-8")), os.path.join(ROOT, d))}


def cost(rows: list) -> str:
    if not rows:
        return "—"
    ms = [r.get("ms", 0) / 1000 for r in rows]
    calls = [len(r.get("tools") or []) for r in rows]
    tok = [(r.get("usage") or {}).get("input", 0) + (r.get("usage") or {}).get("output", 0) for r in rows]
    return (f"{statistics.median(ms):.0f} s · {statistics.mean(calls):.1f} chamadas · "
            f"{statistics.mean(tok):,.0f} tokens")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    a = ap.parse_args()

    L = ["# A hora de raciocínio — as perguntas que cortavam, com e sem thinking", "",
         "As perguntas são as que a ronda **cortou** no tecto de chamadas, voltadas a "
         "perguntar sobre a memória que a própria ronda deixou (`--replay`). Mesmo mundo, "
         "mesma memória, mesmas perguntas: só o raciocínio mudou (médio).", "",
         "| mundo | lado | cortadas | cortadas com thinking | acertadas antes | acertadas depois | tempo mediano e custo, antes → depois |",
         "|---|---|--:|--:|--:|--:|---|"]
    tot = dict(ids=0, cut_after=0, ok_before=0, ok_after=0, up=0, down=0)
    for w, side in SIDES:
        src, think = f"runs/fb2/{w}/{side}", f"runs/fb2/{w}/r-think-{side.replace('framepi-', '')}"
        world = f"runs/fb2/{w}/world.json"
        A, B = answers(src), answers(think)
        if not A or not B:
            L.append(f"| {w} | {side} | — | — | — | — | sem `answers.jsonl` de um dos lados |")
            continue
        ok_a, ok_b = scored(src, world), scored(think, world)
        ids = [i for i, r in A.items() if r.get("capped")]
        ids = [i for i in ids if i in B]
        cut_after = sum(1 for i in ids if B[i].get("capped"))
        ob = sum(1 for i in ids if ok_a.get(i))
        oa = sum(1 for i in ids if ok_b.get(i))
        up = sum(1 for i in ids if ok_b.get(i) and not ok_a.get(i))
        down = sum(1 for i in ids if ok_a.get(i) and not ok_b.get(i))
        tot["ids"] += len(ids); tot["cut_after"] += cut_after
        tot["ok_before"] += ob; tot["ok_after"] += oa; tot["up"] += up; tot["down"] += down
        L.append(f"| {w} | {side.replace('framepi-', '')} | {len(ids)} | {cut_after} | {ob} | {oa} | "
                 f"{cost([A[i] for i in ids])} → {cost([B[i] for i in ids])} |")
    L += ["", f"**No total:** {tot['ids']} perguntas cortadas → **{tot['cut_after']}** voltam a "
          f"cortar com raciocínio médio; acertadas **{tot['ok_before']} → {tot['ok_after']}** "
          f"({tot['up']} passaram a acertar, {tot['down']} passaram a errar).", "",
          "Lê-se com três ressalvas, e a terceira é a que limita a conclusão:", "",
          "1. Uma pergunta cortada é pontuada como respondida sem resposta, por isso o "
          "'antes' está perto de zero por construção — o número que importa é quantas deixam "
          "de cortar.",
          "2. O replay é uma sessão nova: o prefixo em cache não é o da conversa original, "
          "por isso os tokens de conversa não se comparam; só as chamadas e os segundos.",
          "3. **A memória do replay é a que a ronda deixou, não a que tinha quando a pergunta "
          "foi feita.** O `--replay` copia o `fp` inteiro, e nesse `fp` estão os notes que "
          "as outras perguntas do fim gravaram — no D-ja foram 88, no C-ar 119. Uma pergunta "
          "que no original vinha *antes* dessas notas tem, no replay, notas que não tinha. "
          "Por isso '76 de 130 acertam' é um tecto, não o efeito do raciocínio.", "",
          "O que **não** é artefacto da memória é o custo: 129 de 130 deixam de bater o tecto "
          "de 25 chamadas e a mediana cai de 25 chamadas / 39‑52 s para 4‑5 chamadas / 12‑18 s. "
          "Isso diz que o corte não era falta de capacidade de resposta — era o modelo sem "
          "raciocínio a procurar sem parar. Para medir o efeito do raciocínio sem a memória "
          "emprestada era preciso um instantâneo da memória antes das perguntas do fim (o "
          "runner guarda `memory-mid` para as do meio; do fim não guarda) — fica no backlog.", ""]
    txt = "\n".join(L)
    if a.out:
        open(os.path.join(ROOT, a.out) if not os.path.isabs(a.out) else a.out, "w", encoding="utf-8").write(txt + "\n")
        print("escrito:", a.out)
    else:
        print(txt)
    return 0


if __name__ == "__main__":
    sys.exit(main())
