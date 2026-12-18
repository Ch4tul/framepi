#!/usr/bin/env python3
"""C4: the search counter, old and new, over the recorded tool sequences.

The A18 budget used to be one request wide: `framepi_recall` searched `C.recallBudget` times in a
request and every call after that closed. In 1.1.1 it is one act of work wide: the count starts
again at a user message and at a call to a tool that changes the workspace (`edit`, `write`);
`read`, `bash` and `framepi_remember` do not start it.

This does not run a model. It takes the tool calls that were really recorded — `tools` in
answers.jsonl, in the order the model asked for them — and replays them under both rules, one
question per request. A call is `search`, `closing` (the first one that does not search) or
`after` (the lines after the closing). The output is every recall call whose kind changes.

A recorded sequence with no `edit` and no `write` cannot change: the two rules differ only where a
call that changes the workspace sits between two searches. That is said per round, not assumed.

    python3 -I bench/runner/a18-count.py runs/C-ar/framepi-r111b ...
"""

import argparse
import json
import os
import sys

BUDGET = 10          # C.recallBudget, read from src/core/config.ts
WORK = {"edit", "write"}
RECALL = "framepi_recall"


def kinds(tools, new_rule):
    """what each `framepi_recall` call in this sequence was: search, closing, or after a closing."""
    out = []
    since = 0        # searches since the last act of work (new rule) or since the request (old)
    closed = False
    for name in tools:
        if name in WORK and new_rule:
            since = 0
            closed = False
            out.append(("work", name))
            continue
        if name != RECALL:
            out.append(("other", name))
            continue
        if closed:
            out.append(("after", RECALL))
        elif since >= BUDGET:
            closed = True
            out.append(("closing", RECALL))
        else:
            since += 1
            out.append(("search", RECALL))
    return out


def replay(path):
    """one answers.jsonl: the two rules side by side."""
    rows = []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    seen = {}
    answers = []
    for d in rows:
        seen[d.get("probe")] = d          # a resume writes a question twice: the last is the one kept
    for probe, d in seen.items():
        tools = [str(t) for t in (d.get("tools") or [])]
        old = kinds(tools, False)
        new = kinds(tools, True)
        # the entry is (kind, tool): the ones that matter are the calls of `framepi_recall`
        calls = [(probe, i, o[0], n[0]) for i, (o, n) in enumerate(zip(old, new))
                 if o[1] == RECALL or n[1] == RECALL]
        changed = [(probe, i, o, n) for (probe, i, o, n) in calls if o != n]
        answers.append({
            "probe": probe,
            "tools": tools,
            "recall": sum(1 for t in tools if t == RECALL),
            "work": sum(1 for t in tools if t in WORK),
            "close_old": sum(1 for _, _, o, _ in calls if o == "closing"),
            "close_new": sum(1 for _, _, _, n in calls if n == "closing"),
            "changed": changed,
            # the pattern the budget exists for: a search that follows a `bash` after a closing
            "bash_after_close": sum(1 for i, t in enumerate(tools)
                                    if t == "bash" and any(x == "closing" for x in
                                                           [k[0] for k in kinds(tools, False)[:i]])),
        })
    return answers


def alternating(a):
    """does this sequence alternate a command and a search? (the loop the closing did not stop)"""
    tools = a["tools"]
    runs = 0
    for i in range(1, len(tools)):
        if tools[i] == RECALL and tools[i - 1] == "bash":
            runs += 1
    return runs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("rounds", nargs="+", help="round directories, each with an answers.jsonl")
    ap.add_argument("--show", type=int, default=10, help="how many changed calls to print per round")
    args = ap.parse_args()

    total = {"answers": 0, "recall": 0, "work": 0, "changed": 0, "close_old": 0, "close_new": 0}
    print(f"{'round':<34} {'answers':>7} {'recalls':>8} {'edit/write':>10} {'closings':>14} {'mudam':>6}")
    for d in args.rounds:
        path = os.path.join(d, "answers.jsonl")
        if not os.path.exists(path):
            print(f"{d:<34} sem answers.jsonl", file=sys.stderr)
            continue
        rows = replay(path)
        answers = len(rows)
        recall = sum(a["recall"] for a in rows)
        work = sum(a["work"] for a in rows)
        old = sum(a["close_old"] for a in rows)
        new = sum(a["close_new"] for a in rows)
        changed = [c for a in rows for c in a["changed"]]
        print(f"{d:<34} {answers:>7} {recall:>8} {work:>10} {f'{old} -> {new}':>14} {len(changed):>6}")
        for c in changed[:args.show]:
            print(f"    {c[0]}: chamada {c[1]} da sessão — antes {c[2]}, depois {c[3]}")
        if len(changed) > args.show:
            print(f"    … e mais {len(changed) - args.show}")
        for k, v in (("answers", answers), ("recall", recall), ("work", work),
                     ("changed", len(changed)), ("close_old", old), ("close_new", new)):
            total[k] += v

    print(f"\ntotal: {total['answers']} respostas, {total['recall']} buscas, "
          f"{total['work']} chamadas de edição, closings {total['close_old']} -> {total['close_new']}, "
          f"{total['changed']} chamadas mudam")
    if total["work"] == 0:
        print("nenhuma chamada de edição ou escrita gravada: as duas regras coincidem por construção.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
