// The paths neither the suite nor the gold used to touch.
//
// Each test here comes from a line the coverage report (docs/golden.md, R4) said had never run.
// The coverage gate passed without them. What they pin are the places where the code chooses not
// to blow up — which is exactly where a later cleanup is most likely to change behaviour.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Ledger, Unavailable, VERSION } from "../src/core/ledger.ts";
import { C } from "../src/core/config.ts";
import { withoutParent, withParent } from "../src/core/terms.ts";
import { trailOf } from "../src/pi/entries.ts";
import { applyStep, bareMemory } from "./support.ts";

// 1. §7.8 — a file written by a newer framepi. Refusing is not enough: the message has to say
// which way the mismatch runs, because "version 7" reads as "upgrade" when what happened was a
// downgrade over a live memory.
test("a ledger from a newer framepi is refused, and says which way the mismatch runs", () => {
  const file = join(mkdtempSync(join(tmpdir(), "framepi-ver-")), "memory.sqlite");
  new DatabaseSync(file).exec(`PRAGMA user_version = ${VERSION + 5}`);
  assert.throws(
    () => new Ledger(file),
    (e: unknown) =>
      e instanceof Unavailable &&
      /newer than this framepi/.test(e.message) &&
      /nothing was read or written/.test(e.message) &&
      /not renamed on its own/.test(e.message),
    "nem lido, nem escrito, nem movido",
  );
  // The other side of the same ternary — "older than this framepi and is not migrated" — is
  // unreachable while VERSION = 2: 0 is empty, 1 is migrated, 2 is us. It stays written for the
  // day there is a format 3 and the 1→2 migration stops existing.
});

// 2. §3.5 — the log is the truth and `current` is folded out of it. A text that can no longer be
// read (a frame that arrived by another door, or from another hand) stays in the log and leaves
// the derived tables: we do not invent a frame out of text we cannot read.
test("a log row whose text cannot be read stays in the log and leaves the derived tables", () => {
  const l = new Ledger(":memory:");
  const r = applyStep(l, { op: 0, target: 0, scope: "g", external: 0, text: "lives_in(who=Ana, where=Porto)" });
  l.db
    .prepare("INSERT INTO log (pos, ms, op, id, hash, text, scope, external, session) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(r.pos + 1, 1, 0, r.id, "x", "lives_in(who=", "g", 0, "S1");
  l.rebuildDerived();
  assert.equal(l.rootKind(r.id), null, "unreadable text does not reach `current`");
  assert.equal(
    (l.db.prepare("SELECT count(*) AS c FROM log WHERE text = 'lives_in(who='").get() as { c: number }).c,
    1,
    "but it stays in the log: the log is immutable",
  );
});

// 3. The text of a frame nobody can read is not rewritten: `without_parent`/`with_parent` give it
// back byte for byte, because dropping its `parent=` would be writing over a row we do not
// understand.
test("without_parent and with_parent leave unreadable text alone", () => {
  for (const bad of ["lives_in(who=Ana", 'lives_in(who="Ana, where=)', "frame(=)", "("]) {
    assert.equal(withoutParent(bad), bad, `without parent: ${bad}`);
    assert.equal(withParent(bad, 3), bad, `with parent: ${bad}`);
  }
});

// 4. §6 — one call may not retire the whole world: what passes the per-call ceiling is said, not
// done.
test("more retire than one call may take: the rest is named and ignored", () => {
  const w = bareMemory();
  const ids: number[] = [];
  // one call does not save more than its own ceiling, so the frames come in two rounds: what is
  // being measured here is the `retire` of a single call, not the saves.
  while (ids.length < C.perCall + 2) {
    const saved = w.mem.remember(
      Array.from({ length: C.perCall }, (_u, k) => `lives_in(who=Pessoa${ids.length + k}, where=Riga)`),
      [],
      "g",
    );
    ids.push(...[...saved.matchAll(/#(\d+)/g)].map((m) => Number(m[1])));
  }
  const out = w.mem.remember([], ids, "g");
  assert.match(out, new RegExp(`ignored \\(at most ${C.perCall} per call\\): retire #?\\d+`), out);
});

// 5. A frame that cannot be read is not saved, and the reply says which one and why — not "nothing
// was saved".
test("a frame that cannot be parsed is not saved, and the reply says which one", () => {
  const w = bareMemory();
  const out = w.mem.remember(["lives_in(who=Ana", "lives_in(who=Beto, where=Viseu)"], [], "g");
  assert.match(out, /frame 1 not saved: missing '\)'/, out);
  assert.match(out, /#1 new/, "what can be read enters, with the number left over by what did not");
  assert.equal(w.l.active(2), false, "and the unreadable one takes no id of its own: #1 is the second in the list");
});

// 6. A compaction entry in Pi is neither text nor message: it is where a context begins, and it
// says what was kept.
test("a compaction entry is told as a compaction, with what it kept", () => {
  const entries = [
    { id: "e1", type: "message", message: { role: "user", content: "antes" } },
    { id: "e2", type: "compaction", firstKeptEntryId: "e1", summary: "…" },
  ] as never[];
  const trail = trailOf(entries);
  assert.deepEqual(
    trail.filter((e) => e.type === "compaction"),
    [{ id: "e2", type: "compaction", kept: "e1" }],
  );
});
