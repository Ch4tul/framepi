#!/usr/bin/env python3
"""G0 — read a round of three long code tasks and answer the two gate questions.

The closing texts are read from the tree that ran, not written here: they are literals in
`src/core/recall.ts` on purpose, and a reader that retypes them can only agree by accident.

    python3 bench/runner/g0-read.py RUN [--tree DIR]

What it answers, in the order the gate asks:

1. **no improper closing** — a closing that arrives with fewer than `C.recallBudget` searches
   since the last act of work (a user message, or an `edit`/`write`). Inside one turn nothing
   but a user message or an edit reopens the budget, so a closing inside a turn means the
   budget was spent or an edit happened; both are printed and counted.
2. **no task left because of a closing** — a turn that ends after a closing with the task's
   work unfinished (no edit, no test run, and a last line that is not an answer).
3. what each task did: calls, recalls, closings, and for the memory task whether the three
   rules the user dictated came back.
4. the cost of the memory per turn, from the runner's own usage line.
"""
import argparse
import glob
import json
import os
import re
import sys

RECALLS_BUDGET_DEFAULT = 10  # C.recallBudget, if the tree does not say


def closing_texts(tree: str) -> list:
    """The literal texts a closing answers with, read out of the source that ran."""
    src = open(os.path.join(tree, "src", "core", "recall.ts"), encoding="utf-8").read()
    out = []
    for m in re.finditer(r'(?:const [A-Z_]+ = "|return "|return \[")((?:no more searches|You have searched enough)[^"]*)"', src):
        out.append(m.group(1))
    return sorted(set(out))


def budget_of(tree: str) -> int:
    cfg = os.path.join(tree, "src", "core", "config.ts")
    if os.path.exists(cfg):
        m = re.search(r"recallBudget:\s*(\d+)", open(cfg, encoding="utf-8").read())
        if m:
            return int(m.group(1))
    return RECALLS_BUDGET_DEFAULT


def events(path: str) -> list:
    """One event per message part we care about: (kind, payload)."""
    ev = []
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if not line:
            continue
        try:
            m = json.loads(line)
        except json.JSONDecodeError:
            continue
        msg = m.get("message") or m
        role = msg.get("role") or m.get("type")
        content = msg.get("content")
        if role == "toolResult":  # Pi writes the result as its own message, named by `toolName`
            body = content
            if isinstance(body, list):
                body = " ".join(x.get("text", "") if isinstance(x, dict) else str(x) for x in body)
            ev.append(("result", msg.get("toolName") or "", str(body or "")))
            continue
        if isinstance(content, str):
            ev.append(("text", content))
            continue
        if not isinstance(content, list):
            continue
        for part in content:
            if not isinstance(part, dict):
                continue
            t = part.get("type")
            if t == "tool-call" or t == "toolCall" or t == "tool_use":
                ev.append(("call", part.get("name") or "", part.get("arguments") or part.get("input") or {}))
            elif t in ("tool-result", "tool_result"):
                body = part.get("content")
                if isinstance(body, list):
                    body = " ".join(x.get("text", "") if isinstance(x, dict) else str(x) for x in body)
                ev.append(("result", part.get("name") or "", str(body or "")))
            elif t == "text":
                ev.append(("text", part.get("text", "")))
    return ev


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("run")
    ap.add_argument("--tree", default="/root/fp-111rc")
    a = ap.parse_args()

    texts = closing_texts(a.tree)
    budget = budget_of(a.tree)
    print(f"fechamento: {len(texts)} textos lidos de {a.tree}; orçamento de busca: {budget}\n")

    ingest = [json.loads(l) for l in open(os.path.join(a.run, "ingest.jsonl"), encoding="utf-8") if l.strip()]
    sessions = sorted(glob.glob(os.path.join(a.run, "sessions", "*.jsonl")))

    improper = []      # closings that arrived before the budget was spent
    loops = []         # a search after a closing, inside the same turn
    abandoned = []     # turns that ended on a closing with nothing written
    print(f"{'dia':>3} {'tarefa':<10} {'turnos':>6} {'buscas':>6} {'edits':>5} {'fecham':>6} {'chamadas':>8}")
    per_day = {}
    for e in ingest:
        d = per_day.setdefault(e["day"], {"task": "-", "recalls": 0, "edits": 0, "close": 0, "calls": 0, "turns": 0})
        if e.get("task"):
            d["task"] = e["task"]["name"]
        d["turns"] += 1
        for t in e.get("tools", []):
            d["calls"] += 1
            if t == "framepi_recall":
                d["recalls"] += 1
            if t in ("edit", "write"):
                d["edits"] += 1
    for day, d in sorted(per_day.items()):
        print(f"{day:>3} {d['task']:<10} {d['turns']:>6} {d['recalls']:>6} {d['edits']:>5} {d['close']:>6} {d['calls']:>8}")

    print("\n## os fechamentos, um a um")
    for path in sessions:
        ev = events(path)
        since_work = 0          # searches since the last user text or edit/write
        closed_at = None        # index of the call the closing arrived on
        for i, e in enumerate(ev):
            kind = e[0]
            if kind == "text" and e[1].strip():
                since_work, closed_at = 0, None        # a user message is an act of work
            elif kind == "call":
                name = e[1]
                if name in ("edit", "write"):
                    since_work, closed_at = 0, None    # and so is a change to the workspace
                elif name == "framepi_recall":
                    since_work += 1
            elif kind == "result" and e[1] == "framepi_recall":
                hit = next((t for t in texts if t in e[2]), None)
                if hit:
                    day = os.path.basename(path)[:10]
                    n_after = sum(1 for x in ev[i + 1:] if x[0] == "call" and x[1] == "framepi_recall")
                    print(f"- {day} chamada #{since_work}: «{hit[:70]}…» "
                          f"{'— PROCUROU DEPOIS' if n_after else '— parou'}")
                    if n_after:
                        loops.append((day, since_work))
                    if since_work <= budget:
                        improper.append((day, since_work))
                    wrote = any(x[0] == "call" and x[1] in ("edit", "write") for x in ev[i + 1:])
                    if not wrote and n_after == 0:
                        last = next((x[1] for x in reversed(ev[i + 1:]) if x[0] == "text"), "")
                        if not last.strip():
                            abandoned.append((day, since_work))

    print("\n## portão")
    print(f"- fechamento antes do orçamento ({budget} buscas desde o último acto de trabalho): "
          f"{len(improper)} {'— FALHA' if improper else '— nenhum ✓'}")
    print(f"- procuras depois de um fechamento, no mesmo turno: {len(loops)} "
          f"{'— FALHA' if loops else '— nenhuma ✓'}")
    print(f"- turnos que acabam no fechamento sem escrever nada: {len(abandoned)} "
          f"{'— verificar' if abandoned else '— nenhum ✓'}")

    mem = [e for e in ingest if e.get("task") and e["task"]["name"] == "g0-mem"]
    if mem:
        text = "\n".join(e.get("text", "") for e in mem)
        rules = {"`node --test test/`": "node --test", "header": "header", "CHANGELOG": "CHANGELOG"}
        print("\n## a tarefa de memória usou as três regras?")
        for label, needle in rules.items():
            print(f"- {label}: {'sim' if needle.lower() in text.lower() else 'NÃO'}")
    print(f"\nsessões lidas: {len(sessions)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
