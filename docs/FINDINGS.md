# Where the reference and the spec differ

The rule of this port was that **ref104 wins**: where the Python and `docs/spec-1.04.md` disagreed,
the code followed the code, and the disagreement was written down here instead of being quietly
"fixed". Since 1.1.1 the TypeScript is the reference for behaviour and the Python is in the
`reference-1.04` tag; this file stays as the list of places where they disagreed, and the fixtures
those disagreements were measured on are frozen data. Each entry is measured, not reasoned: the
strings quoted came out of the reference's own harness, and `test/*.test.ts` compares the port
against them byte for byte.

---

## F1 — a tree can live in two contexts (§3.6 vs `move`)

**§3.6** says a tree lives in one context. The reference does not enforce that, and there are two
separate ways it comes apart. Both are reproduced in the reference's harness (`split_fixture()`, in the tag), and the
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
- **We do keep it pinned.** `split_fixture()` in the reference's harness generates the reference's own
  answers on a fresh memory (so its ids do not lean on any other fixture), and
  `test/move.test.ts` — *"a moved rule can keep a branch in the context it left, and that
  misplaces the score"* — compares the port to them, including the refusal text and the score line.

If upstream ever closes the gap, `split_fixture` changes, this test goes red, and this entry gets
updated. Until then the port is faithful and the gap is named.

### Closed: the tree goes whole

The gap is closed here, **in the reference as well as the port** — which is the one time the rule
"ref104 wins" is set aside deliberately, because the reference contradicted §3.6 and the contradiction
was what made the learning loop lose evidence. Three rules, and each side of the pair carries them:

1. **Only the root moves.** `move(i, scope)` asks for the root of `i` and refuses a branch:
   `#76 hangs under #75: move #75, the tree goes whole`. A move that started in the middle is what
   left one parent holding half a tree.
2. **A frame lives where its latest version says.** `scope_of(i)` reads the last version row
   (`id=? AND op=0 ORDER BY pos DESC`) instead of the row at position `id`, and `exists(i)` reads
   `scope_of` rather than the birth row. A frame that moved is in the new context — to write it, to
   read it, and to score it.
3. **A branch lives where its parent lives now.** `_remember_one` takes the parent's scope before
   the target's, and `_validate` no longer calls a branch "parent in another scope" when the frame
   already hangs under that parent — that is a branch coming home, not a frame re-hung.

What that costs and what it buys, measured:

- The bring-back that used to land in the scope of birth is now **refused**: `frame 1 not saved: bob
  is a context this one does not write`. To bring a branch back you move the whole tree back.
- The context that lost a tree can no longer score it (`other_scores_root` in `split_fixture` went
  from a saved result to that refusal), and the context that holds the tree can score its own branch.
- A retired descendant is still left behind by a move — `subtree` walks what is active — but it is
  retired, so no active tree straddles two contexts any more.

What changed with it: `ref104.py` (`exists`, `scope_of`, `move`, `_validate`, `_remember_one`), the
same five in the port, every fixture regenerated, `test/move.test.ts` rewritten to assert the new
rules instead of pinning the old ones, and `test/fuzz.test.ts` changed from *counting* split trees
to **asserting none** — the line that used to print a number per seed is gone.

Measured: 104/104, `tsc` clean, `testes104.py` 128/128, and a 300-seed difffuzz sweep with no
divergence. Removing the root rule alone brings the split back and the fuzz says so — seed 99 step
36: *"#12 lives in p:fuzz under #5 in g — one tree answering to two contexts"*.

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

The reference in the tag is untouched and no fixture changes: the reference has no harness layer, and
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

Two things the first cut got wrong, both closed. **A word that matched nothing was accepted as a
context**, because `byLabel` answers with the text it was given: `/framepi move #75 mria` moved the tree
to a scope called `mria`, where nobody sees it and the same command cannot bring it back
(`#75 is not active here`). A name that is not `g`, not this session's scope and not a row in `contexts`
is refused before the call — `no context named mria: /framepi contexts`, and for the three lists
`no context named naada — create it first: /framepi context naada`, writing nothing. **This session's own
context had no name to type**: setting it up meant pasting its `p:…` string, and a row written that way
has an empty label, so `/framepi contexts` and the protocol's `Contexts here:` line showed a hash where
the model should read a name. `this` names the running context and `label=` gives it one; without
`label=`, what the row had is kept.

