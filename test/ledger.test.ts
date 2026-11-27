// The ledger against the reference: the same script replayed, the same tables derived (§3.5, §3.7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger } from "../src/core/ledger.ts";
import type { Row } from "../src/core/ledger.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const g = JSON.parse(gunzipSync(readFileSync(join(here, "ledger-golden.json.gz"))).toString());

const rows = (db: Ledger["db"], sql: string): unknown[][] =>
  (db.prepare(sql).all() as Row[]).map((r) => Object.values(r));

const open = (): Ledger => {
  const l = new Ledger(":memory:");
  l.project = "p:aaaa";
  l.session = "S1";
  l.now = 100 * DAY;
  return l;
};

test(`the same script replays to the same ids, positions and versions (${g.script.length} steps)`, () => {
  const l = open();
  const applied = (g.script as never[]).map((st) => l.applyOp(st));
  assert.deepEqual(applied, g.applied, "append/index disagree with the reference");
  assert.deepEqual(l.scopes(), g.scopes, "the visible scopes disagree");
});

test("current, cites, fts and the vocabulary agree row for row", () => {
  const l = open();
  for (const st of g.script as never[]) l.applyOp(st);
  assert.deepEqual(rows(l.db, "SELECT * FROM current ORDER BY id"), g.current, "current");
  assert.deepEqual(rows(l.db, "SELECT src, dst FROM cites ORDER BY src, dst"), g.cites, "cites");
  assert.deepEqual(rows(l.db, "SELECT rowid, text FROM fts ORDER BY rowid"), g.fts, "fts");
  assert.deepEqual(rows(l.db, "SELECT term, doc FROM fts_vocab ORDER BY term"), g.vocab, "fts_vocab");
  assert.deepEqual(l.rules().map((r) => [r[0], r[1], r[2], r[3]]), g.rules, "the rules and their encoded conditions");
});

test("a trigger-only edit keeps `since`; a content edit moves it (§2.2)", () => {
  const l = open();
  for (const st of g.script as never[]) l.applyOp(st);
  const cur = new Map(rows(l.db, "SELECT id, since FROM current").map((r) => [Number(r![0]), Number(r![1])]));
  const step5 = g.applied[4] as { pos: number; since: number };
  const step6 = g.applied[5] as { pos: number; since: number };
  assert.equal(step5.since, step5.pos, "the content of #1 changed, so its version is the new pos");
  assert.notEqual(step6.since, step6.pos, "#2 only gained a trigger word: its content version stays");
  assert.equal(cur.get(2), g.current.find((r: unknown[]) => r[0] === 2)?.[1], "and that is what is stored");
});

test("retiring leaves the log and removes the frame from what holds", () => {
  const l = open();
  for (const st of g.script as never[]) l.applyOp(st);
  assert.equal(l.active(4), g.tree.active4);
  assert.equal(l.exists(3), g.tree.exists3);
  assert.equal(l.textOf(4) !== null, true, "the retired frame is still readable in the log");
});

test("the tree, the citations and as_of agree with the reference", () => {
  const l = open();
  for (const st of g.script as never[]) l.applyOp(st);
  assert.deepEqual(l.path(2), g.tree.path2);
  assert.deepEqual(l.children(2), g.tree.children2);
  assert.deepEqual(l.subtree(2), g.tree.subtree2);
  assert.equal(l.height(2), g.tree.height2);
  assert.deepEqual(l.citers([1]), g.tree.citers1);
  assert.equal(l.rootKind(4), g.tree.rootKind4);
  for (const at of g.stateAt as { at: number; holds: Record<string, string> }[]) {
    const got: Record<string, string> = {};
    for (const [id, text] of l.stateAt(at.at)) got[String(id)] = text;
    assert.deepEqual(got, at.holds, `as of pos ${at.at}`);
  }
});

test("the log is append-only, and `op` has a CHECK — with the reason the schema says", () => {
  const l = open();
  for (const st of g.script as never[]) l.applyOp(st);
  const fails = (sql: string, ...a: (string | number)[]): string | null => {
    try {
      l.db.prepare(sql).run(...(a as never[]));
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
  assert.match(fails("UPDATE log SET text=? WHERE pos=1", "rewritten") ?? "", /log is immutable/);
  assert.match(fails("DELETE FROM log WHERE pos=1") ?? "", /log is immutable/);
  assert.match(fails("INSERT INTO log(pos,ms,op,id,hash,text,scope,external,session) VALUES(99,1,3,1,'h','t','g',0,'S1')") ?? "", /op IN \(0,1,2\)/);
  assert.equal(Number((l.db.prepare("SELECT count(*) AS c FROM log").get() as { c: number }).c), g.immutable.stillThere, "a failed write changed nothing");
});

test("check() finds a tampered fts, and rebuild() puts it back from the log", () => {
  const l = open();
  for (const st of g.script as never[]) l.applyOp(st);
  assert.deepEqual(l.check(), g.check, "a healthy file has nothing to report");
  l.db.prepare("UPDATE fts SET text='tampered' WHERE rowid=1").run();
  assert.deepEqual(l.check(), g.checkAfterTamper, "no trigger can guard a virtual table (P0 Q2), so check() does");
  assert.deepEqual(l.rebuild(), g.rebuildReturns, "rebuild returns a clean check");
  assert.deepEqual(rows(l.db, "SELECT * FROM current ORDER BY id"), g.currentAfterRebuild, "everything is rebuildable from the log");
});

test("an occasion is one session and one day; a reaffirmation counts, external evidence does not (§4.2)", () => {
  const l = open();
  for (const st of g.script as never[]) l.applyOp(st);
  assert.deepEqual(l.occasions(1), (g.occasions1 as [string, number][]).map((o) => [o[0], o[1]]));
  assert.equal(l.n(1), g.n1);
  assert.equal(l.trusted(1), g.trusted1);
  assert.equal(l.trusted(8), false, "the frame written from an external source is not trusted");
});
