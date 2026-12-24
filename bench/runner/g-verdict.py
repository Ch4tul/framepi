#!/usr/bin/env python3
"""G — the release verdict for 1.1.1, read with the rule written before the rounds ran.

The rule is the plan's (`plans/plano-1.1.1-final.md`, phase G), copied here so the tool that
applies it cannot drift from the thing it was promised to apply:

    A/A      : `framepi-110` × `framepi-110b`        — the same code twice: the noise ruler
    Verdict  : `framepi-110b` × `framepi-111c`       — base against the candidate

    It ships, with the caveat written, if:
      (1) the questions cut at the cap fall in ≥ 8 of the 10 worlds, and
      (2) the lower end of the verdict's 95% interval, over the 10 worlds together, is not
          below the lower end of the A/A interval.

Both intervals come from `mean-compare.py: compare_groups` — the framebench method (difference
per dimension, dimensions weighted equally, 2 000 bootstrap resamples inside each dimension,
percentiles 50 and 1 949). The same function measures A/A and the verdict, because a ruler
written twice is two rulers.

    python3 bench/runner/g-verdict.py [--out bench/results/1.1.1/g-verdict.md]
                                      [--worlds A-en,B-pt,...]

What it refuses to do:

- it does not run a missing round and does not quietly drop a missing world. A world without
  all three rounds is named, and the verdict is "not decided" until they exist;
- it does not average cortadas across worlds for criterion (1): the criterion counts worlds;
- it prints each round's `meta.json` provenance (commit, server uptime, start and end), because
  a verdict that cannot say which tree it compared has no weight.
"""
import argparse
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

_spec = importlib.util.spec_from_file_location("mean_compare", os.path.join(HERE, "mean-compare.py"))
assert _spec is not None and _spec.loader is not None  # the file is next to this one
mc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mc)  # main() is guarded; this only takes merged() and compare_groups()

WORLDS = ["A-en", "B-pt", "C-ar", "D-ja", "E-en", "F-pt", "G-ar", "H-ja", "I-en", "J-pt"]
BASE_OLD, BASE_NEW, CAND = "framepi-110", "framepi-110b", "framepi-111c"


def wd(w: str) -> str:
    return f"fb2/{w}"


def rows(w: str, r: str) -> list:
    p = os.path.join(ROOT, "runs", wd(w), r, "answers.jsonl")
    if not os.path.exists(p):
        return []
    return [json.loads(l) for l in open(p, encoding="utf-8") if l.strip()]


def cut(w: str, r: str) -> int:
    """questions the runner stopped at a cap — the same count check-runs prints."""
    return sum(1 for e in rows(w, r) if e.get("capped"))


def answers(w: str, r: str) -> int:
    return len(rows(w, r))


def meta(w: str, r: str) -> dict:
    p = os.path.join(ROOT, "runs", wd(w), r, "meta.json")
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}


def pair(worlds: list, a_runs: list, b_runs: list, seed: int) -> dict:
    if len(worlds) > 1:
        # `merged` takes a path under runs/, so the fb2 prefix goes in here too: passing bare
        # names makes it score the framebench-1 worlds that live at runs/A-en — which exist,
        # which is worse than an error: it returns a number.
        names = [wd(x) for x in worlds]
        ga = mc.merged(names, a_runs, True)
        gb = mc.merged(names, b_runs, True)
    else:
        ga = mc.merged(wd(worlds[0]), a_runs)
        gb = mc.merged(wd(worlds[0]), b_runs)
    return mc.compare_groups(ga, gb, seed)


