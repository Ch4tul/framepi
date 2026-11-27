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

// §3.6 says a tree lives in one context. The reference does not enforce it: a move takes
// the active branch with it and leaves a retired descendant behind, and a bring-back
// returns to the frame's scope of birth. The port keeps the reference's behaviour (the
// rule is that ref104 wins) and this test pins what that costs, so the gap is a recorded
// fact with a number attached rather than a rumour. docs/FINDINGS.md has the argument.
test("a moved rule can keep a branch in the context it left — and that misplaces the score", () => {
  const w = builtMemory();
  const l = w.l;
  l.setContext("p:two", "dois", ["g"], ["p:two"]);
  l.setContext("p:test", "teste", ["g", "p:test"], ["p:test", "g", "p:two"]);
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
  assert.equal(w.mem.remember([], [`#${branch}`], "project"), g2.retire, "the branch is retired: a move will not carry it");
  assert.equal(l.move(root, "p:bob"), g2.move, "the rule moves — and the retired branch is not +1");
  assert.deepEqual([root, l.currentScope(root), branch, l.currentScope(branch)], g2.scope_after_move, "the branch is simply gone from current");

  run("p:alice", 116);
  assert.equal(w.mem.remember([`#${branch}: branch(parent=#${root}, trigger=[weekends, late], then="b")`], [], "project"), g2.bring_back,
    "the bring-back is accepted");
  assert.deepEqual([root, l.currentScope(root), branch, l.currentScope(branch)], g2.scopes,
    "and lands in its scope of birth, so the tree now straddles two contexts");
  assert.equal(l.scopeOf(branch), g2.split_of, "the scope a bring-back returns to is the log row that created the frame");
  assert.deepEqual(l.path(branch), g2.path, "it still hangs off the rule that lives elsewhere");
  assert.equal(l.trustedPath(branch), g2.trusted_path, "and trust crosses the context boundary along the path");

  run("p:bob", 117);
  assert.equal(w.mem.remember([`result(action=go, outcome=ok, parent=#${branch})`], [], "project"), g2.owner_scores_branch,
    "the context that OWNS the rule cannot score its own branch: it is in alice");
  run("p:alice", 117);
  assert.equal(w.mem.remember([`result(action=go, outcome=ok, parent=#${root})`], [], "project"), g2.other_scores_root,
    "and the context that LOST the rule can score it: evidence enters from the wrong side");

  run("p:bob", 118);
  w.gate.user = "the deploy on staging broke";
  assert.equal(w.rec.recall("deploy staging", "", "", ""), g2.bob_sees, "bob reads a score alice wrote, and a (+k below) that counts alice's frames");
  assert.deepEqual(l.subtree(root), g2.bob_tree, "the tree, as bob walks it, includes frames he cannot write");
});
