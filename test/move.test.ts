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

// §3.6 says a tree lives in one context. The reference did not enforce it: a move carried the
// active branch and left a retired descendant behind, and a bring-back returned to the scope the
// frame was born in — neither the parent's new home nor the runner's. Closed here, in the
// reference as well: only the root moves, a frame lives where its latest version says it lives,
// and a branch lives where its parent lives now. F1 of docs/FINDINGS.md keeps what it cost while
// it was open; the strings below are the reference's own, from split_fixture.
test("a tree moves whole: a branch alone is refused, a bring-back follows the parent, the owner scores it", () => {
  const w = builtMemory();
  const l = w.l;
  const g2 = golden("move-golden.json.gz").split as any;
  l.setContext("p:alice", "alice", ["g", "p:alice", "p:bob"], ["p:alice"]);
  l.setContext("p:bob", "bob", ["g", "p:alice", "p:bob"], ["p:bob"]);
  const run = (project: string, day: number): void => {
    l.project = project; l.session = "S1"; l.now = day * DAY; l.today = "";
    w.gate.user = ""; w.gate.direct = true; w.gate.tainted = false;
  };
  const root = Number(String(g2.seed.split("\n")[0]).split(" ")[0].replace("#", ""));
  const branch = g2.branch_id as number;

  run("p:alice", 114);
  assert.equal(w.mem.remember([`rule(trigger=[deploy, staging], then="restart the box")`], [], "project"), g2.seed, "the rule, in alice");
  run("p:alice", 115);
  assert.equal(w.mem.remember([`branch(parent=#${root}, trigger=[nightly, late], then="a")`], [], "project"), g2.branch, "its branch, same context");
  assert.equal(l.move(branch, "p:bob"), `#${branch} hangs under #${root}: move #${root}, the tree goes whole`,
    "a branch does not move by itself: it would leave its parent holding half a tree");

  assert.equal(w.mem.remember([], [`#${branch}`], "project"), g2.retire, "the branch is retired");
  assert.equal(l.move(root, "p:bob"), g2.move, "the rule moves, and the reply counts what came with it");
  assert.deepEqual([root, l.currentScope(root), branch, l.currentScope(branch)], g2.scope_after_move,
    "the root lives in bob; the retired branch is out of current, which is where §3.6 leaves it");

  run("p:alice", 116);
  assert.equal(w.mem.remember([`#${branch}: branch(parent=#${root}, trigger=[weekends, late], then="b")`], [], "project"), g2.bring_back,
    "the bring-back is refused: the parent it would hang under lives in bob, and alice does not write bob");
  assert.deepEqual([root, l.currentScope(root), branch, l.currentScope(branch)], g2.scopes,
    "and nothing moved: the refused call wrote no row");
  assert.equal(l.scopeOf(root), "p:bob", "scopeOf reads the latest version: the rule lives in bob, not where it was born");
  l.setContext("p:cold", "cold", ["g"], ["p:cold"]);
  run("p:cold", 116);
  assert.equal(l.exists(root), false, "a context that does not see bob cannot even name the frame that moved there");

  run("p:alice", 117);
  assert.equal(w.mem.remember([`result(action=go, outcome=ok, parent=#${root})`], [], "project"), g2.other_scores_root,
    "the context that lost the tree cannot score it any more: evidence no longer enters from the wrong side");

  // the same tree with the branch still alive: it travels whole, and the context that ends up
  // holding it is the one that can score it
  run("p:alice", 119);
  const made = w.mem.remember(['rule(trigger=[backup, nightly], then="check the tape")'], [], "project");
  const two = Number(/^#(\d+)/.exec(made)?.[1] ?? 0);
  assert.ok(two > 0, `the second rule got an id (${made})`);
  const kid = w.mem.remember([`branch(parent=#${two}, trigger=[backup, late], then="rewind")`], [], "project");
  const low = Number(/^#(\d+)/.exec(kid)?.[1] ?? 0);
  assert.ok(low > 0, `the second branch got an id (${kid})`);
  assert.equal(l.currentScope(low), "p:alice", "a branch is written where its parent lives");
  assert.equal(l.move(two, "p:bob"), `#${two} moved to bob (+1 in the branch)`, "the branch comes along: +1");
  assert.deepEqual([l.currentScope(two), l.currentScope(low)], ["p:bob", "p:bob"], "both live in bob now");
  run("p:cold", 120);
  assert.deepEqual([l.exists(two), l.exists(low)], [false, false], "the whole tree left alice's reach at once: nothing half-moved");
  run("p:bob", 120);
  assert.match(w.mem.remember([`result(action=go, outcome=ok, parent=#${low})`], [], "project"), /^#\d+ new/,
    "whoever holds the tree scores its branch");
  assert.deepEqual(l.path(low), [low, two], "the branch still hangs off its rule, in the same context");
  assert.deepEqual(l.col(`SELECT DISTINCT scope FROM log WHERE id=${low} AND op=0`), ["p:alice", "p:bob"],
    "the log keeps both homes it has had, in order");
  assert.deepEqual(l.check(), [], "the derived tables are still the log's own");
});
