#!/usr/bin/env python3
"""A escada do fechamento: as rondas do G6b lado a lado, no mesmo subconjunto de perguntas.

    PYTHONPATH=bench python3 -I bench/runner/v-ladder.py C-ar,D-ja \
        --rounds framepi-r111b,framepi-r111b2,framepi-r111c,framepi-r111d,framepi-r111e \
        --ref framepi-r111b,framepi-r111b2 --out bench/results/1.1.1/v-vereditos-1.1.1.md

The reference pair is the same code run twice, so the gap between them is what the model answering
the same question differently is worth. Every candidate is judged against that band by the criterion
written before any of them ran: the cut rounds at most the better reference round's, the hits at
least the worse one's.

The subset is the intersection over **all** the rounds listed, so a question one round did not answer
cannot move any column. Each round carries the commit its `meta.json` recorded, which is the only way
to say later what text the model actually read.
"""

import argparse
import importlib.util
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))


ARCHIVE = os.path.join(HERE, "..", "results", "1.1.1", "scripts")


def load(name, file):
    # os scripts de uma ronda concreta vivem em bench/results/1.1.1/scripts/ desde a
    # limpeza da 1.1.1; os reutilizáveis ficam ao lado deste ficheiro.
    path = os.path.join(HERE, file)
    if not os.path.exists(path):
        path = os.path.join(ARCHIVE, file)
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


g6c = load("g6_closure", "g6-closure.py")
g6b = load("g6b_compare", "g6b-compare.py")
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))


