// Where the memory lives and whose it is (spec §3.6, §3.7). Pi gives cwd and no git root (P0/Q11).
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { getAgentDir } from "@earendil-works/pi-coding-agent";

/** pi expands a leading `~` in its own directory variable; do the same for ours. */
const expandTilde = (p: string): string =>
  p === "~" || p.startsWith("~/") ? join(homedir(), p.slice(1)) : p;

const safeReal = (p: string): string => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};

/** the git root above cwd, or null when there is no repository anywhere above it. */
export function gitRoot(cwd: string): string | null {
  let dir = resolve(safeReal(cwd));
  for (;;) {
    if (existsSync(join(dir, ".git"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** §3.6: `p:` and 16 hex of sha256 of the real path of the git root above cwd (without git, of cwd). */
export function projectScope(cwd: string): string {
  const root = gitRoot(cwd) ?? resolve(safeReal(cwd));
  return `p:${createHash("sha256").update(root).digest("hex").slice(0, 16)}`;
}

/**
 * `<agentDir>/framepi/framepi.sqlite` (§3.7).
 *
 * The directory is pi's own, asked of pi: `getAgentDir()` is what `PI_CODING_AGENT_DIR`
 * moves, and it is the same directory §7.8 installs the extension into
 * (`<agentDir>/extensions/framepi/`). Resolving `homedir()/.pi/agent` by hand instead
 * splits one user into two memories, or two profiles into one: with
 * `PI_CODING_AGENT_DIR` set, pi reads its extensions, settings and models from there
 * while framepi keeps writing to the default path — so every relocated profile shares
 * a single database, and contexts the policy keeps apart end up in one file.
 *
 * `FRAMEPI_AGENT_DIR` still wins, so a test or a sandbox can hold its own memory.
 */
export function agentDir(): string {
  const own = process.env.FRAMEPI_AGENT_DIR;
  return own ? expandTilde(own) : getAgentDir();
}

/**
 * A database left at the default path while the agent directory moved elsewhere. Not
 * moved on its own (§7.8: renaming an existing database needs approval) — worth naming
 * on the `/framepi` screen, because an empty memory next to a full one reads as amnesia.
 */
export function strayDb(dir = agentDir(), hereEmpty = false): string {
  const here = dbPath(dir);
  const there = dbPath(join(homedir(), ".pi", "agent"));
  return safeReal(dirname(here)) !== safeReal(dirname(there)) && existsSync(there) && (!existsSync(here) || hereEmpty) ? there : "";
}

/**
 * The command that would move a stray memory here, one line per file that exists: the database and
 * the two files sqlite keeps beside it. Said, never run — §7.8: renaming an existing database needs
 * approval, and moving files underneath a running pi is how a memory gets lost.
 */
export function strayMove(there: string, here = dbPath()): string[] {
  if (there === "") return [];
  return ["", "-wal", "-shm"].filter((s) => existsSync(there + s)).map((s) => `mv -f "${there + s}" "${here + s}"`);
}

export function dbPath(dir = agentDir()): string {
  return join(dir, "framepi", "framepi.sqlite");
}

/** 0700 for the directory, 0600 for the file; an existing file keeps its content (§3.7). */
export function prepareFile(path: string): void {
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const dirMode = (): void => {
    try {
      chmodSync(dir, 0o700);
    } catch {
      // a read-only or foreign agentDir: the open below either works or the memory is unavailable
    }
  };
  dirMode();
  const fileMode = (): void => {
    try {
      chmodSync(path, 0o600);
    } catch {
      // never fail a session over a permission bit
    }
  };
  if (existsSync(path)) fileMode();
  // a file the open below creates gets its mode after it exists, not before (§3.7)
  afterCreate.push(fileMode);
}

const afterCreate: (() => void)[] = [];

/** call after opening the database: it sets 0600 on a file that was not there before. */
export function settleFileMode(): void {
  while (afterCreate.length > 0) (afterCreate.shift() as () => void)();
}
