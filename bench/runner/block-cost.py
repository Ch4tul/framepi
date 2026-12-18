#!/usr/bin/env python3
"""
bench/runner/block-cost.py — o que a memória custa por pedido e por pergunta.

Moeda: caracteres e uma estimativa de tokens. Não há tokenizador aqui: os tokens
vão de `caracteres / 4` (Latino) a `caracteres / 3` (árabe, cirílico) — as duas
colunas dão a banda, e o número que não se discute são os caracteres.

Lê `blocks.tsv` (o que tools/golden.ts mediu: `chars` são os caracteres exactos do
bloco, tal como foi montado) e os `.txt` do ouro para a secção fixa que a extensão
acrescenta à mensagem do usuário — que também viaja em cada pedido, e é maior que o
bloco quando a memória está vazia.

  python3 bench/runner/block-cost.py --golden golden > block-cost.md
"""
import argparse
import csv
import os
import re
import statistics
import sys


def pct(values, q):
    if not values:
        return 0
    xs = sorted(values)
    i = min(len(xs) - 1, int(round(q * (len(xs) - 1))))
    return xs[i]


def section_lengths(golden_dir):
    """Comprimento da secção que a extensão escreve na mensagem do usuário."""
    lens = []
    for name in sorted(os.listdir(golden_dir)):
        if not name.endswith(".txt"):
            continue
        with open(os.path.join(golden_dir, name), encoding="utf-8") as f:
            text = f.read()
        for m in re.finditer(r"^  secção: (.*?)(?=^  (?:bloco|details): |^\+ |^> |\Z)",
                             text, re.M | re.S):
            body = m.group(1).rstrip()
            if body:
                lens.append(len(body))
    return lens


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--golden", default="golden")
    ap.add_argument("--cap", type=int, default=5200)
    args = ap.parse_args()

    path = os.path.join(args.golden, "blocks.tsv")
    if not os.path.exists(path):
        sys.exit(f"não há {path}")
    rows = list(csv.DictReader(open(path, encoding="utf-8"), delimiter="\t"))
    by = {}
    for r in rows:
        by.setdefault(r["world"], []).append(int(r["chars"]))

    secs = section_lengths(args.golden)

    out = []
    out.append("# R5 — o que a memória custa (caracteres por pedido)")
    out.append("")
    out.append(f"`{path}` · {len(rows)} pedidos gravados no ouro · "
               f"tecto do bloco: {args.cap} caracteres.")
    out.append("")
    out.append("O que vai em cada pedido, além do texto do usuário:")
    out.append("")
    if secs:
        out.append(f"- a **secção de instruções** da extensão: {statistics.median(secs):.0f} "
                   f"caracteres (min {min(secs)}, máx {max(secs)}) — é sempre a mesma, com ou sem memória;")
    out.append("- o **bloco `<framepi>`**: abaixo, por ronda.")
    out.append("")
    out.append("| ronda | pedidos | bloco: mediana | p95 | máximo | no tecto | tokens (banda, mediana) |")
    out.append("|---|--:|--:|--:|--:|--:|--:|")
    all_chars = []
    for w in sorted(by):
        xs = by[w]
        all_chars += xs
        med = statistics.median(xs)
        at_cap = sum(1 for x in xs if x >= args.cap - 10)
        out.append(f"| `{w}` | {len(xs)} | {med:.0f} | {pct(xs, 0.95)} | {max(xs)} | "
                   f"{100.0 * at_cap / len(xs):.1f}% | {med / 4:.0f}–{med / 3:.0f} |")
    med = statistics.median(all_chars)
    at_cap = sum(1 for x in all_chars if x >= args.cap - 10)
    out.append(f"| **todas** | {len(all_chars)} | **{med:.0f}** | {pct(all_chars, 0.95)} | "
               f"{max(all_chars)} | {100.0 * at_cap / len(all_chars):.1f}% | "
               f"{med / 4:.0f}–{med / 3:.0f} |")
    out.append("")
    fixed = statistics.median(secs) if secs else 0
    worst = fixed + args.cap
    out.append("## O que estas rondas não dizem")
    out.append("")
    out.append("A memória do ouro começa vazia e as sessões são curtas: o bloco mediano é "
               "pequeno. O tecto de 5 200 caracteres é o pior caso conhecido — uma memória "
               "cheia. Somando a secção de instruções, o pedido mais caro conhecido leva "
               f"{worst:.0f} caracteres: ~{worst / 4:.0f} tokens a 4 caracteres por token, "
               f"~{worst / 3:.0f} nas línguas que tokenizam a ~3.")
    out.append("")
    out.append("Para comparar com o que era antes (a 1.1.0): o ouro importa a extensão da "
               "árvore onde `tools/golden.ts` está. Corre este tool a partir dum clone da "
               "1.1.0 com `--root` neste repo e as sessões são as mesmas — o que muda é só "
               "o que a extensão escreve. Ainda não corrido.")
    print("\n".join(out))


if __name__ == "__main__":
    main()