def meta(w, r):
    p = os.path.join(ROOT, "runs", w, r, "meta.json")
    try:
        return json.load(open(p, encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("worlds", help="C-ar, ou C-ar,D-ja")
    ap.add_argument("--rounds", default="framepi-r111b,framepi-r111b2,framepi-r111c,framepi-r111d,framepi-r111e")
    ap.add_argument("--ref", default="framepi-r111b,framepi-r111b2")
    ap.add_argument("--only", default=os.path.join(ROOT, "runs", "g6b", "only-{world}.txt"))
    ap.add_argument("--out", default="")
    a = ap.parse_args()
    rounds = a.rounds.split(",")
    refs = a.ref.split(",")

    L = ["# A escada do fechamento — as rondas do G6b, no mesmo subconjunto", "",
         "As cinco rondas correm sobre a mesma memória gravada (replay de `runs/<mundo>/framepi`),",
         "temperatura 0, thinking off, e limitadas à lista que o runner usou (`runs/g6b/only-<mundo>.txt`).",
         "O que cada uma mudou, na ordem:", "",
         "| ronda | o que o modelo leu no fechamento | árvore |",
         "|---|---|---|",
         "| `framepi-r111b` | `no more searches in this request` — a linha seguinte com o buraco `.:` | `111-ab` (A18b) |",
         "| `framepi-r111b2` | o mesmo código, segunda vez — é a régua do ruído | `111-ab` (A18b) |",
         "| `framepi-r111c` | `no more searches **for now**` — o texto do C1, literais | `111-ab` + C1/C2.1/C2.2 |",
         "| `framepi-r111d` | `no more searches` — sem palavra de tempo | `111-ab` + C1/C2.1/C2.2 |",
         "| `framepi-r111e` | `no more searches in this request` — as palavras medidas, sem o buraco | `111-ab` + C1/C2.1/C2.2 |",
         "",
         "Critério (pré-registrado): cortadas ≤ as da melhor referência; acertos ≥ os da pior.", ""]

    for w in a.worlds.split(","):
        ids = [x.strip() for x in open(a.only.format(world=w), encoding="utf-8") if x.strip()]
        per = {r: g6c.rounds(w, [r]) for r in rounds}
        have = [k for k in ids if all(k in per[r][0] for r in rounds)]
        if not have:
            L.append(f"## {w}: nenhuma pergunta em comum entre todas as rondas")
            continue
        caps = {r: sum(1 for p in per[r] for k in have if p[k]["capped"]) for r in rounds}
        oks = {r: 100 * sum(1.0 if p[k]["ok"] else 0.0 for p in per[r] for k in have) / len(have) for r in rounds}
        fus = {r: sum(1 for p in per[r] for k in have if p[k]["cls"] == "FALSE_UNKNOWN") for r in rounds}
        calls = {r: g6b.calls(w, [r], set(have))[1] for r in rounds}
        grp = {r: g6c.group_score(have, per[r]) for r in rounds}
        i1 = [k for k in have if per[rounds[0]][0][k]["dim"].startswith("I1")]
        i1ok = {r: sum(1 for p in per[r] for k in i1 if p[k]["ok"]) for r in rounds}
        refcaps = [caps[r] for r in refs]
        refoks = [oks[r] for r in refs]

        L += [f"## {w} · {len(have)} perguntas em comum (de {len(ids)} da lista)", "",
              "| ronda | cortadas | acertos | FALSE_UNKNOWN | I1 acertadas | chamadas | placar do bench | commit | tempo real |",
              "|---|--:|--:|--:|--:|--:|--:|---|--:|"]
        for r in rounds:
            m = meta(w, r)
            mins = (m.get("g6b") or {}).get("seconds", 0) / 60
            cut = "ref" if r in refs else ""
            m2 = (m.get("g6b") or {})
            who = m.get("framepiCommit") or m2.get("branch") or m.get("framepiVersion") or "?"
            L.append(f"| `{r}` {cut} | {caps[r]} | {oks[r]:.1f} | {fus[r]} | {i1ok[r]}/{len(i1)} | "
                     f"{calls[r]:.1f} | {grp[r]:.1f} | `{who}` | {mins:.0f} min |")
        for r in rounds:
            if r in refs:
                continue
            c_ok, o_ok = caps[r] <= max(refcaps), oks[r] >= min(refoks)
            lost = [k for k in have if all(per[ref][0][k]["ok"] for ref in refs) and not per[r][0][k]["ok"]]
            gained = [k for k in have if not any(per[ref][0][k]["ok"] for ref in refs) and per[r][0][k]["ok"]]
            L.append(f"- **{r}**: cortadas {caps[r]} ≤ máx({', '.join(str(x) for x in refcaps)}) "
                     f"{'PASS' if c_ok else 'FALHA'} · acertos {oks[r]:.1f} ≥ mín("
                     f"{', '.join(f'{x:.1f}' for x in refoks)}) {'PASS' if o_ok else 'FALHA'} "
                     f"→ **{'PASS' if c_ok and o_ok else 'FALHA'}** · perde {len(lost)}, ganha {len(gained)}"
                     + (f" · perde: {', '.join(lost[:6])}" if lost else ""))
        L.append(f"- a banda das duas referências: cortadas {min(refcaps)}–{max(refcaps)}, "
                 f"acertos {min(refoks):.1f}–{max(refoks):.1f}")
        L.append("")

    L += ["## Leitura", "",
          "As três rondas novas correm na mesma árvore com as mesmas duas mudanças — o contador por",
          "acto de trabalho e a resposta de busca que é só texto a não levar `details.hashes` — e",
          "diferem entre si **só no texto do fechamento**. Nenhuma destas sessões contém uma chamada",
          "que altere o workspace, por isso o contador comporta-se como o antigo: o que se vê aqui é",
          "palavra, não mecânica.", "",
          "- `for now` (r111c) custa 10 a 15 pontos e triplica as cortadas: lê-se como \"ainda não\".",
          "- tirar a palavra de tempo (r111d) recupera parte, mas não chega.",
          "- as palavras que o G6b mediu, **sem o buraco na linha seguinte** (r111e), passam nos dois",
          "  mundos e em todos os eixos: cortadas no fundo da banda, acertos dentro dela no C-ar e",
          "  acima dela no D-ja, menos chamadas por pergunta, e o placar do bench o melhor do D-ja.",
          "",
          "Ou seja: o buraco `request.: answer` não fazia parte do efeito — era mesmo um bug — e o",
          "conserto dos hashes (C2.1) não custou nada medível nestas sessões."]

    text = "\n".join(L)
    print(text)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text + "\n")
    return 0


if __name__ == "__main__":
    main()
