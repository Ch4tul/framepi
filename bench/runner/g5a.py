#!/usr/bin/env python3
"""G5a — quanto o B21 pode render, sem modelo (docs/GOAL-1.1.1.md, G5a; prompt-proximo.md §4).

O B21 mostra, no fim de um pedido, os identificadores (versão, caminho, URL, endereço, hash com
separador) que o usuário e o modelo disseram e que nenhuma nota tem. Antes de construir isso: nos
mundos da calibração, quantos identificadores ficaram fora da memória, e quantos deles alguma
pergunta cobra?

    python3 -I bench/runner/g5a.py            # escreve g5a.md e g5a.tsv

Por mundo:
 1. **ditos** — os átomos de todo o texto de usuário e de assistente nas sessões dos dias
    (`runs/<W>/framepi/sessions`). Resultado de ferramenta fica de fora, pela regra do B21. Guarda-se
    o dia de cada átomo.
 2. **na memória** — um átomo está na memória se aparece, ignorando maiúsculas, no texto de alguma
    nota ativa da memória final (o sqlite de `runs/<W>/framepi/memory-end`).
 3. **fora** — os ditos que não estão na memória.
 4. **cobrados** — as perguntas cujo texto ou resposta esperada contém um átomo dito. Para cada uma,
    se o átomo está fora e como o framepi foi nela (`scores.jsonl`: OK ou a classe do erro).

A regra de identificador é a do B22, no `atoms.py` do fim do prompt; não reinventada aqui.
"""
import json
import os
import shutil
import re
import sqlite3
import sys
import tempfile
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from atoms import atoms  # type: ignore[import-not-found]  # noqa: E402 — a regra do B22, tal como o revisor a escreveu

WORLDS = ["A-en", "B-pt", "C-ar", "D-ja"]
import unicodedata  # noqa: E402


def norm(s: str) -> str:
    return unicodedata.normalize("NFKC", s).casefold()


def said_atoms(world_dir):
    """átomos ditos nos dias: {átomo: (dia, papel, frase)} — fica a primeira vez que aparece."""
    out = {}
    sdir = os.path.join(world_dir, "framepi", "sessions")
    for name in sorted(os.listdir(sdir)) if os.path.isdir(sdir) else []:
        if not name.endswith(".jsonl"):
            continue
        day_of_file = name[:10]
        for line in open(os.path.join(sdir, name), encoding="utf-8", errors="replace"):
            try:
                rec = json.loads(line)
            except ValueError:
                continue
            if rec.get("type") != "message":
                continue
            msg = rec.get("message") or {}
            role = msg.get("role")
            if role not in ("user", "assistant"):
                continue  # resultado de ferramenta fica de fora, pela regra do B21
            content = msg.get("content")
            blocks = content if isinstance(content, list) else [{"type": "text", "text": str(content)}]
            day = (str(rec.get("timestamp") or "")[:10]) or day_of_file
            for b in blocks:
                if not isinstance(b, dict) or b.get("type") != "text":
                    continue
                text = b.get("text") or ""
                for a in atoms(text):
                    if a not in out:
                        out[a] = (day, role, " ".join(text.split())[:200])
    return out


def memory_atoms(world_dir):
    """o texto das notas ativas da memória final, normalizado, e quantas notas há."""
    src = os.path.join(world_dir, "framepi", "memory-end", "framepi", "framepi.sqlite")
    if not os.path.exists(src):
        return "", 0
    tmp = tempfile.mkdtemp()
    for ext in ("", "-wal", "-shm"):
        if os.path.exists(src + ext):
            shutil.copy(src + ext, os.path.join(tmp, "framepi.sqlite" + ext))
    con = sqlite3.connect(os.path.join(tmp, "framepi.sqlite"))
    try:
        rows = con.execute(
            "select l.text, c.rel, c.trigger from current c "
            "join log l on l.pos = (select max(pos) from log where log.id = c.id)"
        ).fetchall()
    except sqlite3.Error:
        rows = []
    finally:
        con.close()
    text = "\n".join(norm(" ".join(str(x or "") for x in r)) for r in rows)
    return text, len(rows)


def probes(world_dir):
    w = json.load(open(os.path.join(world_dir, "world.json"), encoding="utf-8"))
    return w.get("probes") or []


def scored(world_dir):
    out = {}
    p = os.path.join(world_dir, "framepi", "scores.jsonl")
    if not os.path.exists(p):
        return out
    for line in open(p, encoding="utf-8"):
        try:
            s = json.loads(line)
        except ValueError:
            continue
        out[s.get("id")] = "OK" if s.get("ok") else (s.get("cls") or "?")
    return out


