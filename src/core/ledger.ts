// M1 — the ledger (§3.5, §3.6, §3.7): what holds, what it is, since when, where it hangs.
// Ported from reference/ref104.py; where the two disagree, ref104.py wins.
// The log is the truth and everything else is derived from it, so `check`/`rebuild` are the
// proof: one is a comparison, the other replaces the derived tables with a fold of the log.
import { DatabaseSync } from "node:sqlite";
import { C } from "./config.ts";
import { norm } from "./language.ts";
import { FrameError, contentOf, frameOf, hashOf } from "./frames.ts";
import { citations, decodeConditions, diff, encodeConditions, frameWords, hasTrigger, kindOf, outcomeOf, parentId, periodOf, triggerConditions } from "./terms.ts";
import type { Conditions } from "./terms.ts";
import type { Value } from "./frames.ts";

export const DAY = 86_400_000;
export const VERSION = 2; // the on-disk format: 2 adds the contexts table; a 1 file is migrated on open

/** §3.5 — append-only: triggers forbid UPDATE and DELETE. */
export const LOG_SCHEMA = `
CREATE TABLE IF NOT EXISTS log(pos INTEGER PRIMARY KEY, ms INTEGER NOT NULL, op INTEGER NOT NULL CHECK (op IN (0,1,2)), id INTEGER NOT NULL CHECK (id > 0),
  hash TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '', external INTEGER NOT NULL DEFAULT 0, session TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS log_id ON log(id, pos);
CREATE INDEX IF NOT EXISTS log_hash ON log(hash, pos);
CREATE TRIGGER IF NOT EXISTS log_no_update BEFORE UPDATE ON log BEGIN SELECT RAISE(ABORT,'log is immutable'); END;
CREATE TRIGGER IF NOT EXISTS log_no_delete BEFORE DELETE ON log BEGIN SELECT RAISE(ABORT,'log is immutable'); END;
`;

/** §3.6 — contexts as microtheories. Policy, not memory: no tool of the AI writes it. */
export const CONTEXT_SCHEMA = `
CREATE TABLE IF NOT EXISTS contexts(name TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', sees TEXT NOT NULL DEFAULT 'g', writes TEXT NOT NULL DEFAULT 'g', reads TEXT NOT NULL DEFAULT '');
`;

/** §3.5 — all of it rebuildable from the log. */
export const DERIVED_SCHEMA = `
CREATE TABLE current(id INTEGER PRIMARY KEY, since INTEGER NOT NULL, hash TEXT NOT NULL, rel TEXT NOT NULL, scope TEXT NOT NULL,
  parent INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, outcome TEXT NOT NULL DEFAULT '', starts TEXT, ends TEXT, trigger TEXT NOT NULL DEFAULT '');
CREATE UNIQUE INDEX current_hash ON current(hash);
CREATE INDEX current_rel ON current(rel, scope);
CREATE INDEX current_parent ON current(parent);
CREATE INDEX current_starts ON current(starts);
CREATE TABLE cites(src INTEGER NOT NULL, dst INTEGER NOT NULL, PRIMARY KEY(src, dst));
CREATE INDEX cites_dst ON cites(dst);
-- fts holds framepi's own tokens separated by spaces (§3.3); the text itself is in the log
CREATE VIRTUAL TABLE fts USING fts5(text, tokenize='ascii');
CREATE VIRTUAL TABLE fts_vocab USING fts5vocab(fts, 'row');
`;

export class Unavailable extends Error {}

/** one step of the ledger: op 0 a version, 1 a retirement, 2 a reaffirmation. */
export type Step = { op: 0 | 1 | 2; target: number; scope: string; external: number; text: string };

/** the statements are split where the reference splits them: a `;` followed by a newline */
export function splitStatements(sql: string): string[] {
  return sql.split(";\n").filter((s) => s.trim().length > 0);
}

export type Row = Record<string, string | number | null>;

