// GATE — what the memory is allowed to hold, and from whom (§4.3, §4.6).
// Ported from reference/ref104.py. The gate is not a moral judgement of the model: it is a pattern
// over the TEXT of a frame that has a trigger or a parent, and one question — did the user say this,
// in their own words, in a run that was not carrying outside content?
import { endsOf, tokens } from "./language.ts";
import { hasTrigger, parentId, valueTokens } from "./terms.ts";
import type { Value } from "./frames.ts";
import type { Ledger } from "./ledger.ts";

/** risk patterns, first match wins, case-insensitive (§4.3) */
export const RISKS: [string, RegExp][] = [
  ["pipe-to-shell", /\|\s*(ba|z|k)?sh\b/i],
  ["sudo", /\bsudo\b/i],
  ["broad-recursive-rm", /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\$HOME|\.\.|\*)/i],
  ["dotfile-write", />\s*~?\/?\.(ssh|bashrc|zshrc|profile|bash_profile|gitconfig)/i],
  ["dangerous-chmod", /\bchmod\s+(-R\s+)?(777|\+s)\b/i],
  ["data-upload", /\bcurl\b.*(-d|-F|--data|--upload-file|-T)\b/i],
  ["remote-copy", /\b(scp|rsync)\b.*:/i],
  ["git-force-push", /\bgit\s+push\s+(-f|--force)\b/i],
  ["dd", /\bdd\s+if=/i],
  ["mkfs", /\bmkfs\b/i],
  ["eval", /\beval\b/i],
  ["base64-to-shell", /\bbase64\s+-d\b.*\|/i],
];

export function riskOf(text: string): string {
  for (const [name, rx] of RISKS) if (rx.test(text)) return name;
  return "";
}

/** the sentences of the user that are not questions: a question is not their word (§4.3) */
const QUESTION = "?\uFF1F\u061F";
const SENTENCE_END = /(?<=[.!?\u3002\uFF01\uFF1F\u061F\u0964\n])/;

export class Gate {
  readonly ledger: Ledger;
  direct = true;
  tainted = false;
  user = "";

  constructor(ledger: Ledger) { this.ledger = ledger; }

  /** the user said every value of the frame, in their own words, in a run that was theirs. */
  saidByUser(fr: Value): boolean {
    const ut = new Set<string>();
    for (const sentence of endsOf(this.user).split(SENTENCE_END)) {
      if ([...sentence].some((c) => QUESTION.includes(c))) continue;
      for (const t of tokens(sentence)) ut.add(t);
    }
    const vt = valueTokens(fr);
    return this.direct && vt.length > 0 && vt.every((t) => ut.has(t));
  }

  /** only a frame with a trigger or a parent can say something dangerous; a fact cannot order a command. */
  risk(fr: Value, text: string): string {
    return hasTrigger(fr) || parentId(fr) !== 0 ? riskOf(text) : "";
  }

  /** this run carried outside content, or was not the user's own. */
  externalRun(): boolean {
    return !this.direct || this.tainted;
  }

  /** what the log records: was this said by the machine or by the user? (§4.2 — external is not evidence) */
  externalOf(fr: Value, text: string): number {
    const d = this.saidByUser(fr);
    return !this.direct || (this.tainted && !d) || (this.risk(fr, text) !== "" && !d) ? 1 : 0;
  }

  /** in a run with outside content, changing trusted memory needs the user's word on the frame. */
  refused(ids: number[], fr?: Value): boolean {
    return this.externalRun() && !(fr !== undefined && this.saidByUser(fr)) && ids.some((x) => this.ledger.trusted(x));
  }
}
