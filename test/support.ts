// The memory the write-path fixture builds, shared by the tests of the read path.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger, type Step } from "../src/core/ledger.ts";
import { contentOf, frameOf, hashOf } from "../src/core/frames.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";

export const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
export const golden = (name: string): any => JSON.parse(gunzipSync(readFileSync(join(here, name))).toString());

export type Call = {
  project: string; session: string; day: number; frames: string[]; retire: string[]; scope: string | string[];
  direct: boolean; tainted: boolean; user: string; shown: string[]; commands: string[]; saved: number | null;
};

export const CONTEXTS: [string, string, string[], string[]][] = [
  ["p:test", "teste", ["g"], ["p:test"]],
  ["p:other", "outro", ["g"], ["p:other"]],
  ["g", "", ["g"], ["g", "p:test"]],
  ["p:viewer", "maria", ["g", "p:test"], ["p:viewer"]],
];

export type World = { l: Ledger; gate: Gate; index: Index; view: View; mem: Memory; rec: Recall; script: Call[] };

export function runCall(w: World, c: Call): string {
  w.l.project = c.project;
  w.l.session = c.session;
  w.l.now = c.day * DAY;
  w.l.saved = c.saved ?? 0;
  w.l.healed = new Set(); w.l.recalls = 0; w.l.found = new Map(); w.l.closed = false;
  w.l.learned = false;
  w.l.shown = [...c.shown];
  w.l.commands = [...c.commands];
  w.gate.direct = c.direct;
  w.gate.tainted = c.tainted;
  w.gate.user = c.user;
  return w.mem.remember(c.frames, c.retire, c.scope);
}

/** One memory, wired. One Index for the whole world — the morphology is learned once (§3.4) —
 * one View, one Gate, and the read path handed to the write path, which is the only place the
 * cycle between them is allowed to show: `Memory` says what a saved frame is worth with
 * `Recall`'s moment, and nothing else passes it around.
 *
 * Four tests rebuilt these six objects by hand, and a fifth would: what drifts when they do is
 * not the wiring, which is mechanical, but the one line that is not obvious — `momentText`.
 */
export function wire(l: Ledger): World {
  const index = new Index(l);
  const view = new View(l, index);
  const gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
  return { l, gate, index, view, mem, rec, script: [] };
}

/** an empty memory with the four contexts of the fixture: for a case that writes its own frames. */
export function bareMemory(): World {
  const l = new Ledger(":memory:");
  for (const [name, label, sees, writes] of CONTEXTS) l.setContext(name, label, sees, writes);
  l.project = "g";
  l.session = "S1";
  l.now = 110 * DAY;
  return wire(l);
}

export function builtMemory(): World {
  const w = bareMemory();
  w.script = golden("remember-golden.json.gz").script as Call[];
  for (const c of w.script) runCall(w, c);
  w.l.project = "g";
  w.l.session = "S1";
  w.l.now = 110 * DAY;
  return w;
}

/**
 * One write of the ledger, written by hand: a test replays a recorded step, while saving goes
 * through `Memory`, which decides what to write. The core deliberately has no such method — a
 * step written around the gate is not a surface anything should build on.
 */
export function applyStep(l: Ledger, step: Step): { pos: number; id: number; since?: number; hash?: string } {
  const { op, target, scope, external, text } = step;
  if (op === 2) {
    return l.append(2, target, l.currentHash(target) ?? "", text, scope, external);
  }
  if (op === 1) {
    const r = l.append(1, target, l.currentHash(target) ?? "", l.textOf(target) ?? "", scope, 0);
    l.unindex(target);
    return r;
  }
  const fr = frameOf(text);
  const hash = hashOf(scope, fr);
  if (target) {
    const alive = l.active(target);
    const before = l.textOf(target);
    const same = alive && before !== null && contentOf(frameOf(before)) === contentOf(fr);
    const r = l.append(0, target, hash, text, scope, external);
    const since = same ? l.sinceOf(target) : r.pos;
    l.indexFrame(r.id, since, hash, fr, scope);
    return { ...r, since, hash };
  }
  const r = l.append(0, 0, hash, text, scope, external);
  l.indexFrame(r.id, r.pos, hash, fr, scope);
  return { ...r, since: r.pos, hash };
}
