# framepi 1.1.1 — changes over 1.04 / 1.1.0

This is the spec of 1.1.1 as deltas over `docs/spec-1.04.md` and the 1.1.0 release. Where this file and an older document disagree, this file wins for 1.1.1. The TypeScript is the reference for behaviour from 1.1.1 on (A12). The Python reference lives at the tag `reference-1.04`, and its fixtures stay in `test/fixtures` as frozen data.

## §0 — Principle 1, revised

The old text: *"The LLM decides; the harness shows."*

The new text:

1. **The LLM decides content; the harness keeps form and limits.**
   - **Content is the model's call.** What is remembered, edited, merged, retired, answered or left unknown is decided by the model. The harness never writes, merges, edits or retires a memory on its own. It never reads a relation name for its meaning, never chooses a branch, and never suggests a change its own gate would refuse.
   - **Form and limits, the harness may act on alone.** It does so only where there is one reading, and every time it says what it did. It may repair syntax that has one reading, match the forms of a word, and stop a loop.
   - Repetition makes it ask; repetition never establishes truth.

*Why:* over the 1.1.1 cycle, every item that only put evidence on the screen and left the act to the model failed: A9, A13, A16 and A17. Every item where the harness acted on form or limits worked: A15, A18 and B3. The search counter rejected during the A13 work came back as A18 six test rounds later.

The other principles are unchanged, including 4 (the KV cache is kept: no new protocol text) and 9 (changes need evidence).

## Changes

### A15 — The save repairs syntax that has one reading
- **What it does.** Before the strict parser, `framepi_remember` repairs a frame only when the text has one reading:
  - a value with `(`, `[` or `=` left unquoted;
  - a repeated role, which becomes a list;
  - a missing `)`;
  - roles written outside the parentheses.
- **What it never touches.** Grammar, canonical form and hash are unchanged. A text with two readings is refused as before.
- **What the model sees.** The reply says what was adjusted: `(read as saved except: …)`. Code: `src/core/lenient.ts`.

### B3 — The forms of a word also match in facts
The affix learning that 1.04 applied to rules (§3.4) now also applies to the words of facts. This covers both the specific set that the automatic block brings back and `framepi_recall`.

### A18 / A18b — A search budget, and a closing that lets the model answer
- **The budget.** `framepi_recall` searches up to `C.recallBudget` (10) times between two acts of work.
  - An act of work is a user message, or a call to a tool that changes the workspace (`edit`, `write`). Either one starts the count again.
  - Reading or running (`read`, `bash`, …) does not reset the count. In the G6/G6b sessions, a model in a loop alternated `bash` and searches after the closing.
  - In a question that only searches, this is the same per-request budget measured in G6/G6b. In a long task, the memory closes only after 11 searches with no edit or write between them.
- **The closing (the 11th search since the last act of work).** It does not search. It gives back the notes this streak's searches put on the screen, the most often returned first and the newest of the ties, rendered as a search renders them. It ends with `You have searched enough: answer from this and the block, or say you don't know.` With nothing found: `no more searches for now. Your searches found nothing: answer from the block, or say you don't know.` The closing with notes opens with `no more searches for now. What your searches found, most often first:`.
- **Every call after the closing,** until the next act of work: `no more searches for now: answer from what you have, or say you don't know.`
- **The text.** It says "for now", not "in this request" (the text G6b measured), because the search reopens after an act of work. That text change is checked by a short replay before the freeze.
- **What it names.** The closing only names notes that still hold and are visible to the asking context.
- **A9 is removed** (`nothing (same search as before)`).

### A7 — Small corrections
- Context labels are compared without case.
- `held:<key>` lives in `details.held`, not in `details.hashes`.
- The per-run limit message lists the frames that were not saved.
- Limit messages read `C.perCall` and `C.perRun`.

### Context override
`FRAMEPI_CONTEXT` names the scope the session runs in, instead of the hash of the working directory.
- A value of the form `p:…` is taken as it is; the bench's replay uses this.
- In 1.1.3 (company mode), any other value is a context label and becomes `p:` + sha256(label).
- One variable, one concept. `FB_PROJECT` is still read as an alias, for the bench's older runs.

### Fixes
- **Text outside the BMP.** The lenient save no longer corrupts it: it cut by UTF-16 units while indexing by code points.
- **Context labels.** They resolve without case in the command too, as they already did in the tool.
- **Stale hashes after the closing.** A search reply that is only text no longer carries `details.hashes`.
- **The closing texts.** The model now gets them whole; before, it read `request.: answer`.
- **Fixtures.** They are frozen data. There is no generator in the tree: `reference/` lives at the tag `reference-1.04`.

## Not in 1.1.1
- **A16 and A17:** failed (G2c, G2b).
- **B15:** memory shown in Python, which holds the only large write gain. It is the head of 1.1.2.
- **B1+B2, B18, B21, B22 and B23:** 1.1.2 or later.
