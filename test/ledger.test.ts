// The ledger against the reference: the same script replayed, the same tables derived (§3.5, §3.7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DAY, Ledger } from "../src/core/ledger.ts";
import type { Row } from "../src/core/ledger.ts";
import { applyStep } from "./support.ts";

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
  const applied = (g.script as never[]).map((st) => applyStep(l, st));
  assert.deepEqual(applied, g.applied, "append/index disagree with the reference");
  assert.deepEqual(l.scopes(), g.scopes, "the visible scopes disagree");
});

test("current, cites, fts and the vocabulary agree row for row", () => {
  const l = open();
  for (const st of g.script as never[]) applyStep(l, st);
  assert.deepEqual(rows(l.db, "SELECT * FROM current ORDER BY id"), g.current, "current");
  assert.deepEqual(rows(l.db, "SELECT src, dst FROM cites ORDER BY src, dst"), g.cites, "cites");
  assert.deepEqual(rows(l.db, "SELECT rowid, text FROM fts ORDER BY rowid"), g.fts, "fts");
  assert.deepEqual(rows(l.db, "SELECT term, doc FROM fts_vocab ORDER BY term"), g.vocab, "fts_vocab");
  assert.deepEqual(l.rules().map((r) => [r[0], r[1], r[2], r[3]]), g.rules, "the rules and their encoded conditions");
});

test("a trigger-only edit keeps `since`; a content edit moves it (§2.2)", () => {
  const l = open();
  for (const st of g.script as never[]) applyStep(l, st);
  const cur = new Map(rows(l.db, "SELECT id, since FROM current").map((r) => [Number(r![0]), Number(r![1])]));
  const step5 = g.applied[4] as { pos: number; since: number };
  const step6 = g.applied[5] as { pos: number; since: number };
  assert.equal(step5.since, step5.pos, "the content of #1 changed, so its version is the new pos");
  assert.notEqual(step6.since, step6.pos, "#2 only gained a trigger word: its content version stays");
  assert.equal(cur.get(2), g.current.find((r: unknown[]) => r[0] === 2)?.[1], "and that is what is stored");
});

test("retiring leaves the log and removes the frame from what holds", () => {
  const l = open();
  for (const st of g.script as never[]) applyStep(l, st);
  assert.equal(l.active(4), g.tree.active4);
  assert.equal(l.exists(3), g.tree.exists3);
  assert.equal(l.textOf(4) !== null, true, "the retired frame is still readable in the log");
});

test("the tree, the citations and as_of agree with the reference", () => {
  const l = open();
  for (const st of g.script as never[]) applyStep(l, st);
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
  for (const st of g.script as never[]) applyStep(l, st);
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
  for (const st of g.script as never[]) applyStep(l, st);
  assert.deepEqual(l.check(), g.check, "a healthy file has nothing to report");
  l.db.prepare("UPDATE fts SET text='tampered' WHERE rowid=1").run();
  assert.deepEqual(l.check(), g.checkAfterTamper, "no trigger can guard a virtual table (P0 Q2), so check() does");
  assert.deepEqual(l.rebuild(), g.rebuildReturns, "rebuild returns a clean check");
  assert.deepEqual(rows(l.db, "SELECT * FROM current ORDER BY id"), g.currentAfterRebuild, "everything is rebuildable from the log");
});

test("an occasion is one session and one day; a reaffirmation counts, external evidence does not (§4.2)", () => {
  const l = open();
  for (const st of g.script as never[]) applyStep(l, st);
  assert.deepEqual(l.occasions(1), (g.occasions1 as [string, number][]).map((o) => [o[0], o[1]]));
  assert.equal(l.n(1), g.n1);
  assert.equal(l.trusted(1), g.trusted1);
  assert.equal(l.trusted(8), false, "the frame written from an external source is not trusted");
});

// Opening a file that is not ours (§7.8, Q15): renamed only with the user's word, and
// never written into. A downgrade over a live database and an unrelated SQLite file that
// happens to sit where the memory was asked for are the two ways this goes wrong.
test("a database from a newer framepi is left exactly as it is, and says which way the mismatch runs", () => {
  const dir = mkdtempSync(join(tmpdir(), "fpver-"));
  const path = join(dir, "framepi.sqlite");
  const mine = new Ledger(path);
  mine.close();
  const raw = new DatabaseSync(path);
  raw.exec("INSERT INTO log(pos, ms, op, id, hash, text, scope, external, session) VALUES(1, 1, 0, 1, 'h', 'went(who=Ana)', 'g', 0, 'S1')");
  raw.exec("PRAGMA user_version=9");
  raw.close();

  assert.throws(() => new Ledger(path), /newer than this framepi/, "a newer file is not opened, not migrated, not renamed");
  const after = new DatabaseSync(path);
  assert.equal((after.prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 9, "the version is untouched");
  assert.equal((after.prepare("SELECT count(*) AS n FROM log").get() as { n: number }).n, 1, "the frames are untouched");
  after.close();
});

test("a sqlite file that is someone else's is refused, and keeps its own tables", () => {
  const dir = mkdtempSync(join(tmpdir(), "fpforeign-"));
  const path = join(dir, "framepi.sqlite");
  const foreign = new DatabaseSync(path);
  foreign.exec("CREATE TABLE invoices (id INTEGER PRIMARY KEY, total REAL)");
  foreign.exec("INSERT INTO invoices(total) VALUES(42.5)");
  foreign.close();

  assert.throws(() => new Ledger(path), /not a framepi database/, "our schema does not go into a foreign file");
  const after = new DatabaseSync(path);
  const names = (after.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name);
  assert.deepEqual(names, ["invoices"], "no framepi table was added");
  assert.equal((after.prepare("SELECT total FROM invoices").get() as { total: number }).total, 42.5);
  after.close();
});

test("a file with the log and no user_version is ours and migrates; an empty file is ours", () => {
  const dir = mkdtempSync(join(tmpdir(), "fpold-"));
  const fresh = join(dir, "fresh.sqlite");
  new Ledger(fresh).close();
  assert.equal((new DatabaseSync(fresh).prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 2);

  const legacy = join(dir, "legacy.sqlite");
  const old = new DatabaseSync(legacy);
  old.exec("CREATE TABLE log (pos INTEGER PRIMARY KEY, ms INTEGER NOT NULL, op INTEGER NOT NULL, id INTEGER NOT NULL, hash TEXT, text TEXT, scope TEXT, external INTEGER, session TEXT)");
  old.exec("INSERT INTO log(pos, ms, op, id, hash, text, scope, external, session) VALUES(1, 1, 0, 1, 'h', 'went(who=Ana)', 'g', 0, 'S1')");
  old.close();

  const l = new Ledger(legacy);
  assert.equal(l.n(1) >= 0, true, "the old file opens as ours");
  assert.equal((l.db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 2, "and is versioned");
  assert.ok(l.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='contexts'").get(), "the contexts table arrived");
  l.close();
});
