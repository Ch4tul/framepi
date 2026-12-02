// The guarantee fuzz (spec §4.4, TP29 of the reference): random calls, fixed seeds, and the hard
// guarantees checked after every one. If a seed fails here, the log or the trust boundary is wrong.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY, Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";
import { FrameError, frameOf, hashOf } from "../src/core/frames.ts";
import type { Row } from "../src/core/ledger.ts";
import type { Value } from "../src/core/frames.ts";
import { frameTokens } from "../src/core/terms.ts";

const rng = (seed: number): (() => number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const WORLD = "p:fuzz";
const HIDDEN = "p:hide";
const RELS = ["note", "fact", "task", "went", "person", "system", "choice", "device"];
const ROLES = ["says", "who", "where", "due", "about", "with", "of", "is"];
const VALUES = ["slow", "the index", "staging-7", "ana", "porto", "3", "2026-03-07", "deploy", "cache cold", "a, b", "lag timeout"];
const TRIGGERS = ["slow", "lag", "timeout", "deploy", "index", "cache", "disk", "full", "compose", "reboot", "tiles", "overflow"];
const USERS = ["", "the deploy failed on staging", "make it slow again", "the disk is full", "reboot the node", "who said that", "what is the cache size"];
const COMMANDS = ["npm test", "docker compose up -d", "curl https://example.com/api", "git push", "rm -rf ./build", "journalctl -u api"];

type World = { l: Ledger; gate: Gate; mem: Memory; rec: Recall };

function fresh(): World {
  const l = new Ledger(":memory:");
  l.setContext(WORLD, "fuzz", ["g"], [WORLD, "g"]);
  l.setContext(HIDDEN, "escondido", ["g"], [HIDDEN]);
  const index = new Index(l);          // one Index for the whole world: the morphology is learned once (§3.4)
  const view = new View(l, index);
  const gate = new Gate(l);
  const mem = new Memory(l, gate, index);
  const rec = new Recall(l, index, gate, view);
  mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
  return { l, gate, mem, rec };
}

const pick = <T,>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length)] as T;

function frame(r: () => number, ids: number[], parentOk: boolean): string {
  const bad = r() < 0.06; // a malformed frame must be refused, not swallowed
  if (bad) return pick(r, ["note(says=", "fact(a=,)", "=x", "note(says=\"unclosed", "", "   "]);
  const kind = pick(r, ["fact", "fact", "fact", "task", "note", "went", "rule", "branch", "result", "alias"]);
  const parts: string[] = [];
  if (kind === "rule") {
    const n = 1 + Math.floor(r() * 3);
    parts.push(`trigger=[${Array.from({ length: n }, () => pick(r, TRIGGERS)).join(", ")}]`);
    parts.push(`steps="1) ${pick(r, ["check the index", "re-run with EXPLAIN", "widen the panel"])}"`);
  } else if (kind === "branch") {
    if (ids.length === 0) return `note(says="${pick(r, VALUES)}")`;
    parts.push(`parent=#${pick(r, ids)}`);
    if (r() < 0.6) parts.push(`trigger=[${pick(r, TRIGGERS)}]`);
    parts.push(`then="${pick(r, ["skip the cache", "use the other node"])}"`);
  } else if (kind === "result") {
    parts.push(`action=${pick(r, ["check", "run", "retry", "push"])}`);
    parts.push(`outcome=${r() < 0.5 ? "ok" : "fail"}`);
    if (ids.length > 0 && parentOk) parts.push(`parent=#${pick(r, ids)}`);
    if (r() < 0.4) parts.push(`signal="${pick(r, ["it was the port", "still slow"])}"`);
  } else if (kind === "alias") {
    if (ids.length === 0) return `note(says="${pick(r, VALUES)}")`;
    parts.push(`parent=#${pick(r, ids)}`, `names=[${pick(r, TRIGGERS)}, ${pick(r, TRIGGERS)}]`);
  } else {
    const n = 1 + Math.floor(r() * 3);
    const roles = [...ROLES].sort(() => r() - 0.5).slice(0, n);
    for (const role of roles) {
      const v = pick(r, VALUES);
      parts.push(`${role}=${v.includes(" ") || v.includes(",") ? `"${v}"` : v}`);
    }
    void n;
    if (kind === "task") parts.push(`outcome=${r() < 0.5 ? "ok" : "fail"}`);
    if (kind === "went") parts.push(`when=${pick(r, ["2026-03-07", "2026-05", "Tuesdays"])}`);
    if (kind === "note" && r() < 0.3) parts.push(`based_on=[#${pick(r, ids.length > 0 ? ids : [0])}]`);
    if (r() < 0.15) parts.push(`?${pick(r, ["name", "host", "day"])}`);
  }
  return `${pick(r, [RELS, [kind]])}(${parts.join(", ")})`;
}

