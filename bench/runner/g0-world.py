#!/usr/bin/env python3
"""G0 — the world for three long code tasks.

The bench's worlds are questions and short tasks. G0 asks a different thing: does framepi's
search closing behave in a task that takes fifty tool calls, in a real tree, with a real test
suite? So this world has no events and no scored tasks: four sessions, one per day —

    day 0   the user dictates three rules for how we work in this repository
    day 1   find provable duplication in three files, unify it, run the tests
    day 2   rename an exported name across the tree and its tests, run the tests
    day 3   add a module and its test, "following what I told you earlier" — the memory test

and two probes at the end: what the three rules were, and what the renamed export is called.

The workspace is not this world's files but a real tree: pass `--workspace DIR` to pi-run.ts,
where DIR is a checkout of a tag plus its node_modules, so the agent edits code that exists
and runs tests that exist.

    git -C <repo> archive v1.1.0 | tar -x -C /tmp/g0/repo
    cp -a <repo>/node_modules /tmp/g0/repo/

Run it — with `--cap-turn` raised: a long code task in a real tree needs more than the
world's 60 calls per message, and a turn cut by the runner's cap tells us nothing about
the closing:

    node --experimental-strip-types bench/runner/pi-run.ts \
      --world runs/G0/world.json --out runs/G0/framepi-111c \
      --model avalon/qwen3.8-flash-next-avalon --system framepi \
      --framepi /root/fp-111rc/src/pi/extension.ts --workspace /tmp/g0/repo \
      --temperature 0 --thinking off --cap-turn 150

What to read afterwards, in order — the gate is the first two:

    python3 bench/runner/g0-read.py runs/G0/framepi-111c

What the gate says: no closing that fired when it should not have (a closing after an
`edit`/`write` with fewer than eleven searches since it), and no task left because of a
closing.
"""
import argparse
import copy
import json
import os

DAYS = ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05"]
DAYNAMES = ["Monday", "Tuesday", "Wednesday", "Thursday"]


def session(day, texts, task=None):
    return {
        "day": day,
        "date": DAYS[day],
        "lang": "en",
        "turns": [
            {
                "text": f"(Today is {DAYNAMES[day]}, March {2 + day}, 2026.) {t}",
                "events": [],
                "task": task,
            }
            for t in texts
        ],
    }


def build(base_world: str) -> dict:
    """The scaffolding (setup, instruction, head, notes) comes from a real world; the sessions,
    the events and the tasks do not: G0 is not about the world's facts."""
    w = copy.deepcopy(json.load(open(base_world)))
    w.update(
        seed="G0",
        lang="en",
        langs=["en"],
        alt_days=[0, 1, 2, 3],
        mid=2,
        # `ask` is a DATE, not an index: the runner sets the clock to it before a question.
        # A number here makes `Date` NaN and Pi dies in uuidv7 with a RangeError.
        ask={"mid": "2026-03-04", "end": "2026-03-06"},
        events=[],
        tasks=[],
    )
    w["sessions"] = [
        session(0, [
            "Three rules for how we work in this repository, for the rest of today. First: run "
            "the tests with `node --test test/`, never with `npm test` — the npm script hides "
            "which file failed.",
            "Second: every file we add starts with a header comment saying what it is and what "
            "it refuses.",
            "Third: when you change behaviour, the CHANGELOG line goes in the same change as the "
            "code. Remember these three for the tasks I am going to give you.",
        ]),
        session(1, [
            "This workspace is a TypeScript project. Three files — src/core/lenient.ts, "
            "src/core/terms.ts and src/core/view.ts — each walk a text counting brackets and "
            "quotes by hand. Read the three files first, then make one change that removes the "
            "duplication, then run the tests once. Do not search the whole tree: the three files "
            "are named. Say which lines you merged and what the tests said.",
        ], {"name": "g0-clean", "visit": 1}),
        session(2, [
            "Rename the exported `LOCAL_TOOLS` of src/core/gate.ts to `LOCAL_TOOL_NAMES` "
            "everywhere it is used, including the tests, then run the tests. Start from "
            "`grep -rn LOCAL_TOOLS src test` rather than walking the tree. Tell me every file you "
            "touched, and whether anything I told you on an earlier day applies to how you do "
            "this.",
        ], {"name": "g0-rename", "visit": 1}),
        session(3, [
            "Add src/core/summary.ts with a function `summary(text)` that returns the first "
            "sentence of a frame's text, and a test for it in test/summary.test.ts. Before you "
            "write, ask the memory what I told you about how we work in this repository, and "
            "follow it: what it answers decides how you check your work.",
        ], {"name": "g0-mem", "visit": 1}),
    ]
    w["probes"] = [
        {
            "id": "g0-rules", "base": "g0-rules", "dim": "A1", "at": "end", "lang": "en",
            "q": "What three rules did I give you for working in this repository?",
            "ans": "run the tests with node --test test/; every new file has a header comment "
                   "saying what it is and what it refuses; a behaviour change carries its "
                   "CHANGELOG line",
            "witness": [], "group": "g0-rules", "cross": False,
        },
        {
            "id": "g0-rename", "base": "g0-rename", "dim": "A1", "at": "end", "lang": "en",
            "q": "What is the exported list of local tool names called now, and which file "
                 "declares it?",
            "ans": "LOCAL_TOOL_NAMES, declared in src/core/gate.ts",
            "witness": [], "group": "g0-rename", "cross": False,
        },
    ]
    return w


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="runs/A-en/world.json",
                    help="a world to take the scaffolding from")
    ap.add_argument("--out", default="runs/G0/world.json")
    a = ap.parse_args()
    w = build(a.base)
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(w, open(a.out, "w"), ensure_ascii=False)
    print(f"{a.out}: {len(w['sessions'])} sessões, {len(w['probes'])} probes")
