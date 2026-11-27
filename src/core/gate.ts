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

// ── what of a command is outside (ref104: program / bash_external / is_external) ──────────────
// A word in an argument is not a program: `--service HTTPS`, `/srv/ftp`, `systemctl restart ssh`
// stay local. Loopback stays local. The difference is which PROGRAM the simple command runs.
// Python's \w is Unicode; these classes spell it out (\p{L}\p{N}_) so the two runtimes agree.

const WC = "\\p{L}\\p{N}_";

export const LOCAL_TOOLS = ["read", "write", "edit", "grep", "find", "ls", "framepi_remember", "framepi_recall"];
export const NET_CMD = new Set(["curl", "wget", "http", "https", "httpie", "xh", "aria2c", "lynx", "w3m", "links", "elinks",
  "nc", "ncat", "netcat", "telnet", "ssh", "scp", "sftp", "ftp"]);
export const TEXT_CMD = new Set(["echo", "printf"]);
export const HTTP_CMD = new Set(["curl", "wget", "http", "https", "httpie", "xh"]);
export const PREFIX = new Set(["sudo", "env", "timeout", "nohup", "time", "nice", "exec", "command", "xargs", "stdbuf",
  "doas", "torsocks", "proxychains", "proxychains4"]);

const LOOPBACK = new RegExp(`(?:https?://)?(?<![${WC}.\\-])(?:localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::1\\])(?![${WC}\\-]|\\.[${WC}])(?::\\d+)?(?:/\\S*)?`, "iu");
const LOOPBACK_ALL = new RegExp(LOOPBACK.source, LOOPBACK.flags + "g");
const HTTP_CLIENT = /\b(?:curl|wget|httpie|xh|https?)\b(?!:\/\/)/i;
const HTTP_CLIENT_ALL = new RegExp(HTTP_CLIENT.source, HTTP_CLIENT.flags + "g");
const NET_ANY = new RegExp(`(https?://|ftp://|git@[${WC}.\\-]+:)|(\\bgh\\s+(api|pr|issue|repo\\s+view)\\b)` +
  `|(\\b(npm|pnpm|yarn)\\s+(view|info|search|docs)\\b)|(\\b(requests\\.|urllib|aiohttp|httpx|axios|node-fetch|fetch\\())`, "iu");
const HOSTY = new RegExp(`(?<![${WC}.\\-])[${WC}\\-]+(\\.[${WC}\\-]+)+`, "u");
const SH_C = /\b(?:ba|z|da|k)?sh\s+-c\s+(['"])(.*?)\1/gi;
const SPLIT = new RegExp("[;&|\\n()`]+|\\$\\(");
const ASSIGN = new RegExp(`^[A-Za-z_][${WC}]*=\\S*$`, "u");
const DURATION = /^[0-9.]+[smhd]?$/;

/** the program a simple command runs: the first word after assignments, prefixes and their options. */
export function program(part: string): string {
  for (const w of part.split(/\s+/).filter((x) => x !== "")) {
    if (ASSIGN.test(w) || PREFIX.has(w) || w.startsWith("-") || DURATION.test(w)) continue;
    return (w.split("/").pop() ?? "").toLowerCase().replace(/^['"(`]+|['"(`]+$/g, "");
  }
  return "";
}

/** a command is external when the program it runs talks to the network, or it carries a remote address. */
export function bashExternal(cmd: string): boolean {
  const opened = cmd.replace(SH_C, (_m, _q: string, inner: string) => ` ; ${inner} ; `);
  for (const part of opened.split(SPLIT)) {
    const prog = program(part);
    let rest = part;
    if (LOOPBACK.test(part)) rest = part.replace(LOOPBACK_ALL, " ");
    if (NET_CMD.has(prog)) {
      // an http client aimed at loopback is local, unless the rest carries another host or a network call
      const other = rest.replace(HTTP_CLIENT_ALL, " ").replace(prog, " ");
      if (HTTP_CMD.has(prog) && LOOPBACK.test(part) && !NET_ANY.test(rest) && !HOSTY.test(other)) continue;
      return true;
    }
    if (TEXT_CMD.has(prog)) continue; // a URL that echo writes is text, not a fetch
    if (NET_ANY.test(rest)) return true;
  }
  return false;
}

export function isExternal(tool: string, command = "", local: string[] = LOCAL_TOOLS): boolean {
  return tool === "bash" ? bashExternal(command) : !local.includes(tool);
}