export class Ledger {
  readonly db: DatabaseSync;
  project = "p:aaaa";
  session = "S1";
  /** set only while reading as another context (§5.5): the marks of a frame of that context lose their bracket. */
  viewer: string | null = null;
  /** the log position a call started at (§6.1: a frame this call wrote is not "already there") */
  p0 = 0;
  /** hashes the model was shown this run: rereading what was shown is not evidence (§4.2) */
  shown: string[] = [];
  /** frames this run saved (C.perRun) */
  saved = 0;
  /** rules already healed this run (§6.1) */
  healed = new Set<number>();
  /** searches that found nothing this run (1.1.1, A9) */
  emptySearches = new Set<string>();
  /** the run learned something: it saved a lesson, a result or a rule (§7.3) */
  learned = false;
  /** the commands of this run, for `literal` (§6.1) */
  commands: string[] = [];
  /** the ids that came by trigger in the last block (§6.6) */
  came: number[] = [];
  /** the day the harness says it is, for the block's head (§5.7) */
  today = "";
  /** the ids the last render printed — what the block the model saw was made of (§5.7) */
  printed: number[] = [];
  now = 100 * DAY;
  /** true while the automatic view asks: what comes back unasked comes only from what the context SEES (§3.6) */
  auto = false;
  /** A13.4: the day of every note shows in a recall answer; the block keeps it only where notes dispute (A13.5) */
  noted = false;
  /** A13.5: the ids shown together that claim the same thing — same relation, same first value */
  disputed = new Set<number>();
  /** A13.6: maintenance tips met during the request, once per note; the harness sends them with the checks */
  tips = new Map<number, string>();
  /** A13 / A11: the ⚠ explanation is said once per request, not once per recall */
  warn = { said: false };
  private scopeCache: { key: string; scopes: string[] } | null = null;

