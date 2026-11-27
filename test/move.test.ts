// Moving a frame to another context, against the reference (§3.6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY } from "../src/core/ledger.ts";
import { builtMemory, golden } from "./support.ts";

const g = golden("move-golden.json.gz");

test("a frame and its branch move to another context; a clash stops the whole move; a retired one is refused", () => {
  const w = builtMemory();
  const l = w.l;
  l.setContext("p:two", "dois", ["g"], ["p:two"]);
  l.setContext("p:test", "teste", ["g", "p:test"], ["p:test", "g", "p:two"]); // so both moves are allowed
  const run = (project: string): void => {
    l.project = project;
    l.session = "S1";
    l.now = 113 * DAY;
    l.today = "";
    w.gate.user = "";
    w.gate.direct = true;
    w.gate.tainted = false;
  };
  const scope = (i: number): string | null => l.currentScope(i);
  run("p:test");
  const seed = w.mem.remember(['rule(trigger=[move tree], steps="1) go")'], [], "p:test");
  assert.equal(seed, g.seed, "the rule that will move");
  const root = Number(String(seed.split("\n")[0]).split(" ")[0].replace("#", ""));
  assert.equal(root, g.root, "the id the reference gave it");
  assert.equal(w.mem.remember([`branch(parent=#${root}, trigger=[case a], then="a")`], [], "p:test"), g.branch, "its branch");
  assert.equal(w.mem.remember([`result(action=go, outcome=ok, parent=#${root})`], [], "p:test"), g.result, "and its result");
  const below = l.subtree(root);
  assert.deepEqual(below, g.below, "the tree that moves together");
  const snap = (): [number, string | null, string | null][] => below.map((i) => [i, scope(i), l.currentHash(i)]);
  assert.deepEqual(snap(), g.before, "where they are before");
  const retired = g.retired as number;
  const same = 'note(says="a scene shared with maria")';
  const mine = [...l.db.prepare("SELECT id FROM current ORDER BY id").all().map((r) => Number((r as { id: number }).id))]
    .find((i) => l.textOf(i) === same && scope(i) === "p:test") as number;
  assert.equal(w.mem.remember([same], [], "p:two"), g.save_there, "the same words in the other context");
  assert.equal(l.move(mine, "p:two"), g.clash, "the move that would put two identical frames in one context");
  assert.deepEqual([l.currentHash(mine), scope(mine)], g.hash_after_clash, "and the frame stayed exactly where it was");
  run("g");
  assert.equal(l.move(retired, "g"), g.not_active, "a retired frame is not here to move");
  run("p:test");
  assert.equal(l.move(root, "g"), g.to_global, "the move: the branch comes along");
  assert.deepEqual(snap(), g.after, "the whole tree changed scope, and each hash changed with it");
  assert.equal(l.move(root, "p:test"), g.back, "and it can come back");
  assert.deepEqual(below.map((i) => [i, scope(i)]), g.again, "where it was, again");
  assert.deepEqual(below.map((i) => [i, scope(i), l.sinceOf(i), l.currentHash(i), l.textOf(i)]), g.current, "same ids, same version, same text");
  assert.deepEqual(l.check(), g.check, "the derived tables are still the log's own");
  const rows = (l.db.prepare("SELECT pos, op, id, text, scope, external FROM log ORDER BY pos").all() as Record<string, unknown>[])
    .map((r) => [r.pos, r.op, r.id, r.text, r.scope, r.external]);
  assert.deepEqual(rows, g.log, "the log kept every move, and where each frame was");
  const globalNow = (l.db.prepare("SELECT id FROM current WHERE scope='g' ORDER BY id").all() as { id: number }[]).map((r) => r.id);
  assert.deepEqual(globalNow, g.global_now, "what is global now");
});