def pct(x: float) -> str:
    return f"{100 * x:+.1f}"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="bench/results/1.1.1/g-verdict.md")
    ap.add_argument("--worlds", default=",".join(WORLDS))
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()
    worlds = a.worlds.split(",")

    missing = [(w, r) for w in worlds for r in (BASE_OLD, BASE_NEW, CAND) if not rows(w, r)]
    have = [w for w in worlds if all(rows(w, r) for r in (BASE_OLD, BASE_NEW, CAND))]

    L = ["# G — a 1.1.1 contra a árvore de trás", "",
         "Regra pré-registrada (`plans/plano-1.1.1-final.md`, fase G):", "",
         f"- **A/A** — `{BASE_OLD}` × `{BASE_NEW}`: o mesmo código duas vezes, a régua do ruído;",
         f"- **Veredito** — `{BASE_NEW}` × `{CAND}`;",
         "- sai, com a ressalva escrita, se **(1)** as cortadas caem em **≥ 8 de 10** mundos **e**",
         "  **(2)** a ponta de baixo do intervalo do veredito (10 mundos juntos) não fica abaixo",
         "  da ponta de baixo do A/A.", "",
         "O lado de trás **não é o tag `v1.1.0`**: é a árvore com que as rondas de trás foram",
         "corridas — `8286ee3` (1.1.0 + runner + o B3 de 2026-12-03 + o A9) mais o enxerto do",
         "runner (`FB_PROJECT`), que agora está commiteado em `bench/110b`. Dizer «a 1.1.0» seria",
         "descrever uma árvore que nenhuma ronda correu.", ""]

    if missing:
        L += ["## Rondas que faltam", "", "VEREDITO: NAO_DECIDIDO", ""]
        for w, r in missing:
            L.append(f"- `{wd(w)}/{r}` — sem `answers.jsonl`")
        L += ["", "**Veredicto: não decidido.** A régua conta mundos; um mundo a menos é a régua.", ""]

    if have:
        per = {}
        for w in have:
            aa = pair([w], [BASE_OLD, BASE_OLD], [BASE_NEW, BASE_NEW], a.seed)
            vv = pair([w], [BASE_NEW, BASE_NEW], [CAND, CAND], a.seed)
            per[w] = dict(aa=aa, v=vv,
                          cut_a=cut(w, BASE_NEW), cut_b=cut(w, CAND),
                          n_a=answers(w, BASE_NEW), n_b=answers(w, CAND),
                          meta_a=meta(w, BASE_NEW), meta_b=meta(w, CAND))

        L += ["## Por mundo", "",
              "| mundo | grupos | A/A B−A (95%) | veredito B−A (95%) | cortadas trás → frente | caiu? |",
              "|---|--:|---|---|---|---|"]
        fell = 0
        for w in have:
            p = per[w]
            aa, vv = p["aa"], p["v"]
            dropped = p["cut_b"] < p["cut_a"]
            fell += 1 if dropped else 0
            L.append(f"| {w} | {sum(aa['res'][d]['n'] for d in aa['dims'])} | "
                     f"{pct(aa['db'] - aa['da'])} ({pct(aa['lo'])} … {pct(aa['hi'])}) | "
                     f"{pct(vv['db'] - vv['da'])} ({pct(vv['lo'])} … {pct(vv['hi'])}) | "
                     f"{p['cut_a']} → {p['cut_b']} ({p['n_a']} / {p['n_b']} respostas) | "
                     f"{'sim' if dropped else 'não'} |")

        pooled_aa = pair(have, [BASE_OLD, BASE_OLD], [BASE_NEW, BASE_NEW], a.seed)
        pooled_v = pair(have, [BASE_NEW, BASE_NEW], [CAND, CAND], a.seed)
        L += ["", f"## Juntos: {len(have)} mundo(s) — a régua conta {len(have)} de {len(WORLDS)}", "",
              f"- **A/A**: {100 * pooled_aa['da']:.1f}% → {100 * pooled_aa['db']:.1f}% · "
              f"{pct(pooled_aa['db'] - pooled_aa['da'])} pontos "
              f"(95%: {pct(pooled_aa['lo'])} … {pct(pooled_aa['hi'])}) · "
              f"{sum(pooled_aa['res'][d]['n'] for d in pooled_aa['dims'])} grupos",
              f"- **Veredito**: {100 * pooled_v['da']:.1f}% → {100 * pooled_v['db']:.1f}% · "
              f"{pct(pooled_v['db'] - pooled_v['da'])} pontos "
              f"(95%: {pct(pooled_v['lo'])} … {pct(pooled_v['hi'])}) · "
              f"{sum(pooled_v['res'][d]['n'] for d in pooled_v['dims'])} grupos", ""]

        c1 = fell >= 8
        c2 = pooled_v["lo"] >= pooled_aa["lo"]
        # Uma régua que conta mundos não decide com meia dúzia deles. Escrever FAIL com
        # rondas em falta é a pior coisa que este script pode fazer: "FAIL" é uma conclusão,
        # e quem chega daqui a 40 horas não vai abrir a tabela para ver que só havia 3 mundos.
        decided = not missing and len(have) >= len(WORLDS)   # `--worlds` com sub-conjunto é leitura, não decisão
        L += ["## Os dois critérios", "",
              f"1. cortadas caem em ≥ 8 de {len(WORLDS)} mundos: **{fell} caíram** "
              f"({len(have)} corridos) — {'PASS' if c1 else ('ainda não decide' if not decided else 'FALHA')}",
              f"2. ponta de baixo do veredito ({pct(pooled_v['lo'])}) ≥ ponta de baixo do A/A "
              f"({pct(pooled_aa['lo'])}): {'PASS' if c2 else 'FALHA'}", "",
              "**Veredito: " + ("PASS — sai, com a ressalva escrita." if (c1 and c2 and decided)
                                else ("ainda não decidido: faltam rondas, e a régua conta mundos."
                                      if not decided else "FAIL — ver as linhas acima.")) + "**",
              # uma linha só, para o cão de guarda e para quem vem depois de 40 horas:
              # um `grep` não tem de adivinhar se o texto conta como decisão.
              "VEREDITO: " + ("PASS" if (c1 and c2 and decided)
                              else ("NAO_DECIDIDO" if not decided else "FAIL")), ""]

        L += ["## Proveniência de cada ronda", "",
              "| mundo | ronda | commit framepi | bench | servidor há | começou | acabou | pausado |",
              "|---|---|---|---|--:|---|---|--:|"]
        for w in have:
            for label in (BASE_NEW, CAND):
                m = meta(w, label)
                L.append(f"| {w} | {label} | {m.get('framepiCommit', '?')} | {str(m.get('benchCommit', '?'))[:7]} | "
                         f"{m.get('serverUptimeS', '?')} s | {str(m.get('started'))[:19]} | "
                         f"{str(m.get('finished'))[:19]} | {m.get('paused_s', 0)} s |")
        L.append("")

    txt = "\n".join(L) + "\n"
    path = os.path.join(ROOT, a.out)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w", encoding="utf-8").write(txt)
    print(txt)
    print(f"escrito: {a.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
