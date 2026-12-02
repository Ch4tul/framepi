// Where the memory lives (§3.7). The directory is pi's, so pi's own variable moves it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { realpathSync } from "node:fs";
import { agentDir, dbPath, projectScope, gitRoot, strayDb, strayMove } from "../src/pi/scope.ts";

const saved = { ...process.env };
const restore = (): void => {
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);
};

test("FRAMEPI_AGENT_DIR holds the memory for a test or a sandbox", () => {
  const dir = mkdtempSync(join(tmpdir(), "fpmem-"));
  try {
    process.env.FRAMEPI_AGENT_DIR = dir;
    assert.equal(agentDir(), dir);
    assert.equal(dbPath(), join(dir, "framepi", "framepi.sqlite"));
  } finally {
    restore();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a leading ~ is expanded, as pi expands it in its own variable", () => {
  try {
    process.env.FRAMEPI_AGENT_DIR = "~/elsewhere";
    assert.equal(agentDir(), join(homedir(), "elsewhere"));
    process.env.FRAMEPI_AGENT_DIR = "~";
    assert.equal(agentDir(), homedir());
  } finally {
    restore();
  }
});

test("PI_CODING_AGENT_DIR moves pi's whole config, so it moves the memory too", () => {
  const one = mkdtempSync(join(tmpdir(), "fpprofile-one-"));
  const two = mkdtempSync(join(tmpdir(), "fpprofile-two-"));
  try {
    delete process.env.FRAMEPI_AGENT_DIR;
    process.env.PI_CODING_AGENT_DIR = one;
    const a = dbPath();
    process.env.PI_CODING_AGENT_DIR = two;
    const b = dbPath();
    // Two profiles that do not share a database: this is the whole point. Sharing one
    // file would put a character's sealed context in the same log as the narrator's.
    assert.notEqual(a, b);
    assert.ok(a.startsWith(one), `memory left behind at ${a}`);
    assert.ok(b.startsWith(two), `memory left behind at ${b}`);
  } finally {
    restore();
    rmSync(one, { recursive: true, force: true });
    rmSync(two, { recursive: true, force: true });
  }
});

test("an empty profile next to a full memory at the default path says so, and moves nothing", () => {
  // HOME is under test too: the default path is built from it, and this machine's real
  // ~/.pi may or may not hold a memory.
  const home = mkdtempSync(join(tmpdir(), "fphome-"));
  const profile = mkdtempSync(join(tmpdir(), "fpprofile-"));
  try {
    process.env.HOME = home;
    delete process.env.PI_CODING_AGENT_DIR;
    process.env.FRAMEPI_AGENT_DIR = profile;
    assert.equal(strayDb(), "", "nothing to name while the default path holds no memory");

    mkdirSync(join(home, ".pi", "agent", "framepi"), { recursive: true });
    const there = join(home, ".pi", "agent", "framepi", "framepi.sqlite");
    writeFileSync(there, "");
    assert.equal(strayDb(), there, "an empty profile beside a full memory should say where the full one is");

    mkdirSync(join(profile, "framepi"), { recursive: true });
    writeFileSync(dbPath(), "");
    assert.equal(strayDb(), "", "once this profile has its own memory there is nothing to name");
    // opening a memory creates the file: an empty one of its own is the same amnesia as none,
    // which is what /framepi finds when it answers, and the move names the files that are there.
    writeFileSync(`${there}-wal`, "");
    assert.equal(strayDb(profile, true), there, "an empty database of its own still leaves the full one stray");
    assert.deepEqual(strayMove(there, dbPath()), [
      `mv -f "${there}" "${dbPath()}"`,
      `mv -f "${there}-wal" "${dbPath()}-wal"`,
    ], "the command names each file that exists, and only those");
  } finally {
    restore();
    rmSync(home, { recursive: true, force: true });
    rmSync(profile, { recursive: true, force: true });
  }
});

test("the scope is the git root, not the directory the session happens to sit in", () => {
  const dir = mkdtempSync(join(tmpdir(), "fpscope-"));
  try {
    mkdirSync(join(dir, ".git"), { recursive: true });
    mkdirSync(join(dir, "packages", "app"), { recursive: true });
    const here = projectScope(join(dir, "packages", "app"));
    assert.equal(here, projectScope(dir), "a subdirectory is the same project");
    assert.match(here, /^p:[0-9a-f]{16}$/);
    assert.equal(gitRoot(join(dir, "packages", "app")), realpathSync(dir));
    assert.equal(projectScope(join(dir, "packages", "app")), projectScope(dir));
  } finally {
    restore();
    rmSync(dir, { recursive: true, force: true });
  }
});
