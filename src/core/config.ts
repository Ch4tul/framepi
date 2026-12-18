// The config table (§8) — one place, the same names the reference uses.

/** §7.2, §7.3: the two custom messages the extension injects, named here rather than in the pi
 * layer because the trail (core) counts them to know what the run already saw — and core cannot
 * import from pi. One name, one place; the pi layer re-exports these. */
export const RECALL_MESSAGE = "framepi-recall";
/**
 * A check that did not get asked is carried to the next request under this name. The word
 * "checkpoint" is dead here — it became checks held per context — but the STRING stays: older
 * sessions carry it in their trail and `derive` reads those entries to know what the run already
 * saw. Changing the string would make a past session read as one where nothing was ever asked,
 * which is a quiet way of forgetting what was asked of the model.
 */
export const CHECKPOINT_MESSAGE = "framepi-checkpoint";
/**
 * The numbers. Each one says what it bounds; a number that only says what it *is* has not been
 * explained. Except where a line says otherwise, the value is the reference's — inherited, not
 * picked here, and changing one changes behaviour, which is why they are in a table instead of
 * scattered through the code that uses them.
 */
export const C = {
  /** the block's slots: what the memory offers without being asked. Five facts and two rules is
   * what a request can read without the block becoming the request. */
  facts: 5,
  rules: 2,
  /** one `framepi_remember` call writes at most this many frames; the rest is named and ignored,
   * because a call that saved everything was a call that stopped thinking about what to keep. */
  perCall: 8,
  /** and one run at most this many: past it, the save message says so rather than writing more. */
  perRun: 24,
  /** the most one frame renders as — a frame that needs more is two frames. */
  frameChars: 500,
  /** how deep brackets may nest inside one frame's own text. */
  nesting: 6,
  /** the deepest tree the memory accepts: below it, a child is read as a note about its parent,
   * not as another level of the argument. */
  treeLevels: 8,
  /** the tree under a fact in the block: this many characters, this many levels. */
  viewChars: 900,
  viewLevels: 3,
  /** the same tree when a search answers: roomier, because that message carries nothing else. */
  searchChars: 3000,
  searchLevels: 6,
  /** the notes one search hands back, most often first. */
  searchLimit: 12,
  /** how many words one word the memory has never seen may expand to: past that, the expansion is
   * noise dressed as a match. */
  expandedPer: 6,
  /** searches allowed between two acts of work — a user message, or a tool that changes the
   * workspace. Measured here, not inherited: 120 questions that were allowed to keep searching
   * spent all 24 calls and answered none, while the same model with no tool answered 86 of the
   * same 120. The budget exists so that the call after it can end the asking. (1.1.1, A18.) */
  recallBudget: 10,
  /** the words the block searches by, and the words a query keeps. */
  focusTerms: 30,
  terms: 20,
  /** a word that names more than this share of the memory cannot identify anything in it: it is
   * kept only when the memory is too small for the share to mean anything. */
  commonMin: 50,
  commonFrac: 0.1,
  /** the ceiling of a browse by kind or relation: a list nobody asked to read to the end. */
  candidates: 50,
  /** how many "changed lately" paths a block lists. */
  editedMax: 30,
  /** how many copies are named when the same thing was written more than once. */
  duplicatesMax: 3,
  /** the floor of "the same case": below this share of shared words, a match is a coincidence. */
  similar: 0.5,
  /** how many of a trigger's conditions a request must satisfy for the rule to count as met: one
   * is a word that happens to appear, two is the case. */
  triggerHits: 2,
  /** a rule nobody has followed in this many days says so on the block. */
  staleDays: 90,
  /** the near-triggers a search adds, so that a rule written for a neighbour can come back. */
  near: 2,
  /** the examples one search lists before it stops being an example list. */
  exampleLimit: 20,
  /** how long one value has to be to read as a sentence rather than a role's object. */
  sentenceWords: 12,
  /** the ancestors a block names above a fact: enough to say where it sits, not the whole path. */
  aboveMax: 3,
  /** the words of the request the checks read. */
  focusTokens: 200,
  /** the tail of a text the affix learner reads: the endings are where inflection lives. */
  endChars: 600,
  /** the occasions that make a pattern's evidence: one is a habit described from a single day. */
  evidence: 4,
  /** how many words count as specific in a memory of N frames — specificity is a share, not a list. */
  specificPer: 300,
  /** how many characters two words must share at the start before they are the same word wearing
   * an affix. */
  sameStart: 4,
  /** how many words a pair of endings must be seen across before the pair is a conjugation rather
   * than two words that happen to end alike. */
  endingsPer: 1000,
  /** the floor of "a beginning that predicts": this share of the words, at least this many. */
  beginningsShare: 0.5,
  beginningsMin: 5,
  /** how often a kana pair must appear, after another kanji, before it counts as an alternation of
   * this verb rather than a coincidence in one word. (1.1.1, B3.) */
  kanaPairs: 2,
  /** the log must grow this much before the affixes are learned again. */
  relearn: 1.1,
} as const;

/** §7.2-7.6: the numbers of the harness layer — the trail, the error memory, the held checks. */
/**
 * The numbers of the harness layer — what the trail and the checks are worth. Same rule as `C`:
 * the reference's unless the line says otherwise.
 */
export const CPI = {
  /** what comes back after a failed tool: three facts and one rule, because the failure is the
   * message and the memory is its footnote. */
  factsOnError: 3,
  rulesOnError: 1,
  /** how many of a run's failures the block mentions: two is the pattern, three is a complaint. */
  errorsPerRun: 2,
  /** the messages a run reads back to find what it was about. */
  focusMessages: 8,
  /** how long a pasted word stays suspect: the requests it could still be steering. */
  taintWindow: 30,
  /** the share of the context at which it is worth asking the model to save what must outlast it. */
  preCompactPct: 85,
  /** calls without a save before "anything worth keeping?" is worth asking. */
  callsWithoutSave: 8,
  /** a run with no recorded save yet: this is the gap it is judged with. It is not a measurement,
   * it is "unknown", and it only has to be bigger than `heldGap` — which is what makes "worth
   * carrying?" answerable by the size of the gap instead of by a special case. */
  unknownGap: 99,
  /** requests without a save before a check that went unasked is carried to the next one. The
   * reference and §8 still call it `checkpointGap`; the port names it for what it does, and the
   * number is the reference's. */
  heldGap: 6,
} as const;