  constructor(path = ":memory:") {
    this.db = new DatabaseSync(path);
    const v = Number((this.db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
    if (v !== 0 && v !== 1 && v !== VERSION) {
      this.db.close();
      // Newer than us means something wrote this file after we were written. Renaming it is
      // a change to the user's memory and needs their word (§7.8, Q15); touching it
      // certainly does. Say which way the mismatch runs, because "version 7" alone reads as
      // "upgrade" when the real event was a downgrade over a live database.
      throw new Unavailable(v > VERSION
        ? `user_version ${v} is newer than this framepi (writes up to ${VERSION}): nothing was read or written. Upgrade framepi, or move the file aside yourself — it is not renamed on its own`
        : `user_version ${v} is older than this framepi (${VERSION}) and is not migrated: nothing was read or written`);
    }
    if (v === 0 && !this.oursOrEmpty()) {
      this.db.close();
      // A file with someone else's tables in it is not an empty framepi database. Creating
      // our tables inside it would be writing into the user's other store, and the two would
      // never be told apart again.
      throw new Unavailable("not a framepi database: it holds tables of its own and no log. Point FRAMEPI_AGENT_DIR somewhere else");
    }
    if (v !== VERSION) {
      // a new file gets the whole schema; a version-1 file only gains the contexts table. One transaction.
      this.db.exec("BEGIN IMMEDIATE");
      try {
        for (const st of splitStatements((v === 0 ? LOG_SCHEMA + DERIVED_SCHEMA : "") + CONTEXT_SCHEMA)) this.db.exec(st);
        this.db.exec(`PRAGMA user_version=${VERSION}`);
        this.db.exec("COMMIT");
      } catch (e) {
        this.db.exec("ROLLBACK");
        throw e;
      }
    }
    // only then (§3.7): readers never block a writer; another session's write waits
    this.db.exec("PRAGMA journal_mode=WAL");
    this.db.exec("PRAGMA busy_timeout=3000");
  }

  /** a file is ours when it holds nothing, or already holds the log; anything else is someone else's store. */
  private oursOrEmpty(): boolean {
    const rows = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
    return rows.length === 0 || rows.some((r) => r.name === "log");
  }

  close(): void {
    this.db.close();
  }

  q1(sql: string, ...a: (string | number)[]): unknown {
    const r = this.db.prepare(sql).get(...(a as never[])) as Record<string, unknown> | undefined;
    return r === undefined ? null : Object.values(r)[0];
  }

  col(sql: string, ...a: (string | number)[]): (string | number)[] {
    return this.db.prepare(sql).all(...(a as never[])).map((r) => Object.values(r)[0] as string | number);
  }

  /** §3.6: the scopes this context sees — itself and, transitively, what it sees. No row: it sees `g`. */
  viewOf(name: string): string[] {
    const out: string[] = [];
    const todo = [name];
    while (todo.length > 0) {
      const x = todo.shift() as string;
      if (out.includes(x)) continue;
      out.push(x);
      const r = this.db.prepare("SELECT sees FROM contexts WHERE name=?").get(x) as { sees: string } | undefined;
      todo.push(...(r ? r.sees.split(" ").filter(Boolean) : x !== "g" ? ["g"] : []));
    }
    return out;
  }

  scopes(): string[] {
    const key = `${this.project}|${this.auto}`;
    if (this.scopeCache?.key !== key) {
      const out = this.viewOf(this.project);
      if (!this.auto) {
        const r = this.db.prepare("SELECT reads FROM contexts WHERE name=?").get(this.project) as { reads: string } | undefined;
        for (const x of (r ? r.reads.split(" ").filter(Boolean) : [])) if (!out.includes(x)) out.push(x);
      }
      this.scopeCache = { key, scopes: out };
    }
    return this.scopeCache.scopes;
  }

  /** the scopes this context may write: itself and those its row names (no row: `g`). */
  writable(): Set<string> {
    const r = this.db.prepare("SELECT writes FROM contexts WHERE name=?").get(this.project) as { writes: string } | undefined;
    return new Set([this.project, ...(r ? r.writes.split(" ").filter(Boolean) : ["g"])]);
  }

  setContext(name: string, label = "", sees: string[] = ["g"], writes: string[] = ["g"], reads: string[] = []): void {
    this.db
      .prepare("INSERT OR REPLACE INTO contexts(name, label, sees, writes, reads) VALUES (?,?,?,?,?)")
      .run(name, label, sees.join(" "), writes.join(" "), reads.join(" "));
    this.scopeCache = null;
  }

  /** what one request knows: the tips it was given, the ⚠ it was already told about, the searches
   * that came back empty. A13.6/A11 put these on the request, so a new one starts clean; the
   * harness (pi) keeps them on its own run object and hands them over in applyRun. */
  startRequest(): void {
    this.healed = new Set();
    this.emptySearches = new Set();
    this.tips = new Map();
    this.warn = { said: false };
  }

  /** A13.4: the day a note got the content it has now — the log knows, the model rarely writes `when` */
  notedDay(i: number): string {
    const ms = this.q1("SELECT ms FROM log WHERE id=? AND op=0 ORDER BY pos DESC LIMIT 1", i);
    return ms === null || ms === undefined ? "" : new Date(Number(ms)).toISOString().slice(0, 10);
  }

  label(sc: string): string {
    if (sc === "g") return "global";
    const r = this.db.prepare("SELECT label FROM contexts WHERE name=?").get(sc) as { label: string } | undefined;
    return r && r.label ? r.label : sc;
  }

  private inList(): string {
    return `(${this.scopes().map(() => "?").join(",")})`;
  }

  // ── the log ────────────────────────────────────────────────────────────────────────────────
  /** op 0 = a version, 1 = a retirement, 2 = a reaffirmation. A new frame's id is its pos, fixed for life. */
  append(op: 0 | 1 | 2, id: number, hash: string, text: string, scope: string, external: number): { pos: number; id: number } {
    const pos = Number(this.q1("SELECT coalesce(max(pos),0) FROM log") ?? 0) + 1;
    const real = id || pos;
    this.db
      .prepare("INSERT INTO log(pos,ms,op,id,hash,text,scope,external,session) VALUES(?,?,?,?,?,?,?,?,?)")
      .run(pos, this.now, op, real, hash, text, scope, external, this.session);
    return { pos, id: real };
  }

  /** one row of `current`, its `fts` line and its citations — the only writer of the derived tables. */
  indexFrame(id: number, since: number, hash: string, fr: Value, scope: string): void {
    this.unindex(id);
    const per = periodOf(fr);
    const relName = fr[0] === "frame" ? fr[1] : "";
    this.db
      .prepare("INSERT INTO current VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .run(
        id, since, hash, norm(relName), scope, parentId(fr), kindOf(fr), outcomeOf(fr),
        per ? per[0] : null, per ? per[1] : null,
        hasTrigger(fr) ? encodeConditions(triggerConditions(fr)) : ""
      );
    this.db.prepare("INSERT INTO fts(rowid, text) VALUES(?,?)").run(id, frameWords(fr).join(" "));
    for (const dst of citations(fr)) this.db.prepare("INSERT OR IGNORE INTO cites VALUES(?,?)").run(id, dst);
  }

  unindex(id: number): void {
    for (const sql of ["DELETE FROM current WHERE id=?", "DELETE FROM fts WHERE rowid=?", "DELETE FROM cites WHERE src=?"]) {
      this.db.prepare(sql).run(id);
    }
  }

  // ── what holds now ─────────────────────────────────────────────────────────────────────────
  exists(i: number): boolean {
    // where a frame is is where its latest version says it is (§3.6). The row that created
    // it keeps the story; it is not the address.
    const scope = this.scopeOf(i);
    return scope !== null && this.scopes().includes(scope);
  }

  active(i: number): boolean {
    return this.db.prepare(`SELECT 1 AS one FROM current WHERE id=? AND scope IN ${this.inList()}`).get(i, ...(this.scopes() as never[])) !== undefined;
  }

  /** the current (or last) version of a frame's text. */
  textOf(i: number): string | null {
    return (this.q1("SELECT text FROM log WHERE id=? AND op=0 ORDER BY pos DESC LIMIT 1", i) as string | null) ?? null;
  }

  currentHash(i: number): string | null {
    return (this.q1("SELECT hash FROM current WHERE id=?", i) as string | null) ?? null;
  }

  scopeOf(i: number): string | null {
    return (this.q1("SELECT scope FROM log WHERE id=? AND op=0 ORDER BY pos DESC LIMIT 1", i) as string | null) ?? null;
  }

  /**
   * does the version that holds now come from outside content? (the log row that began this version)
   * For the tests. What reads memory from outside reads the log's `external` column, as framebench
   * does; this is not a surface to build on.
   */
  externalNow(i: number): number {
    return Number(this.q1("SELECT external FROM log WHERE pos=(SELECT since FROM current WHERE id=?)", i) ?? 0);
  }

  /** the scope a frame holds now (not the scope of the log row at position `i`, which is `scopeOf`) */
  currentScope(i: number): string | null {
    return (this.q1("SELECT scope FROM current WHERE id=?", i) as string | null) ?? null;
  }

  sinceOf(i: number): number {
    return Number(this.q1("SELECT since FROM current WHERE id=?", i) ?? 0);
  }

  parent(i: number): number {
    return Number(this.q1("SELECT parent FROM current WHERE id=?", i) ?? 0);
  }

  /** [i, parent, …, root] */
  path(i: number): number[] {
    const out: number[] = [];
    let cur = i;
    while (cur) {
      out.push(cur);
      cur = this.parent(cur);
    }
    return out;
  }

  children(i: number): number[] {
    return this.col("SELECT id FROM current WHERE parent=? ORDER BY id", i).map(Number);
  }

  subtree(i: number): number[] {
    return this.col("WITH RECURSIVE t(n) AS (SELECT ? UNION SELECT a.id FROM current a JOIN t ON a.parent=t.n) SELECT n FROM t ORDER BY n", i).map(Number);
  }

  height(i: number): number {
    return 1 + Math.max(0, ...this.children(i).map((c) => this.height(c)));
  }

  citers(ids: number[]): number[] {
    if (ids.length === 0) return [];
    const q = ids.map(() => "?").join(",");
    return (this.col(
      `SELECT DISTINCT e.src FROM cites e JOIN current a ON a.id=e.src WHERE e.dst IN (${q}) AND a.scope IN ${this.inList()} ORDER BY e.src`,
      ...ids, ...this.scopes()
    ) as number[]).map(Number).filter((d) => !ids.includes(d));
  }

  /** a frame shown as a try of a rule, never as a frame of the tree. */
  isResult(i: number): boolean {
    return this.db.prepare(`SELECT 1 AS one FROM current WHERE id=? AND parent<>0 AND kind='experience'`).get(i) !== undefined;
  }

  rootKind(i: number): string | null {
    const root = this.path(i).at(-1) as number;
    return (this.q1("SELECT kind FROM current WHERE id=?", root) as string | null) ?? null;
  }

  /** the memory as it was at log position P: op 0 sets, op 1 removes, op 2 changes nothing. */
  stateAt(P: number): Map<number, string> {
    const at = new Map<number, string>();
    const rows = this.db
      .prepare(`SELECT op, id, text FROM log WHERE pos<=? AND scope IN ${this.inList()} ORDER BY pos`)
      .all(P, ...(this.scopes() as never[])) as { op: number; id: number; text: string }[];
    for (const r of rows) {
      if (r.op === 0) at.set(r.id, r.text);
      else if (r.op === 1) at.delete(r.id);
    }
    return at;
  }

  // ── one write ──────────────────────────────────────────────────────────────────────────────
  /**
   * One write of the ledger: append and re-index. A trigger-only edit keeps `since`, because
   * `×N` and the score count the *content* version (§2.2). One transaction, one queue (§3.7).
   * For the tests, which write a step by hand; saving goes through `Memory`, which chooses what to
   * write. Not a surface to build on.
   */
  applyOp(step: Step): { pos: number; id: number; since?: number; hash?: string } {
    const { op, target, scope, external, text } = step;
    if (op === 2) {
      const r = this.append(2, target, this.currentHash(target) ?? "", text, scope, external);
      return r;
    }
    if (op === 1) {
      const r = this.append(1, target, this.currentHash(target) ?? "", this.textOf(target) ?? "", scope, 0);
      this.unindex(target);
      return r;
    }
    const fr = frameOf(text);
    const hash = hashOf(scope, fr);
    if (target) {
      const alive = this.active(target);
      const before = this.textOf(target);
      const same = alive && before !== null && contentOf(frameOf(before)) === contentOf(fr);
      const r = this.append(0, target, hash, text, scope, external);
      const since = same ? this.sinceOf(target) : r.pos;
      this.indexFrame(r.id, since, hash, fr, scope);
      return { ...r, since, hash };
    }
    const r = this.append(0, 0, hash, text, scope, external);
    this.indexFrame(r.id, r.pos, hash, fr, scope);
    return { ...r, since: r.pos, hash };
  }

  /** rows that count as evidence for what the frame says: not external, since the content version (§4.2). */
  evidenceRows(i: number): { session: string; ms: number }[] {
    return this.db
      .prepare("SELECT l.session AS session, l.ms AS ms FROM log l JOIN current a ON a.id=l.id WHERE l.id=? AND l.op IN (0,2) AND l.external=0 AND l.pos>=a.since")
      .all(i) as { session: string; ms: number }[];
  }

  /** one occasion = one session, one day. Repeating it in a day does not make it more true. */
  occasions(i: number): [string, number][] {
    const seen = new Set<string>();
    const out: [string, number][] = [];
    for (const r of this.evidenceRows(i)) {
      const key = `${r.session}|${Math.floor(r.ms / DAY)}`;
      if (!seen.has(key)) { seen.add(key); out.push([r.session, Math.floor(r.ms / DAY)]); }
    }
    return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
  }

  n(i: number): number {
    return this.occasions(i).length;
  }

  trusted(i: number): boolean {
    return this.active(i) && this.n(i) >= 1;
  }

  lastSeen(i: number): number | null {
    return this.evidenceRows(i).reduce((m, r) => (m === null || r.ms > m ? r.ms : m), null as number | null);
  }

  // ── check / rebuild ────────────────────────────────────────────────────────────────────────
  /** the derived tables as sorted text, so a difference is visible without a diff tool. */
  derived(): string[][] {
    const grab = (cols: string, table: string) =>
      (this.db.prepare(`SELECT ${cols} FROM ${table}`).all() as Row[]).map((r) => JSON.stringify(Object.values(r))).sort();
    return [grab("*", "current"), grab("*", "cites"), grab("rowid, text", "fts")];
  }

  /** fold the log and index what it says. A trigger-only edit keeps `since`: the content version is what `×N` counts. */
  rebuildDerived(): void {
    for (const t of ["current", "cites", "fts"]) this.db.exec(`DELETE FROM ${t}`);
    const cur = new Map<number, { since: number; hash: string; fr: Value; text: string; scope: string }>();
    const rows = this.db.prepare("SELECT pos, op, id, hash, text, scope FROM log WHERE op IN (0,1) ORDER BY pos").all() as
      { pos: number; op: number; id: number; hash: string; text: string; scope: string }[];
    for (const r of rows) {
      if (r.op === 1) {
        cur.delete(r.id);
        continue;
      }
      let fr: Value;
      try {
        fr = frameOf(r.text);
      } catch (e) {
        if (e instanceof FrameError) {
          cur.delete(r.id); // unreadable text stays only in the log
          continue;
        }
        throw e;
      }
      // a trigger-only edit keeps `since`: what ×N counts is the content version, not the trigger (§2.2)
      const prev = cur.get(r.id);
      cur.set(r.id, {
        since: prev !== undefined && contentOf(prev.fr) === contentOf(fr) ? prev.since : r.pos,
        hash: r.hash, fr, text: r.text, scope: r.scope,
      });
    }
    for (const [id, v] of cur) this.indexFrame(id, v.since, v.hash, v.fr, v.scope);
  }

  /** rebuild in a savepoint and compare: an empty list means the derived tables are the log's own. */
  check(): string[] {
    const names = ["current", "cites", "fts"] as const;
    const before = this.derived();
    this.db.exec("SAVEPOINT chk");
    this.rebuildDerived();
    const after = this.derived();
    this.db.exec("ROLLBACK TO chk");
    this.db.exec("RELEASE chk");
    return names.filter((_, n) => JSON.stringify(before[n]) !== JSON.stringify(after[n]));
  }

  rebuild(): string[] {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.rebuildDerived();
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    return this.check();
  }

  /** §3.6, the harness or the user only: a frame and its branch go to another context — same ids, same
   * text, the log keeps where they were. A frame that already exists there stops the whole move. */
  move(i: number, scope: string): string {
    if (!this.active(i)) return `#${i} is not active here`;
    // a tree lives in one context (§3.6): it goes whole or not at all. Moving a branch on its
    // own leaves the parent behind and one tree answers to two contexts.
    const root = this.path(i).at(-1) as number;
    if (root !== i) return `#${i} hangs under #${root}: move #${root}, the tree goes whole`;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const x of this.subtree(i)) {
        const t = this.textOf(x) as string;
        const fr = frameOf(t);
        const h = hashOf(scope, fr);
        if (this.q1("SELECT id FROM current WHERE hash=? AND id<>?", h, x)) throw new FrameError(`#${x} already exists there`);
        const since = this.sinceOf(x); // the same content: the same version
        this.unindex(x);
        this.append(0, x, h, t, scope, 0);
        this.indexFrame(x, since, h, fr, scope);
      }
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      return `move failed: ${e instanceof Error ? e.message : String(e)}`;
    }
    return `#${i} moved to ${this.label(scope)} (+${this.subtree(i).length - 1} in the branch)`;
  }