const rendered = (text: string): number[] =>
  [...text.matchAll(/^\s*(?:↳\s+)?#([1-9][0-9]*)\s/gm)].map((m) => Number(m[1]));
const mentioned = (text: string): number[] => [...text.matchAll(/#([1-9][0-9]*)/g)].map((m) => Number(m[1]));

test("the hard guarantees hold through 600 random calls in each of four seeds", () => {
  for (const seed of [1, 7, 99, 2024]) {
    const r = rng(seed);
    const w = fresh();
    const l = w.l;
    let logRows: Row[] = [];
    const moved = new Set<number>();
    let movedOnce = false;
    const gaps = new Set<number>();
    // how many frames actually landed under a parent: without this the loop above can pass by
    // writing nothing, which is what a broken scope choice looks like from the inside
    let bornUnderAParent = 0;
    const splitSeen = new Set<number>();
    let day = 10;
    for (let step = 0; step < 600; step++) {
      day += r() < 0.3 ? 1 : 0;
      l.now = day * DAY;
      l.today = "";
      const tainted = r() < 0.25;
      l.project = r() < 0.15 ? HIDDEN : WORLD;
      l.session = `S${Math.floor(r() * 3)}`;
      l.commands = Array.from({ length: Math.floor(r() * 3) }, () => pick(r, COMMANDS));
      l.shown = [];
      w.gate.user = pick(r, USERS);
      w.gate.tainted = tainted;
      w.gate.direct = !tainted;
      const ids = (l.db.prepare("SELECT id FROM current ORDER BY id").all() as { id: number }[]).map((x) => x.id);
      const seen = new Set(ids);
      const wasTrusted = new Map<number, boolean>();
      if (tainted) for (const id of ids) wasTrusted.set(id, l.trusted(id));
      const visible = new Set(l.scopes());
      const kind = r();
      let reply = "";
      let policy = false; // `move` is the harness or the user, never a tool of the model (§3.6)
      if (kind < 0.5) {
        const frames: string[] = [];
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) frames.push(frame(r, ids, true));
        const scope = pick(r, ["project", "project", "g", WORLD, HIDDEN, [WORLD, "g"]]);
        reply = w.mem.remember(frames, [], scope as string);
        void HIDDEN;
      } else if (kind < 0.62 && ids.length > 0) {
        const target = pick(r, ids);
        const before = l.currentHash(target);
        const wasTrusted = l.trusted(target);
        const text = frame(r, ids, false);
        reply = w.mem.remember([`#${target}: ${text}`], [], "project");
        const refused = reply.includes("edit refused") || reply.includes("not saved") || reply.includes("does not exist");
        if (before !== null && wasTrusted && tainted && !refused) {
          const fr = (() => {
            try {
              return frameOf(text);
            } catch {
              return null;
            }
          })();
          assert.ok(before !== null && (l.currentHash(target) !== before || !w.gate.saidByUser(fr ?? (["frame", "note", []] as unknown as Value))),
            `seed ${seed} step ${step}: outside content changed trusted memory (#${target}) without the user's word`);
        }
      } else if (kind < 0.7 && ids.length > 0) {
        const target = pick(r, ids);
        const form = pick(r, [`#${target}`, `${target}`, String(target)]);
        reply = w.mem.remember([], [form], "project");
      } else if (kind < 0.74 && ids.length > 1) {
        const mv = pick(r, ids);
        for (const x of l.subtree(mv)) moved.add(x);   // what a move would carry: the ACTIVE branch only
        reply = l.move(mv, pick(r, ["g", WORLD, HIDDEN]));
        policy = true;
        movedOnce = true;
      } else if (kind < 0.9) {
        const q = pick(r, [
          pick(r, TRIGGERS), `${pick(r, TRIGGERS)} ${pick(r, TRIGGERS)}`, ids.length > 0 ? `#${pick(r, ids)}` : "none",
          `task(${pick(r, ROLES)}=${pick(r, VALUES).split(" ")[0]})`, `${pick(r, TRIGGERS)}`,
        ]);
        reply = w.rec.recall(q, r() < 0.15 ? "2026" : "", r() < 0.1 ? "#3" : "", "");
        for (const x of l.printed) if (!visible.has(l.currentScope(x) ?? "")) splitSeen.add(x);
        assert.ok(l.printed.every((x) => l.currentScope(x) !== null), `seed ${seed} step ${step}: recall printed an id that does not hold now`);
      } else {
        const focus = `${pick(r, TRIGGERS)} ${pick(r, TRIGGERS)} ${pick(r, VALUES)}`;
        const request = pick(r, USERS);
        w.gate.user = request;
        const [block] = w.rec.evoke(focus, [], 5, 2, request, false);
        reply = block;
        for (const id of rendered(block)) {
          assert.ok(visible.has(l.currentScope(id) ?? ""), `seed ${seed} step ${step}: the block showed #${id} of a scope this one does not see`);
          // what comes back by itself is trusted along its whole tree: risk and outside content
          // quarantine a frame when it is saved (external → N=0), and the matcher skips it there
          assert.ok(l.trustedPath(id), `seed ${seed} step ${step}: the block showed #${id}, which is not trusted`);
          // ⚠ = outside source only: it comes back by itself only after something independent or the
          // user's word gave it an occasion, which is what ×N counts
          assert.ok(l.n(id) >= 1, `seed ${seed} step ${step}: #${id} came back by itself with no independent occasion`);
        }
        for (const id of l.printed) assert.ok(l.currentScope(id) !== null, `seed ${seed} step ${step}: evoke printed #${id}, which does not hold now`);
      }
      assert.equal(typeof reply, "string", `seed ${seed} step ${step}: a reply that is not text`);
      // a frame written now takes the scope its parent was born in — the row the reference reads for
      // a parent (`scope_of(id)` is by position). An edit or a bring-back keeps its own scope (§2.2).
      for (const h of w.mem.wrote) {
        const id = Number(l.q1("SELECT id FROM current WHERE hash=?", h) ?? 0);
        if (!id || seen.has(id)) continue;
        const par = l.parent(id);
        if (par) {
          bornUnderAParent++;
          assert.equal(l.currentScope(id), l.scopeOf(par), `seed ${seed} step ${step}: #${id} was saved beside a parent of another scope`);
        }
      }
      // No reply names a frame of a context this one does not see — except where the reference says
      // why it names it: a refusal, a frame retired, an earlier version of it, or the frame being
      // moved (a policy act of the harness, never a tool of the model). docs/FINDINGS.md keeps the
      // one case where the reference does show a frame of another context: `recall("#n")` of a frame
      // that was born here and moved away, which it marks "(retired)".
      // `render` shows each frame inside its tree, so an ancestor comes along with a visible frame.
      // A tree splits its scopes only through `move` and the scope-of-birth rule — docs/FINDINGS.md,
      // where the reference is shown doing the same. Without a move, no reply can reach another context.
      const shownInReply = rendered(reply).filter((x) => visible.has(l.currentScope(x) ?? ""));
      const sameTree = (id: number): boolean =>
        movedOnce && shownInReply.some((v) => {
          const a = l.path(id).at(-1);
          const b = l.path(v).at(-1);
          return a !== undefined && a === b;
        });
      if (!policy) {
        // a memory-as-it-was answer shows frames that do not hold any more — that is what it is for
        const history = /^\(state at /.test(reply);
        for (const line of reply.split("\n")) {
          const saysWhy = history || /retired|was:|does not exist|not active|refused|not saved|already exists there/.test(line);
          for (const id of mentioned(line)) {
            const sc = l.currentScope(id);
            if (sc === null || visible.has(sc) || sameTree(id)) { if (sc !== null && !visible.has(sc)) splitSeen.add(id); continue; }
            assert.ok(saysWhy, `seed ${seed} step ${step}: a reply named #${id} of ${sc} while running ${l.project} [${kind.toFixed(2)}] active=${l.active(id)} rows=${l.col("SELECT pos || ':' || op || ':' || scope FROM log WHERE id=" + id).join(",")} scopes=${[...visible].join(",")}: ${reply.slice(0, 220)}`);
          }
          for (const id of rendered(line)) {
            const sc = l.currentScope(id);
            if (sc !== null && !visible.has(sc) && sameTree(id)) splitSeen.add(id);
            assert.ok((sc !== null && (visible.has(sc) || sameTree(id))) || saysWhy,
              `seed ${seed} step ${step}: a reply rendered #${id} of ${sc} in ${l.project} [${kind.toFixed(2)}]: ${reply.slice(0, 240)}`);
          }
        }
      }
      // the log is immutable: every step's rows extend the last, unchanged
      const rows = l.db.prepare("SELECT pos, op, id, hash, text, scope, external, session FROM log ORDER BY pos").all() as Row[];
      assert.deepEqual(rows.slice(0, logRows.length), logRows, `seed ${seed} step ${step}: the log changed a row it had already written`);
      assert.ok(rows.length >= logRows.length, `seed ${seed} step ${step}: the log lost rows`);
      logRows = rows;
      // what is derived is the log's own, and the hash of a frame is its scope and canonical text
      if (step % 20 === 0) {
        assert.deepEqual(l.check(), [], `seed ${seed} step ${step}: the derived tables are not the log's own`);
        // with no moves, the state at the last row is what holds now; a frame that moved away keeps
        // its old rows, which is what `as_of` means, so the two only agree while nothing has moved
        const at: Map<number, string> = movedOnce ? new Map<number, string>() : l.stateAt(Number(l.q1("SELECT coalesce(max(pos),0) FROM log") ?? 0));
        const now = (l.db.prepare("SELECT id FROM current ORDER BY id").all() as { id: number }[])
          .map((x) => x.id)
          .filter((id) => visible.has(l.currentScope(id) ?? "")); // what holds now, and what this one may see
        if (!movedOnce) assert.deepEqual([...at.keys()].sort((a, b) => a - b), now.sort((a, b) => a - b), `seed ${seed} step ${step}: the state at the last row is not what holds now`);
        for (const [id, text] of at) {
          assert.equal(l.exists(id) || l.active(id), true, `seed ${seed} step ${step}: as_of named #${id} that is not there`);
          assert.ok(text.length > 0, `seed ${seed} step ${step}: as_of gave an empty text for #${id}`);
        }
      }
      for (const row of l.db.prepare("SELECT id, hash, scope FROM current ORDER BY id").all() as { id: number; hash: string; scope: string }[]) {
        const t = l.textOf(row.id);
        if (t === null) continue;
        try {
          assert.equal(hashOf(row.scope, frameOf(t)), row.hash, `seed ${seed} step ${step}: #${row.id} is stored under another hash`);
        } catch (e) {
          if (e instanceof FrameError) assert.fail(`seed ${seed} step ${step}: an unreadable frame is in current (#${row.id})`);
          throw e;
        }
      }
      // trust: what a run with outside content wrote is trusted only when the user said it
      for (const h of w.mem.wrote) {
        const id = Number(l.q1("SELECT id FROM current WHERE hash=?", h) ?? 0);
        if (!id) continue;
        const text = l.textOf(id) ?? "";
        let fr: Value;
        try {
          fr = frameOf(text);
        } catch {
          continue;
        }
        // a non-direct origin never becomes trusted: what a run with outside content writes is only
        // evidence when the user said it. A frame already trusted before keeps what it had (§4.2).
        if (tainted && !w.gate.saidByUser(fr) && wasTrusted.get(id) !== true) {
          assert.equal(l.n(id), 0, `seed ${seed} step ${step}: #${id} became trusted from outside content`);
        }
        if (l.externalNow(id) === 1) assert.equal(l.trusted(id), false, `seed ${seed} step ${step}: an external #${id} is trusted`);
      }
      // a tree never cycles, never goes deeper than the limit, and a new frame takes its parent's scope
      for (const id of (l.db.prepare("SELECT id FROM current ORDER BY id").all() as { id: number }[]).map((x) => x.id)) {
        const path = l.path(id);
        assert.ok(new Set(path).size === path.length, `seed ${seed} step ${step}: a cycle at #${id}`);
        assert.ok(path.length <= 9, `seed ${seed} step ${step}: #${id} is deeper than the tree allows`);
        // §3.6 says a tree lives in one scope. The reference does not hold that: a move carries
        // the ACTIVE branch and skips a retired descendant, and a bring-back returns to the
        // frame's scope of birth (`scope_of(id)` is the log row that created it) — neither the
        // parent's new scope nor the run's. So a tree CAN split; what is asserted here is the
        // rule that does hold, and the split is counted rather than wished away.
        // docs/FINDINGS.md has the finding and what it costs the learning loop.
        const par = l.parent(id);
        if (par && l.currentScope(id) !== l.currentScope(par)) {
          // a split needs a move on this frame or on someone above it: without one, a child is
          // written beside its parent and the two cannot drift apart
          const chain = l.path(id);
          assert.ok(chain.some((x) => moved.has(x)), `seed ${seed} step ${step}: #${id} hangs in ${l.currentScope(id)} under #${par} in ${l.currentScope(par)} and no frame on ${chain.join("<-")} was moved`);
          // and a frame never wakes up in a scope it never lived in: a move writes a creation row
          const lived = new Set(l.col(`SELECT scope FROM log WHERE id=${id} AND op=0`));
          assert.ok(lived.has(l.currentScope(id) ?? ""), `seed ${seed} step ${step}: #${id} is in ${l.currentScope(id)}, a scope no row of its own ever carried (${[...lived].join(",")})`);
          gaps.add(id);
        }
      }
    }
    assert.ok(Number(l.col("SELECT count(*) FROM log")[0] ?? 0) > 20, `seed ${seed}: the fuzz barely wrote anything`);
    assert.ok(bornUnderAParent > 0, `seed ${seed}: no frame ever landed under a parent, so the tree rules were never exercised`);
    // A frame shown across a scope boundary and a tree split by a move are the reference's own
    // doing, so they are named out loud instead of discarded: if the reference ever changes, or
    // the port drifts, this line is where it is noticed. The cases themselves are pinned with
    // exact text in test/move.test.ts, fed by split_fixture in tools/oracle.py.
    if (splitSeen.size || gaps.size)
      process.stderr.write(`framepi fuzz seed ${seed}: ${splitSeen.size} frame(s) shown across a scope boundary, ${gaps.size} tree(s) split by a move\n`);
  }
});

test("words, terms and the view stay inside what this context sees", () => {
  const r = rng(31);
  const w = fresh();
  const l = w.l;
  l.project = WORLD;
  l.now = 20 * DAY;
  w.gate.direct = true;
  for (let step = 0; step < 120; step++) {
    l.now = (20 + step) * DAY;
    w.mem.remember([frame(r, [], false), frame(r, [], false)], [], r() < 0.2 ? "g" : "project");
    if (r() < 0.2) {
      l.project = HIDDEN;
      w.mem.remember([frame(r, [], false)], [], "project");
      l.project = WORLD;
    }
    const hidden = new Set((l.db.prepare("SELECT id FROM current WHERE scope=?").all(HIDDEN) as { id: number }[]).map((x) => x.id));
    let words: string[] = [];
    try {
      words = frameTokens(frameOf(frame(r, [], false)));
    } catch {
      words = [];
    }
    for (const word of words) {
      const found = w.rec.recall(word, "", "", "");
      for (const id of rendered(found)) assert.ok(!hidden.has(id), `a search of ${l.project} rendered the hidden #${id}`);
      for (const id of l.printed) assert.ok(!hidden.has(id), `a search of ${l.project} printed the hidden #${id}`);
    }
    const [block] = w.rec.evoke(TRIGGERS[Math.floor(r() * TRIGGERS.length)] as string, [], 5, 2, "", false);
    for (const id of rendered(block)) assert.ok(!hidden.has(id), `the block showed the hidden #${id}`);
  }
});
