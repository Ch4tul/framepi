// The memory the write-path fixture builds, shared by the tests of the read path.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger } from "../src/core/ledger.ts";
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
  w.l.startRequest();          // A13.6/A11: as dicas e as buscas vazias pertencem a um pedido
  w.l.learned = false;
  w.l.shown = [...c.shown];
  w.l.commands = [...c.commands];
  w.gate.direct = c.direct;
  w.gate.tainted = c.tainted;
  w.gate.user = c.user;
  return w.mem.remember(c.frames, c.retire, c.scope);
}

/** an empty memory with the four contexts of the fixture: for a case that writes its own frames. */
export function bareMemory(): World {
  const l = new Ledger(":memory:");
  for (const [name, label, sees, writes] of CONTEXTS) l.setContext(name, label, sees, writes);
  const index = new Index(l);
  const view = new View(l, index);
  const gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
  l.project = "g";
  l.session = "S1";
  l.now = 110 * DAY;
  return { l, gate, index, view, mem, rec, script: [] };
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
