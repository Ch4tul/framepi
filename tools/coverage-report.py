#!/usr/bin/env python3
"""
tools/coverage-report.py — quantos linhas de `src/` o ouro executa.

O ouro corre a partir de uma compilação (`tsc --sourceMap` para `.build-cov/`, com
NODE_V8_COVERAGE). A cobertura do V8 aponta para os `.js` compilados; este script
devolve cada linha ao `.ts` de origem pelo source map e conta por ficheiro.

  python3 tools/coverage-report.py .coverage --built .build-cov --src src [--list 20]
"""
import argparse
import glob
import json
import os
import re
import sys
from bisect import bisect_right
from collections import defaultdict

B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
VLQ = {c: i for i, c in enumerate(B64)}


def decode_vlq(segment):
    """Segmento de source map -> (genCol, sourceIdx, sourceLine, sourceCol, ...)"""
    out, shift, value, num = [], 0, 0, 0
    fields = []
    for ch in segment:
        d = VLQ.get(ch)
        if d is None:
            break
        cont = d & 32
        d &= 31
        if cont:
            value += d << shift
            shift += 5
        else:
            value += d << shift
            # o bit mais baixo é o sinal
            neg = value & 1
            value >>= 1
            fields.append(-value if neg else value)
            value, shift = 0, 0
    return fields


def map_lines(map_path):
    """genLine (0-based) -> sourceLine (0-based) para um source map v3."""
    with open(map_path, encoding="utf-8") as f:
        m = json.load(f)
    if m.get("version") != 3:
        return None
    base = os.path.dirname(map_path)
    sources = [s if os.path.isabs(s) else os.path.normpath(os.path.join(base, s))
               for s in m.get("sources", [])]
    out = {}
    src_i = line = 0
    for gen_line, segment_list in enumerate(m.get("mappings", "").split(";")):
        col = 0
        for segment in segment_list.split(","):
            if not segment:
                continue
            f = decode_vlq(segment)
            if len(f) >= 4:
                col += f[0]
                src_i += f[1]
                line += f[2]
                if gen_line not in out and 0 <= src_i < len(sources):
                    out[gen_line] = (sources[src_i], line)
            elif len(f) == 1:
                col += f[0]
    return out


def line_starts(text):
    starts, pos = [0], 0
    while True:
        i = text.find("\n", pos)
        if i < 0:
            break
        starts.append(i + 1)
        pos = i + 1
    return starts


def file_coverage(entry, text):
    """V8 -> por linha do .js: coberta (True) / não coberta (False) / desconhecida (None).

    Um bloco é o intervalo mais pequeno que contém o começo da linha; `count > 0`
    quer dizer que passou por ali.
    """
    starts = line_starts(text)
    ranges = []
    for fn in entry.get("functions", []):
        for r in fn.get("ranges", []):
            if r.get("count", 0) >= 0:
                ranges.append((r["startOffset"], r["endOffset"], r["count"]))
    covered = {}
    for ln in range(len(starts)):
        # o primeiro carácter que não é espaço, senão o começo da linha
        off = starts[ln]
        body = text[off:starts[ln + 1] if ln + 1 < len(starts) else len(text)]
        stripped = body.lstrip()
        if not stripped or stripped.startswith(("//", "/*", "*")):
            continue
        off = off + (len(body) - len(stripped))
        best = None
        for (a, b, c) in ranges:
            if a <= off < b:
                if best is None or (b - a) < (best[1] - best[0]):
                    best = (a, b, c)
        if best is not None:
            covered[ln] = best[2] > 0
    return covered


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("covdirs", nargs="+", help="um ou mais directórios de cobertura V8 (a união conta)")
    ap.add_argument("--built", default=".build-cov")
    ap.add_argument("--src", default="src")
    ap.add_argument("--list", type=int, default=15, help="mostra os N piores ficheiros")
    ap.add_argument("--spans", action="store_true", help="lista os troços não cobertos")
    args = ap.parse_args()

    exe = defaultdict(set)      # .ts -> linhas com código
    hit = defaultdict(set)      # .ts -> linhas executadas
    miss = defaultdict(set)
    scripts = 0
    paths = [p for d in args.covdirs for p in glob.glob(os.path.join(d, "*.json"))]
    for path in paths:
        try:
            with open(path, encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, ValueError):
            continue
        for entry in data.get("result", []):
            url = entry.get("url", "")
            if not url.startswith("file://"):
                continue
            js = url[len("file://"):]
            if args.built not in js or os.sep + "src" + os.sep not in js:
                continue
            if not os.path.exists(js):
                continue
            map_path = js + ".map"
            if not os.path.exists(map_path):
                continue
            lines = map_lines(map_path)
            if not lines:
                continue
            try:
                with open(js, encoding="utf-8") as f:
                    text = f.read()
            except OSError:
                continue
            cov = file_coverage(entry, text)
            scripts += 1
            for ln, (ts, tline) in lines.items():  # uma linha conta se passou em qualquer corrida
                if os.sep + "src" + os.sep not in ts:
                    continue
                exe[ts].add(tline)
                state = cov.get(ln)
                if state is True:
                    hit[ts].add(tline)
                elif state is False:
                    miss[ts].add(tline)

    rows = []
    for ts in sorted(exe):
        n = len(exe[ts])
        h = len(hit[ts] & exe[ts])
        rows.append((h / n if n else 0.0, ts, n, h))
    total_n = sum(r[2] for r in rows)
    total_h = sum(r[3] for r in rows)

    print(f"# scripts compilados lidos: {scripts}")
    print(f"# src/: {total_h}/{total_n} linhas com código executadas "
          f"= {100.0 * total_h / total_n:.1f}%")
    print()
    print(f"{'%':>6}  {'cobertas':>10}  ficheiro")
    for pct, ts, n, h in sorted(rows, key=lambda r: r[0]):
        rel = ts.split(os.sep + "src" + os.sep, 1)[-1]
        print(f"{100 * pct:>6.1f}  {h:>4}/{n:<5}  {rel}")

    if args.spans:
        print("\n# troços sem execução (linhas do .ts)")
        for pct, ts, n, h in sorted(rows, key=lambda r: r[0])[:args.list]:
            bad = sorted(miss[ts] - hit[ts])
            if not bad:
                continue
            spans, a, b = [], bad[0], bad[0]
            for x in bad[1:]:
                if x == b + 1:
                    b = x
                else:
                    spans.append((a, b))
                    a = b = x
            spans.append((a, b))
            rel = ts.split(os.sep + "src" + os.sep, 1)[-1]
            txt = ", ".join(f"{x + 1}" if x == y else f"{x + 1}-{y + 1}" for x, y in spans[:12])
            print(f"  {rel}: {txt}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
