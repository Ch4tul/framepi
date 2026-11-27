// Where the memory lives and whose it is (spec §3.6, §3.7). Pi gives cwd and no git root (P0/Q11).
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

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

/** `<agentDir>/framepi/framepi.sqlite` (§3.7). configDir is pi's CONFIG_DIR_NAME, not a hardcoded `.pi`. */
export function agentDir(configDir = ".pi"): string {
  return process.env.FRAMEPI_AGENT_DIR ?? join(homedir(), configDir, "agent");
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
