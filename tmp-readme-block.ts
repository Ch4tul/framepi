// scratch: regenerate the README block with `owner(...)` instead of `noted(...)`.
import { DAY, Ledger } from "./src/core/ledger.ts";
import { Gate } from "./src/core/gate.ts";
import { Index } from "./src/core/index.ts";
import { View } from "./src/core/view.ts";
import { Memory } from "./src/core/memory.ts";
import { Recall } from "./src/core/recall.ts";

const l = new Ledger(":memory:");
l.setContext("g", "", ["g"], ["g"]);
l.setContext("p:app", "app", ["g"], ["p:app"]);
const index = new Index(l);
const view = new View(l, index);
const gate = new Gate(l);
const mem = new Memory(l, gate, index);
const rec = new Recall(l, index, gate, view);
mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);

const say = (day: number, user: string, frames: string[]) => {
  l.project = "p:app";
  l.session = "S1";
  l.now = day * DAY;
  l.shown = [];
  l.commands = [];
  l.learned = false;
  gate.direct = true;
  gate.tainted = false;
  gate.user = user;
  console.log(`--- day ${day}: ${frames.join(" | ")}`);
  console.log(mem.remember(frames, [], "p:app"));
};

say(100, "the staging migration is locked, the watcher keeps retrying",
  ['rule(trigger=[migrations, locked], steps="1) stop the watcher 2) run migrate --no-dry-run")']);
say(101, "stopped the watcher and migrated",
  ['result(action="stopped the watcher and migrated the stuck table", outcome=ok, parent=#1)']);
say(102, "rita owns the migrations",
  ["owner(of=migrations, who=Rita)", 'branch(parent=#1, trigger=[staging], then="ask Rita before stopping the watcher")']);
say(118, "the nightly migration was locked, same fix",
  ['result(action="same fix on the nightly run", outcome=ok, parent=#1)']);
say(119, "the watcher lock again",
  ['rule(trigger=[migrations, locked], steps="1) stop the watcher 2) run migrate --no-dry-run")']);
say(132, "the same lock on the report box",
  ['rule(trigger=[migrations, locked], steps="1) stop the watcher 2) run migrate --no-dry-run")']);

l.project = "p:app";
l.session = "S2";
l.now = 140 * DAY;
l.today = "2026-12-02";
l.printed = [];
l.came = [];
gate.direct = true;
gate.tainted = false;
gate.user = "the staging migrations are locked again on the nightly";
const [block, , inUse] = rec.evoke("the staging migrations are locked again on the nightly", [], 5, "p:app");
console.log("=== BLOCK ===");
console.log(block);
console.log("=== in use:", inUse.join(","));
