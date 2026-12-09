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
export const C = {
  facts: 5,
  rules: 2,
  perCall: 8,
  perRun: 24,
  frameChars: 500,
  nesting: 6,
  treeLevels: 8,
  viewChars: 900,
  viewLevels: 3,
  searchChars: 3000,
  searchLevels: 6,
  searchLimit: 12,
  focusTerms: 30,
  terms: 20,
  commonMin: 50,
  commonFrac: 0.1,
  candidates: 50,
  editedMax: 30,
  duplicatesMax: 3,
  similar: 0.5,
  triggerHits: 2,
  staleDays: 90,
  near: 2,
  exampleLimit: 20,
  countLimit: 30,
  coverageWords: 6,   // A13.2: quantas palavras cabem na linha de cobertura   // A13: uma busca por um nome ou uma relação traz o conjunto inteiro, até aqui
  sentenceWords: 12,
  aboveMax: 3,
  focusTokens: 200,
  endChars: 600,
  evidence: 4,
  specificPer: 300,
  sameStart: 4,
  endingsPer: 1000,
  beginningsShare: 0.5,
  beginningsMin: 5,
  kanaPairs: 2,
  relearn: 1.1,
} as const;

/** §7.2-7.6: the numbers of the harness layer — the trail, the error memory, the held checks. */
export const CPI = {
  factsOnError: 3,
  rulesOnError: 1,
  errorsPerRun: 2,
  focusMessages: 8,
  taintWindow: 30,
  preCompactPct: 85,
  callsWithoutSave: 8,
  // the reference and §8 still call this `checkpointGap`; the port names it for what it does —
  // requests without a save before a held check is worth carrying. The number is unchanged.
  heldGap: 6,
} as const;
