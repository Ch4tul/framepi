# Where the reference and the spec differ

The rule of this port is that **ref104 wins**: where `reference/ref104.py` and `docs/spec-1.04.md`
disagree, the code follows the code, and the disagreement is written down here instead of being
quietly "fixed". This file is that list. Each entry is measured, not reasoned: the strings quoted
come from `tools/oracle.py`, and `test/*.test.ts` compares the port against them byte for byte.

---

## F1 — a tree can live in two contexts (§3.6 vs `move`)

**§3.6** says a tree lives in one context. The reference does not enforce that, and there are two
separate ways it comes apart. Both are reproduced in `tools/oracle.py` → `split_fixture()`, and the
port matches the reference on every string there.

The setup is two contexts that see each other and each write only themselves (`p:alice`, `p:bob`),
plus a rule and a branch under it, both born in alice:

| step | the reference says | where the frames end up |
| --- | --- | --- |
| `move(#root, "p:bob")` | `#75 moved to bob (+0 in the branch)` | the rule in `p:bob`; the branch is **not** carried |
| bring the branch back, running as alice | `#76 back` | branch in `p:alice`, its parent in `p:bob` |

1. **A move takes the active branch and skips a retired descendant.** `move` walks `subtree(i)`,
   which is the live tree; a descendant retired earlier is not in it, so it stays behind. That is
   the `+0 in the branch` in the reply: the reply even says so, in a number.
2. **A bring-back returns to the frame's scope of birth.** For `#n: frame`, the reference resolves
   the scope with `scope_of(id)`, which reads the log row **at position `id`** — the row that
   created the frame. So it lands where the frame was born: not in the parent's new context, and
   not in the running context either. If the running context cannot write that scope, the write is
   refused outright (`alice is a context this one does not write`), which is why the split only
   forms between contexts that can see each other.

So the tree in the table above has a root in bob and a branch in alice, still hanging off that root
(`path(76) = [76, 75]`), and `check()` is clean: the log and the derived tables agree, so nothing
looks broken from the inside.

### What it costs the learning loop

This is not cosmetic. A rule's score is the thing the model reads to decide whether to follow it,
and a split tree moves the pen to the wrong hand:

| what you try | the reference's answer | reading |
| --- | --- | --- |
| bob (who now owns the rule) records a result **on the rule's own branch** | `frame 1 not saved: alice is a context this one does not write` | the branch cannot be scored from the context that holds the rule |
| alice (who lost the rule) records a result **on the rule** | `#80 new · scores #75: ok 1 · fail 0` | evidence enters from the side that no longer holds it |
| bob recalls the rule afterwards | `#75 rule(trigger=[deploy, staging], …) ×2 [ok 1 · fail 0] (+1 below)` | bob reads a score alice wrote, and `(+1 below)` counts frames he cannot write |
| bob asks whether the branch is trustworthy | `trusted_path(76) = true` | trust crosses the context boundary along the path |
| bob walks the tree | `subtree(75) = [75, 76, 80]` | his own tree contains two frames from another context |

The sharpest consequence is the second one, because the protocol *asks* for it: §7.6 answers a rule
that did not come back with `check: … record result(parent=#ID of the branch followed, …)`. When
that branch is the split one, the model is told to write something its own context is refused. The
check then produces no learning at all, and the refusal is the only clue.

Frequency, from the fuzz (`node --test test/fuzz.test.ts`, which prints it per seed): 2 split trees
in seed 1, 1 in seed 99, 3 in seed 2024 — this is not an exotic corner, it shows up in ordinary
random traffic once a move is involved.

### What we do NOT do

- **We do not change the behaviour.** `move` keeps skipping retired descendants; a bring-back keeps
  returning to the scope of birth. Silently "repairing" this would make the port disagree with the
  reference on strings the reference itself produces, and every golden fixture downstream.
- **We do not assert the spec.** The fuzz does not check "a tree lives in one scope", because that
  is false of the reference. It checks what does hold:
  - a frame written with a parent takes the **parent's scope of birth** at that moment
    (`test/fuzz.test.ts`, and it fails the moment the port is mutated to follow the parent's
    *current* scope — seed 1 step 20);
  - a frame is never in a scope that no creation row of its own ever carried;
  - a split tree implies that some frame on its path was actually moved.
  Split trees and frames shown across a boundary are **counted and printed per seed**, not
  discarded, so a change in the reference is noticed rather than absorbed.
- **We do keep it pinned.** `split_fixture()` in `tools/oracle.py` generates the reference's own
  answers on a fresh memory (so its ids do not lean on any other fixture), and
  `test/move.test.ts` — *"a moved rule can keep a branch in the context it left, and that
  misplaces the score"* — compares the port to them, including the refusal text and the score line.

If upstream ever closes the gap, `split_fixture` changes, this test goes red, and this entry gets
updated. Until then the port is faithful and the gap is named.

---

## F2 — §7.8 said "no other configuration"; the port has a file for three switches

**§7.8** names `localTools`, `checks`, `errorMemory` and ends "no arguments, no confirmations";
**§8** ends "There is no other configuration." In the port the three were fixed at their defaults —
`readConfig(undefined)` — so the screen printed options nobody could set, and the sentence in §8
described the code rather than the rule.

Amended here, in the spec first (§7.8, §8): the settings live in `<agentDir>/framepi/config.json`,
read once when the extension opens, through the same `readConfig` that checks each key. No file is
the defaults and nothing is said; a file that cannot be read or parsed is the defaults and one line
on `/framepi` naming the file and the reason. The constants of §8 stay out of it: three switches,
no numbers.

`reference/ref104.py` is untouched and no fixture changes: the reference has no harness layer, and
its table is `C`/`CPI`. `test/extension.test.ts` writes the file, reads the screen, then breaks the
JSON on purpose and reads the line.

---

## F3 — `set_context` had no door: `/framepi context` is the user's side of §3.6

**§3.6** is explicit: "The harness and the user set contexts (`set_context`, `move`); no tool of the
AI changes them." The core implemented `set_context` and the reference documents it as
"harness/user only (no tool of the AI)" — and neither the port nor the reference has a harness-side
command that calls it. So on a memory with no rows in `contexts`, the features that read that table
are unreachable: `in=` cannot name a second context, `as=` cannot look through another's eyes,
"known to" never fires, and the protocol's `Contexts here:` line never appears. The fuzz could not
split a tree either, because there was nothing to split it between.

Amended here (§3.6, §7.8): `/framepi context <label> [sees=a,b] [writes=a,b] [reads=a,b]` and
`/framepi contexts`. It stays the user's door — registered as a command, not a tool, so the model
cannot call it. A label becomes `p:` + 16 hex of its sha256 (the name shape §3.6 gives a context);
`sees=`/`writes=`/`reads=` are read as labels or names of contexts that already exist, and `sees=`
with nothing after it seals the context, as the reference's docstring says.

`reference/ref104.py` is untouched: `set_context` is already right, and it has no command layer to
add this to. No fixture changes — the fixtures build their worlds by calling `set_context` directly,
which is what the harness now does. `test/extension.test.ts` names a context, points this session's
context at it, writes with `in=`, reads with `as=`, and checks the frame landed in the name given.

**Open with this:** `/framepi move #n <context>` (F1) is the other half of the same door, and it is
only safe once a tree cannot be split — see F1.
