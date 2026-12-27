#!/usr/bin/env python3
"""Os números de cada ronda do G6, lado a lado, num TSV.

    PYTHONPATH=bench python3 -I bench/runner/g6-numbers.py --out g6-numeros.tsv C-ar D-ja

Por ronda: o placar inteiro, o placar **sem as perguntas cortadas no teto** e quantas cortadas, quantos
fechamentos do A18 dispararam e quantos deles saíram certos, chamadas por pergunta, segundos por
pergunta (mediana, média, máximo) e os segundos passados com `runs/PAUSE` levantado, `FALSE_UNKNOWN`,
as classes do I1 e os **tokens** — por pergunta e por turno vivido, com o que veio do cache à parte.

Os tokens vêm da régua do bench (`report.costs`), não de uma conta minha: são os mesmos números que
o `framebench table` mostra. Separar o `cacheRead` é o que deixa ver se as instruções fixas de 760
tokens estão mesmo a ser lidas do cache ou a ser pagas de cada vez.

O placar é o do bench (`report.score_run` e `report.summarize`), não um parecido: é o mesmo número que
sai em `framebench score` e nos compares. A linha do fechamento é lida de `src/core/recall.ts`, para
este script não poder ficar para trás dela.

Para o critério do G6: as cortadas têm de cair para metade ou menos, o placar sem as cortadas não pode
cair mais de um ponto, e a média das duas rodadas não pode ficar abaixo da base.
"""
import argparse
import collections
import json
import os
import re
import statistics
import sys
from typing import Any


sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from repo import root
ROOT = root(__file__)
sys.path.insert(0, os.path.join(ROOT, "bench"))
from framebench import report  # noqa: E402

# as rondas que interessam, na ordem em que fazem sentido ler
ROUNDS = ["framepi-r110", "framepi-r110b", "framepi-r111q", "framepi-r111q2", "framepi-r111s",
          "framepi-r111a", "framepi-r111a2"]


def closing_line(extension=None):
    """A linha do fechamento, lida do TS que a ronda usou — `meta.json` diz que extensão foi, e o núcleo
    fica ao lado dela. Sem ronda dada, lê a do repo. Se o TS mudar a palavra, este script muda com ele."""
    here = os.path.join(ROOT, "src", "core", "recall.ts")
    tries = [os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(extension))), "core", "recall.ts")] if extension else []
    tries.append(here)
    for p in tries:
        try:
            src = open(p, encoding="utf-8").read()
            # 1.1.1 (A18b): o facto mora no `STOP` e as três linhas começam todas por ele — é o
            # marcador mais curto que nenhuma resposta de busca tem. O `NO_MORE` passou a ser um
            # template literal (`${STOP}: …`), que a expressão antiga, de aspas, já não apanhava.
            # `export` deixou de lá estar: em 1.1.1 o `NO_MORE` é um const de módulo em
            # `src/core/recall.ts`, não uma exportação — a expressão antiga, com `export`,
            # voltava None e o fechamento contava zero em todas as rondas, o que é pior do
            # que um erro: é um número plausível errado.
            stop = re.search(r'(?:export\s+)?const STOP = "([^"]+)"', src)
            if stop:
                return stop.group(1)
            m = re.search(r'(?:export\s+)?const NO_MORE = "([^"]+)"', src)
            if m:
                # as duas linhas do fechamento — a que nada encontrou e a que encontrou notas —
                # começam com a mesma frase; o resto é o que muda. O que se procura na sessão
                # é o começo partilhado, senão conta-se só metade dos fechamentos.
                return m.group(1).split(":")[0].strip()
        except OSError:
            continue
    return None


def closed_in(rundir, line):
    """As perguntas cujo fecho levou ao fechamento. Lidas na sessão de cada pergunta, que é o que o
    modelo viu — `answers.jsonl` só regista o texto final."""
    out = set()
    if not line or not os.path.exists(os.path.join(rundir, "answers.jsonl")):
        return out
    for l in open(os.path.join(rundir, "answers.jsonl"), encoding="utf-8"):
        if not l.strip():
            continue
        r = json.loads(l)
        f = r.get("session") or ""
        if not f:
            continue
        if not os.path.exists(f):
            f = os.path.join(rundir, os.path.basename(f))     # uma sessão movida com a ronda
        try:
            if line in open(f, encoding="utf-8", errors="replace").read():
                out.add(r.get("probe"))
        except OSError:
            pass
    return out


def ms_stats(path):
    v = [json.loads(l).get("ms", 0) / 1000 for l in open(path, encoding="utf-8") if l.strip()]
    if not v:
        return dict(median=0.0, mean=0.0, mx=0.0)
    return dict(median=round(statistics.median(v), 1), mean=round(sum(v) / len(v), 1), mx=round(max(v), 1))


HEAD = ["world", "round", "n", "overall", "no_capped", "capped", "closed", "closed_ok",
        "calls_q", "s_q_med", "s_q_mean", "s_q_max", "paused_s", "hours", "FALSE_UNKNOWN", "I1 by class",
        "tok_q_in", "tok_q_out", "tok_q_cache", "tok_turn_in", "tok_turn_out", "tok_turn_cache"]