  editedPaths(rel: string, limit = C.editedMax): Set<string> {
    const sc = this.scopes();
    const out = new Set<string>();
    const ids = (this.col(
      `SELECT a.id FROM current a WHERE a.rel=? AND a.scope IN (${sc.map(() => "?").join(",")})` +
      " AND (SELECT count(*) FROM log l WHERE l.id=a.id AND l.op=0) > 1 ORDER BY a.id DESC LIMIT ?",
      rel, ...sc, limit
    ) as number[]).map(Number);
    for (const i of ids) {
      const t = this.db.prepare("SELECT text FROM log WHERE id=? AND op=0 ORDER BY pos DESC LIMIT 2").all(i) as { text: string }[];
      if (t.length < 2) continue;
      const d = diff(frameOf(t[0]!.text), frameOf(t[1]!.text));
      if (d.length === 1) out.add(d[0] as string);
    }
    return out;
  }

  rules(): [number, Conditions, string, number][] {
    return (this.db.prepare("SELECT id, trigger, scope, parent FROM current WHERE kind='rule' ORDER BY id").all() as
      { id: number; trigger: string; scope: string; parent: number }[]).map(
      (r) => [r.id, r.trigger.length > 0 ? decodeConditions(r.trigger) : [], r.scope, r.parent]
    );
  }

  trustedPath(i: number): boolean {
    return this.path(i).every((x) => this.trusted(x));
  }

  /**
   * Frames of a kind in the visible scopes, newest first. The reference caps this with the config
   * value `candidates`; the number belongs to the gate's config table, so it is a parameter here.
   */
  loose(kind: string, rel: string, limit = 50): number[] {
    // os scopes entram PRIMEIRO: `scope IN (?)` é o primeiro lugar-comum do SQL, e liga-lo ao
    // `kind` deixava o `limit` por ligar — um save cujo único valor é um número (note(says=2),
    // x(a=1)) rebentava aqui com "datatype mismatch" e a chamada inteira falhava.
    const sc = this.scopes();
    return (this.col(
      `SELECT id FROM current WHERE scope IN ${this.inList()} AND parent=0 AND kind=? AND rel=? ORDER BY id DESC LIMIT ?`,
      ...(sc as never[]), ...([kind, rel, limit] as never[])
    ) as number[]).map(Number);
  }
}