Three more, from running an RP end to end (maria, joao, the narrator, `in=`, `as=`, `move`). **A key the
call did not write cleared the row**: `/framepi context this label=mestre` after
`sees=g,maria writes=maria` left `sees=g writes=g`, and the `in=maria` typed next came back refused — a
rename had shut a door, with no word about it. A key not written keeps the row's value; the §3.6 default
is the shape of a row that does not exist yet; `sees=` with nothing after it is still a call to seal.
**Two contexts could hold one label**: `context this label=maria` with maria on the books left two rows
labelled maria, and `in=`/`as=` answered with whichever row SQLite met first — saves landing in a context
nobody named. A label must now be free of every other row's label and name, and the call that repeats one
writes nothing: `label maria is p:94ae…'s already`. **`move` took `cellar` but not `this`** — the one
destination the user always knows was the one it refused; one resolver now serves the subject, the
destination and the three lists. It came with a bug of its own: on a row that did not exist yet,
`context this …` wrote the word `this` into its label, so `move` answered `moved to this` and a pronoun
became a mind. A word that points at a context is not a label for it.

One rule kept and one sentence added. `writes=` replaces the whole list (§3.6): `writes=maria,joao` takes
`g` out, and a scope that does not name `g` cannot save globally — so a model that had been answering
`scope: "global"` starts being refused, by a line the user typed to add a name. The rule is right and the
silence is not: the reply now ends with `note: g is not in writes — global saves from here are refused`
(`for maria … there …` when the row written is another context), and only when the call actually wrote
`writes=`.

**Naming, not behaviour:** the port calls `CPI.heldGap` what the reference and §8 call
`checkpointGap`. The number is the same six; the old name named a thing that no longer exists — the
checkpoint became checks held per context — and a reader who looks for a gap between checkpoints
finds none. `CHECKPOINT_MESSAGE` keeps both its name and its string: sessions already written carry
`framepi-checkpoint` in their trail, and `derive` reads those entries to know what the run already
saw, so renaming it would rewrite history in the wrong direction.

The last hole in `label=` was a label that is a pointing word. `context this label=this` was accepted and
`move` answered `moved to this`; `context this label=g` was accepted too, and from then on `byLabel` meets
`g` on that row, so the model's `in=["g"]` writes into the narrator instead of the global scope. A label
that is `this`, `g`, or begins `p:` — the three shapes the resolver reads before it reads the table — is
refused, nothing written. (`in=` and `as=` from the tools keep their own guard: a word that is not a
context the caller can write or see is refused by `writable()` and `scopes()`, so a typo there invents
nothing and needs no name check of its own.)

The reference in the tag is untouched: `set_context` is already right, and it has no command layer to
add this to. No fixture changes — the fixtures build their worlds by calling `set_context` directly,
which is what the harness now does. `test/extension.test.ts` names a context, points this session's
context at it, writes with `in=`, reads with `as=`, and checks the frame landed in the name given.

**The other half, built:** `/framepi move #n <context>` — a command, not a tool, for the same
reason. It is only safe now that a tree cannot be split (F1): the root moves and the branch comes
with it, the reply counts what came (`#75 moved to cellar (+1 in the branch)`), and naming a branch
answers `#76 hangs under #75: move #75, the tree goes whole`. `test/extension.test.ts` moves a tree
into a context made by `/framepi context`, and reads the ids back from `current` — a move changes a
frame's hash with its scope (§3.2) and its id stays the frame.

---

## F4 — "now known to: no other context" announced nothing (amended in the reference too)

The 1.03 line says who else can now see what was saved. The reference printed it whenever the set of
minds differed from the contexts named, including the case where the set is empty — so saving
`scope='global'` in a memory that holds one context answered `now known to: no other context`, which
is not news, and the port inherited it.

An attempt to fix this in the port alone (excluding `"g"` from the set named) went the wrong way: it
silenced the **informative** case too. the reference's fuzz sweep (`difffuzz 1 301`, in the tag) showed it — seed 38, the
reference says `now known to: outro, maria`, the port said nothing at all. The fixtures missed it
because none of the eight committed seeds writes a global frame in a memory with other contexts.

Amended in both: the line is said when there is something to say.

- `ref104.py`: `if into and k and sorted(k) != sorted(...)` — and the `'no other context'` fallback
  is gone with the case that produced it.
- `src/core/memory.ts`: the same condition.
- `testes104.py` already pins the informative line (`now known to: maren, tavo`) and never pinned the
  empty one, which is why this is a small change rather than a negotiation.

Measured: 128/128 in the reference, 104/104 here, fixtures regenerated (`no other context` appears in
none of them, `now known to:` still appears three times in `remember-golden`), and 300 difffuzz seeds
with no divergence.