def hours(meta):
    """as horas reais da ronda, com as pausas dentro delas descontadas"""
    import datetime as _dt
    st, en = meta.get("started"), meta.get("finished")
    if not (st and en):
        return ""
    try:
        f = lambda x: _dt.datetime.fromisoformat(str(x).replace("Z", "+00:00"))
        h = (f(en) - f(st)).total_seconds() / 3600 - float(meta.get("paused_s") or 0) / 3600
    except (ValueError, TypeError):
        return ""
    return f"{max(h, 0.0):.2f}"


def closed_rows(world, wdir, rundir, name, line, items):
    """uma linha por pergunta em que o fechamento apareceu na sessão, com o veredicto do bench — é o
    que o pacote do G6 mostra: as que o fechamento ajudou e as que não ajudaram"""
    ok = {it["id"]: bool(it["ok"]) for it in items}
    dim = {it["id"]: it["dim"] for it in items}
    out = []
    for l in open(os.path.join(rundir, "answers.jsonl"), encoding="utf-8"):
        if not l.strip():
            continue
        r = json.loads(l)
        f = r.get("session") or ""
        if not f or not os.path.exists(f):
            continue
        try:
            txt = open(f, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        if line and line in txt:
            out.append([wdir, name, str(r.get("probe")), dim.get(r.get("probe"), "?"),
                        "1" if ok.get(r.get("probe")) else "0", f])
    return out


def row(world, wdir, rundir, name, line):
    # report.py is untyped; these three carry the placar, and pyright has nothing to read there
    meta = {}
    if os.path.exists(os.path.join(rundir, "meta.json")):
        meta = json.load(open(os.path.join(rundir, "meta.json"), encoding="utf-8"))
    line = closing_line(meta.get("framepi")) or line
    items: Any = report.score_run(world, rundir)
    summ: Any = report.summarize(items)
    allcost: Any = report.costs(rundir) or {}
    cost: Any = allcost.get("question", {})
    turn: Any = allcost.get("ingest_turn", {})
    tok = lambda c, k: f"{float(c.get(k) or 0.0):.0f}"
    ok = {it["id"]: bool(it["ok"]) for it in items}
    closed = closed_in(rundir, line)
    answers = os.path.join(rundir, "answers.jsonl")
    st = ms_stats(answers) if os.path.exists(answers) else dict(median=0.0, mean=0.0, mx=0.0)
    fu = sum(1 for it in items if it["cls"] == "FALSE_UNKNOWN" and not it.get("secondary"))
    i1 = collections.Counter(it["cls"] for it in items if it["dim"].startswith("I1") and not it.get("secondary"))
    return [wdir, name, str(int(summ.get("n_open") or 0) + int(summ.get("capped") or 0)),
            f"{100 * float(summ['overall']):.1f}", f"{100 * float(summ['overall_open']):.1f}", str(int(summ["capped"])),
            str(len(closed)), str(sum(1 for c in closed if ok.get(c))),
            f"{float(cost.get('tools') or 0.0):.2f}", str(st["median"]), str(st["mean"]), str(st["mx"]),
            str(meta.get("paused_s", 0)), hours(meta), str(fu),
            ",".join(f"{k}:{v}" for k, v in sorted(i1.items(), key=lambda x: -x[1])),
            tok(cost, "input"), tok(cost, "output"), tok(cost, "cacheRead"),
            tok(turn, "input"), tok(turn, "output"), tok(turn, "cacheRead")]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("--rounds", default=",".join(ROUNDS), help="rondas a ler, separadas por vírgula")
    ap.add_argument("--closed", default="", help="TSV com as perguntas em que o fechamento disparou (world, round, probe, dim, ok, session)")
    ap.add_argument("--runs", default=os.path.join(ROOT, "runs"),
                    help="onde estão os mundos (o G3 usa runs/fb2, com o framebench-2)")
    ap.add_argument("worlds", nargs="+", help="C-ar, ou C-ar/framepi-r111a para uma só ronda")
    a = ap.parse_args()
    line = closing_line()
    closed_list: list = []
    rows = []
    for w in a.worlds:
        wdir, _, want = w.partition("/")
        rundir_names = [want] if want else a.rounds.split(",")
        world = json.load(open(os.path.join(a.runs, wdir, "world.json"), encoding="utf-8"))
        for name in rundir_names:
            rd = os.path.join(a.runs, wdir, name)
            if not os.path.exists(os.path.join(rd, "answers.jsonl")):
                continue
            # a linha do fechamento é a do TS que ESTA ronda usou (meta.json diz qual foi)
            rl = line
            if os.path.exists(os.path.join(rd, "meta.json")):
                rl = closing_line(json.load(open(os.path.join(rd, "meta.json"), encoding="utf-8")).get("framepi")) or line
            items = report.score_run(world, rd)
            closed_list += closed_rows(world, wdir, rd, name, rl, items)
            rows.append(row(world, wdir, rd, name, rl))
    if a.closed:
        open(a.closed, "w", encoding="utf-8").write(
            "world\tround\tprobe\tdim\tok\tsession\n" + "".join("\t".join(r) + "\n" for r in closed_list))
        print(f"{a.closed}: {len(closed_list)} perguntas com fechamento")
    out = "\t".join(HEAD) + "\n" + "".join("\t".join(r) + "\n" for r in rows)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(out)
        print(f"{a.out}: {len(rows)} rondas · fechamento: {line or 'o TS não exporta NO_MORE'}")
    else:
        print(out, end="")


if __name__ == "__main__":
    main()