def main():
    lines = ["# G5a — quantos identificadores ditos ficaram fora da memória", "",
             "A regra é a do B22 (`atoms.py`, tal como veio no prompt; `python3 -I atoms.py` confere "
             "nos exemplos do backlog). Só texto de usuário e de assistente nas sessões dos dias; "
             "resultado de ferramenta fica de fora. A memória é a do fim da rodada.", ""]
    tsv = ["world\tsaid\tin_memory\toutside\tprobes\task_atoms\task_outside\tok\twrong"]
    summary = []
    for w in WORLDS:
        d = os.path.join(ROOT, "runs", w)
        said = said_atoms(d)
        mem_text, notes = memory_atoms(d)
        in_mem = {a for a in said if norm(a) in mem_text}
        outside = set(said) - in_mem
        dates = {a for a in outside if re.match(r"^\d{1,2}[/.\-]\d{1,2}([/.\-]\d{2,4})?$", a)
                 or re.match(r"^\d{4}\-\d{2}(\-\d{2})?$", a)}
        sc = scored(d)
        asked = []           # perguntas que cobram um átomo dito
        asked_outside = []   # …e o átomo cobrado está fora
        verdict = Counter()
        for p in probes(d):
            pat = set(atoms(str(p.get("q") or ""))) | set(atoms(str(p.get("ans") or "")))
            hit = pat & set(said)
            if not hit:
                continue
            asked.append(p["id"])
            out_hit = hit & outside
            cls = sc.get(p["id"], "sem score")
            verdict[cls] += 1
            if out_hit:
                asked_outside.append((p["id"], sorted(out_hit), cls))
        ok = sum(v for k, v in verdict.items() if k == "OK")
        wrong = len(asked) - ok
        lines.append(f"## {w}")
        lines.append("")
        lines.append(f"- átomos ditos nos dias: **{len(said)}** · na memória final: **{len(in_mem)}** · "
                     f"fora: **{len(outside)}**  ({notes} notas ativas)")
        lines.append(f"- perguntas que cobram um átomo dito: **{len(asked)}** de 235 · dessas, com o átomo "
                     f"**fora** da memória: **{len(asked_outside)}**")
        lines.append(f"- dos que estão fora, **{len(dates)}** são só datas (`{sorted(dates)[:3]}`): a nota guarda "
                     f"a data em ISO (`when 2026-03-12`) e a conversa escreve-a como foi pedido "
                     f"(`12/03/2026`) — a string não bate, o facto está na memória.")
        lines.append(f"- como o framepi foi nas que cobram átomo: {', '.join(f'{k} {v}' for k, v in verdict.most_common()) or '—'}")
        dates = {a for a in outside if re.match(r"^\\d{1,2}[/.\\-]\\d{1,2}([/.\\-]\\d{2,4})?$", a)
                 or re.match(r"^\\d{4}\\-\\d{2}(\\-\\d{2})?$", a)}
        ex = sorted((a for a in outside), key=lambda a: said[a][0])[:10]
        if ex:
            lines.append("")
            lines.append("Exemplos de átomo fora (até 10, com a frase e o dia):")
            lines.append("")
            for a in ex:
                day, role, frase = said[a]
                lines.append(f"- `{a}` ({day}, {role}) — {frase}")
        lines.append("")
        tsv.append(f"{w}\t{len(said)}\t{len(in_mem)}\t{len(outside)}\t235\t{len(asked)}\t{len(asked_outside)}\t{ok}\t{wrong}")
        summary.append((w, len(said), len(outside), len(asked), len(asked_outside), ok, wrong))

    lines.insert(2, "")
    lines.insert(3, "| mundo | átomos ditos | fora | perguntas com átomo | com átomo fora | OK | erro |")
    lines.insert(4, "|---|--:|--:|--:|--:|--:|--:|")
    for w, s, o, a, ao, ok, wrong in summary:
        lines.insert(5 + summary.index((w, s, o, a, ao, ok, wrong)),
                     f"| {w} | {s} | {o} | {a} | {ao} | {ok} | {wrong} |")
    total_ao = sum(s[4] for s in summary)
    lines.append("")
    lines.append(f"**Total de perguntas cobrando um átomo fora dos 4 mundos: {total_ao} de 940 "
                 f"({100 * total_ao / 940:.1f}%).** O critério do revisor: até ~5 por mundo "
                 f"(~1% das perguntas) é o bench não medir o B21; bem mais que isso, a medida entra "
                 f"no framebench-2 antes do congelamento e o G5b roda.")
    with open(os.path.join(ROOT, "g5a.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    with open(os.path.join(ROOT, "g5a.tsv"), "w", encoding="utf-8") as f:
        f.write("\n".join(tsv) + "\n")
    print("\n".join(l for l in lines[:12]))
    print("...")
    print(f"escrito: g5a.md, g5a.tsv")


if __name__ == "__main__":
    main()
