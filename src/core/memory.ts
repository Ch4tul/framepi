// MEMORY — the write path (§6): one call, one transaction, one answer that teaches.
// Ported from reference/ref104.py (remember / _retire / _validate / _remember_one).
// The reply is not a status line: it says what happened, what is already there, what the shape of
// what is repeated is, and what a result scored — each with the gesture that fixes it.
import { C } from "./config.ts";
import { endsOf, tokens } from "./language.ts";
import { FrameError, contentOf, frameOf, hashOf, parseItem } from "./frames.ts";
import type { Value } from "./frames.ts";
import { citations, hasTrigger, isRef, outcomeOf, parentId, references, roles, sentenceLike, triggerConditions, vtext, whenWords, withParent, withoutParent } from "./terms.ts";
import { Gate } from "./gate.ts";
import { Index } from "./index.ts";
import { View } from "./view.ts";
import { DAY, type Ledger } from "./ledger.ts";

type Hint = [newId: number, existing: number, dups: number[]] | null;
type Cascade = [root: number, others: number] | null;

/** §6.5, one text for both ends (ref104.py:443): the reply that wrote the frame and every search
 * that finds it without the request's help say the same words. The search repeats it on purpose. */
export const HEAL = (n: number): string =>
  `hint: #${n} has a trigger and did not come back on its own here. If the current situation is its case, edit it, putting into the trigger the words ` +
  `the situation used for the action or the case (not the object or the environment); changing only the trigger keeps ×N and the score.`;

/** is the value of `when` a date? the test for `said_before` is a frame predicate (§6.1) */
const whenTest = (fr: Value): boolean => whenWords(fr);
const sentenceTest = (fr: Value): boolean => sentenceLike(fr);

const escapeRx = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** the lines of a reply where framepi asks the AI to learn or decide (§6.5) */
export const learningLines = (out: string[]): string => out.filter((x) => /^(?:hint|pattern|review|check): /.test(x)).join("\n");

export class Memory {
  readonly ledger: Ledger;
  readonly gate: Gate;
  readonly index: Index;
  /** hashes this call wrote */
  wrote: string[] = [];
  /** the §6.5 block: a moment where the reply asks the AI to learn or decide is a situation like any
   * other, so the rules about learning come back with it. Set by the read layer (it needs evoke). */
  momentText: (lines: string, written: string[]) => string = () => "";

  constructor(ledger: Ledger, gate: Gate, index: Index) {
    this.ledger = ledger;
    this.gate = gate;
    this.index = index;
  }

  /** what a save is worth, said once: `printed` holds the ids whose text the reply showed (§7.4). */
  remember(framesIn: readonly string[] = [], retireIn: readonly (string | number)[] = [], scope: string | readonly string[] = "project"): string {
    const l = this.ledger;
    const frames = framesIn.map((x) => String(x)).filter((x) => x.trim() !== "");
    const retire = retireIn.map((x) => String(x));
    l.printed = []; this.wrote = [];
    if (frames.length === 0 && retire.length === 0) return "give frames or retire";
    const scs = [...new Set(Array.isArray(scope) ? scope : [scope as string])];
    const out: string[] = [];
    const into = new Set<string>();
    let P0: number | null = null;
    try {
      l.db.exec("BEGIN IMMEDIATE"); // one write queue: a reader never blocks us, another writer waits (§3.7)
      P0 = Number(l.q1("SELECT coalesce(max(pos),0) FROM log") ?? 0);
      l.p0 = P0;
      let cascade: Cascade = null;
      let hint: Hint = null;
      for (let k = 0; k < retire.length; k++) {
        if (k >= C.perCall) {
          out.push(`ignored (at most ${C.perCall} per call): retire ${retire.slice(k).join(", ")}`);
          break;
        }
        const [r, c] = this.retireOne(retire[k] as string);
        out.push(...r);
        if (c && cascade === null) cascade = c;
      }
      for (const sc of scs) {
        if (scs.length > 1) out.push(`in ${l.label(sc)}:`);
        for (let k = 0; k < frames.length; k++) {
          if (k >= C.perCall) {
            out.push(`ignored (at most ${C.perCall} per call), send again: ${frames.slice(k).map((x) => View.sanitize(x).slice(0, 60)).join(" · ")}`);
            break;
          }
          if (l.saved >= C.perRun) {
            // A7: the same shape as the per-call message, because a number without the list leaves
            // the model believing everything was saved. What is named here can be sent next turn.
            out.push(`limit per run (${C.perRun}), not saved: ${frames.slice(k).map((x) => View.sanitize(x).slice(0, 60)).join(" · ")}`);
            break;
          }
          const n0 = this.wrote.length;
          const [r, d] = this.rememberOne(k + 1, String(frames[k] as string), sc);
          out.push(...r);
          if (this.wrote.length > n0 && sc !== "project" && sc !== "global") into.add(sc);
          if (d && hint === null) hint = d;
        }
      }
      into.delete(l.project);
      const known = into.size > 0 ? this.knownTo([...into]) : [];
      const named = [...into].map((x) => l.label(x)).sort();
      // said when it is news — a shared context reaches more minds than those named. A global
      // save in a memory that holds one context has nothing to say, and "no other context" was read
      // as news: the line is about who else knows, and nobody else knowing is not an announcement.
      if (into.size > 0 && known.length > 0 && [...known].sort().join("|") !== named.join("|")) {
        out.push(`now known to: ${known.join(", ")}`);
      }
      if (hint) {
        const [nw, m, dup] = hint;
        out.push(`hint: similar — are #${m} and #${nw} both true? If so, leave them. If not, in one call: retire=[${[nw, ...dup].map((x) => `#${x}`).join(", ")}]` +
          ` and, if the new value is the right one, frames=["#${m}: new frame"].`);
      }
      if (cascade) {
        out.push(`hint: the branch of #${cascade[0]} went with it (+${cascade[1]}). To undo, bring them back one by one with "#ID: frame"; ` +
          `to see what left: framepi_recall("#${cascade[0]}", as_of="#${P0}")`);
      }
      const block = this.momentText(learningLines(out), l.col("SELECT hash FROM log WHERE pos>?", P0 ?? 0) as string[]);
      if (block !== "") out.push(block);
      l.db.exec("COMMIT");
    } catch (e) {
      if ((l.db as unknown as { isTransaction?: boolean }).isTransaction === true) l.db.exec("ROLLBACK");
      l.printed = [];
      return `save failed: nothing was saved (${e instanceof FrameError ? "FrameError" : (e as Error).name})`;
    }
    return out.join("\n");
  }

  /** retiring takes the branch with it; what cited it from outside stays and says so. */
  private retireOne(item: string): [string[], Cascade] {
    const l = this.ledger;
    const m = /^\s*#?([1-9][0-9]*)\s*$/.exec(item);
    if (!m) return [[`retire accepts only #n: ${item}`], null];
    const a = Number(m[1]);
    if (!l.exists(a)) return [[`#${a} does not exist`], null];
    if (!l.active(a)) return [[`#${a} was already retired`], null];
    const R = l.subtree(a);
    const t = l.textOf(a) ?? "";
    const ro = R.find((x) => {
      const sc = l.q1("SELECT scope FROM current WHERE id=?", x) as string | null;
      return sc !== null && !l.writable().has(sc);
    });
    if (ro) {
      const sc = l.q1("SELECT scope FROM current WHERE id=?", ro) as string;
      return [[`retire refused: #${ro} is in ${l.label(sc)}, a context this one does not write`], null];
    }
    if (this.gate.refused(R, frameOf(t))) return [[`retire refused: run with external content; only the user can ask for this (#${a})`], null];
    const outside = l.citers(R);
    for (const x of R) {
      const row = l.db.prepare("SELECT hash, scope FROM current WHERE id=?").get(x) as { hash: string; scope: string };
      l.append(1, x, row.hash, l.textOf(x) ?? "", row.scope, 0);
      l.unindex(x);
    }
    const rest = R.filter((x) => x !== a);
    const out = [`#${a} retired: ${View.sanitize(t)}` +
      (rest.length > 0 ? ` (+${rest.length} in the branch: ${rest.slice(0, 8).map((x) => `#${x}`).join(", ")}${rest.length > 8 ? "…" : ""})` : "")];
    if (outside.length > 0) out.push(`warning: still cited by ${outside.slice(0, 5).map((x) => `#${x}`).join(", ")}`);
    return [out, rest.length > 0 ? [a, rest.length] : null];
  }

  /** what a frame may not be: a parent that is not a #n, a reference to nothing, a cycle, a tree too deep. */
  private validate(fr: Value, target: number): string {
    const l = this.ledger;
    const p = roles(fr);
    const par = p.get("parent");
    if (par !== undefined && !isRef(par)) return "parent= must be a #n";
    for (const [dst] of references(fr)) if (!l.exists(dst)) return `#${dst} does not exist`;
    const parent = parentId(fr);
    if (parent !== 0 && !l.active(parent)) return `parent #${parent} is retired`;
    if (target && !l.exists(target)) return `#${target} does not exist`;
    // a frame lives where its parent lives now, so a branch coming back lands with the tree it
    // hangs under; only a frame re-hung under another parent somewhere else is the error.
    if (target && parent && l.scopeOf(target) !== l.scopeOf(parent) && parentId(frameOf(l.textOf(target) ?? "x()")) !== parent) return "parent in another scope";
    if (parent) {
      const pth = l.path(parent);
      if (target && pth.includes(target)) return "cycle: the new parent is inside this branch";
      if (pth.length + (target && l.active(target) ? l.height(target) : 1) > C.treeLevels) return "tree deeper than 8 levels (hang the frame closer to the root)";
    }
    return "";
  }

  private rememberOne(n: number, item: string, scope: string): [string[], Hint] {
    const l = this.ledger;
    let target: number;
    let body: string;
    let fr: Value;
    try {
      const p = parseItem(item);
      target = p.target;
      body = p.body;
      fr = p.frame;
    } catch (e) {
      if (e instanceof FrameError) return [[`frame ${n} not saved: ${e.message}`], null];
      throw e;
    }
    if (target && !roles(fr).has("parent") && l.exists(target)) {
      const old = l.textOf(target);
      if (old !== null && parentId(frameOf(old)) !== 0) {
        body = withParent(body, parentId(frameOf(old))); // an edit keeps the frame where it hangs (§6.1)
        fr = frameOf(body);
      }
    }
    const err = this.validate(fr, target);
    if (err !== "") return [[`frame ${n} not saved: ${err}`], null];
    const par = parentId(fr);
    const sc = par ? l.scopeOf(par) : target ? l.scopeOf(target) : scope === "global" ? "g" : scope === "project" ? l.project : scope;
    if (sc === null || !l.writable().has(sc)) return [[`frame ${n} not saved: ${l.label(sc ?? "")} is a context this one does not write`], null];
    const h = hashOf(sc, fr);
    const owner = Number(l.q1("SELECT id FROM current WHERE hash=?", h) ?? 0);
    if (target && owner && owner !== target) return [[`frame ${n} not saved: already exists as #${owner}`], null];
    let ext = this.gate.externalOf(fr, body);
    if (target && l.active(target) && l.n(target) === 0 && l.shown.includes(l.currentHash(target) ?? "") && !this.gate.saidByUser(fr)) ext = 1;
    if (owner) { // already current: a reaffirmation, and rereading what was shown is not evidence
      const echo = l.shown.includes(h) && !this.gate.saidByUser(fr);
      const today = Math.floor(l.now / DAY);
      if (!echo && ext === 0 && !l.occasions(owner).some(([se, d]) => se === l.session && d === today)) l.append(2, owner, h, "", sc, 0);
      const cnt = l.n(owner);
      return [[`#${owner} already existed${cnt >= 2 ? ` ×${cnt}` : ""}`], null];
    }
    const out: string[] = [];
    let hint: Hint = null;
    let pat: [number[], number] | null = null;
    let before: [number, number] | null = null;
    let pos: number;
    let newId: number;
    let since: number;
    if (target) {
      const alive = l.active(target);
      if (alive && this.gate.refused([target], fr)) return [[`edit refused: run with external content; only the user can ask for this (#${target})`], null];
      const old = l.textOf(target);
      const same = alive && old !== null && contentOf(frameOf(old)) === contentOf(fr);
      const r = l.append(0, target, h, body, sc, ext);
      pos = r.pos;
      newId = r.id;
      out.push(alive ? `#${target} updated` : `#${target} back`);
      since = same ? l.sinceOf(target) : pos;
    } else {
      const sim = this.index.similar(fr);
      pat = outcomeOf(fr) !== "" && !par ? this.index.pattern(fr) : null;
      before = outcomeOf(fr) === "fail" && par ? this.index.score(par) : null;
      const r = l.append(0, 0, h, body, sc, ext);
      pos = r.pos;
      newId = r.id;
      since = pos;
      if (sim) {
        const [m, what, dup] = sim;
        if (l.trusted(m) && !this.gate.refused([m], fr)) hint = [newId, m, dup];
        out.push(`#${newId} new · ` + (what === null ? `its trigger is similar to that of the existing #${m}` : `similar to the existing #${m}, only ${what} differs`) +
          (dup.length > 0 ? ` (and ${dup.map((x) => `#${x}`).join(", ")})` : "") + ` — existing #${m}: ${View.sanitize(l.textOf(m) ?? "")}`);
        l.printed.push(m);
      } else out.push(`#${newId} new`);
    }
    l.indexFrame(newId, since, h, fr, sc);
    l.saved += 1;
    this.wrote.push(h);
    if (hasTrigger(fr) || par !== 0 || outcomeOf(fr) !== "") l.learned = true;
    if (!target && outcomeOf(fr) !== "" && par) {
      const rk = l.rootKind(par);
      if (rk === "rule" && ext === 1) out[out.length - 1] += ` · does not score #${par}: run with external content`;
      else if (rk === "rule") {
        const [a, b] = this.index.score(par);
        out[out.length - 1] += ` · scores #${par}: ok ${a} · fail ${b}`;
      } else out.push(`warning: #${par} is in a tree of facts; a result scores a rule or the branch of it that was followed`);
    }
    if (!target && par && (outcomeOf(fr) !== "" || hasTrigger(fr))) {
      const r = l.path(par).find((x) => (l.q1("SELECT kind FROM current WHERE id=?", x) as string | null) === "rule") ?? 0;
      if (r && this.gate.user !== "" && !l.healed.has(r) && l.trustedPath(r) && !this.gate.refused([r]) &&
          (l.q1("SELECT scope FROM current WHERE id=?", r) as string | null) !== null && l.writable().has(l.q1("SELECT scope FROM current WHERE id=?", r) as string)) {
        const came = new Set(this.index.matchTriggers(tokens(endsOf(this.gate.user)), this.gate.user).map((x) => l.path(Number(x)).at(-1) as number));
        if (!came.has(l.path(r).at(-1) as number)) {
          out.push(HEAL(r));
          l.healed.add(r);
        }
      }
    }
    const lit = (hasTrigger(fr) || (par !== 0 && l.rootKind(par) === "rule")) && !body.includes("`") ? this.literal(body) : "";
    if (lit !== "") out.push(`hint: write the command as it ran, between backticks, with ?names for what varies: \`${lit}\``);
    const p = roles(fr);
    if (hasTrigger(fr) && triggerConditions(fr).length < 2) {
      out.push("warning: trigger with fewer than 2 words (words of 1 letter, or of 2 inside quotes, do not count; a [group] counts as one) " +
        "— with one, it comes back whenever it appears; with none, it never comes back");
    }
    const dead = citations(fr).filter((x) => l.q1("SELECT 1 FROM current WHERE id=?", x) === null);
    if (dead.length > 0) out.push(`warning: cites a retired frame: ${dead.slice(0, 5).map((x) => `#${x}`).join(", ")}`);
    if (whenWords(fr) && !this.saidBefore(whenTest, pos)) {
      out.push(`note: when=${View.sanitize(vtext(p.get("when") as Value)).slice(0, 40)} is kept as words; a fact date is YYYY, YYYY-MM, YYYY-MM-DD or A..B`);
    }
    if (p.has("outcome") && !hasTrigger(fr) && outcomeOf(fr) === "") out.push("warning: outcome= only counts as ok or fail");
    if (!target && sentenceLike(fr) && !this.saidBefore(sentenceTest, pos)) {
      const long = [...p.entries()].filter(([r, v]) => !r.startsWith("#") && v[0] === "str" && v[1].split(/\s+/).length > C.sentenceWords).map(([r]) => r);
      out.push(`hint: #${newId} keeps a sentence in ${long[0] ?? ""}= — one fact per frame, its parts as roles (who=, what=, where=, when=…), so it can be found, compared and changed`);
    }
    const risk = this.gate.risk(fr, body);
    if (risk !== "" && !this.gate.saidByUser(fr)) out.push(`warning: risk pattern (${risk}) — saved, but it does not come back on its own`);
    if (pat) {
      const [ids, covers] = pat;
      const lst = ids.map((x) => `#${x}`).join(", ");
      const base = [...ids, newId].map((x) => `#${x}`).join(",");
      if (covers) {
        out.push(`pattern: ${lst} and this one have the same shape, and rule #${covers} seems to cover the case — if there is a regularity, add a branch to it: ` +
          `branch(parent=#${covers}, trigger=[...], then="...", based_on=[${base}]), trigger = words of the case.`);
      } else {
        out.push(`pattern: ${lst} and this one have the same shape — if there is a regularity, record rule(trigger=[...], steps="1) ... 2) ...", based_on=[${base}]).`);
      }
      for (const x of ids) out.push(`  #${x} ${View.sanitize(l.textOf(x) ?? "")}`);
      l.printed.push(...ids);
    }
    const rev = before !== null && par ? this.index.review(par, before) : null;
    if (rev) {
      const [a, b, fails] = rev;
      out.push(`review: #${par} has [ok ${a} · fail ${b}] since its current version — if it is wrong, edit it: frames=["#${par}: corrected frame"]; ` +
        `if the failure is a case of its own, add a branch: branch(parent=#${par}, trigger=[...], then="..."), trigger = words of the case.`);
      for (const x of fails) out.push(`  ↳ #${x} ${View.sanitize(withoutParent(l.textOf(x) ?? ""))}`);
      l.printed.push(...fails);
    }
    return [out, hint];
  }

  /** who now knows what was written: minds, not the shared contexts others see. */
  knownTo(scopes: string[]): string[] {
    const l = this.ledger;
    const names = (l.col("SELECT name FROM contexts ORDER BY rowid") as string[]).filter((n) => n !== l.project);
    const views = new Map(names.map((n) => [n, new Set(l.viewOf(n))]));
    const shared = new Set(names.filter((n) => names.some((o) => o !== n && (views.get(o) as Set<string>).has(n))));
    return names.filter((n) => !shared.has(n) && scopes.some((s) => (views.get(n) as Set<string>).has(s))).map((n) => l.label(n));
  }

  /** a note or a hint is said once per session: a frame this session wrote before `pos` already drew it. */
  saidBefore(test: (fr: Value) => boolean, pos: number): boolean {
    const l = this.ledger;
    for (const r of l.db.prepare("SELECT text FROM log WHERE session=? AND op=0 AND pos<? ORDER BY pos DESC LIMIT 200").all(l.session, pos) as { text: string }[]) {
      try {
        if (test(frameOf(r.text))) return true;
      } catch (e) {
        if (!(e instanceof FrameError)) throw e;
      }
    }
    return false;
  }

  /** a command of this run that the frame says in words but not literally, outside backticks. */
  literal(body: string): string {
    const l = this.ledger;
    const prose = body.replace(/`[^`]*`/g, " ").toLowerCase();
    const quoted = [...body.matchAll(/`([^`]*)`/g)].map((m) => m[1] as string).join(" ").toLowerCase();
    for (const c of l.commands) {
      const all = c.toLowerCase().match(/[a-z][a-z0-9_-]*/g) ?? [];
      const w = all.slice(1); // its words after the program
      for (let k = w.length - 1; k >= 1; k--) {
        for (let a = 0; a < w.length - k; a++) {
          const seq = w.slice(a, a + k + 1).join(" ");
          if (new RegExp(`(?<![\\w-])${escapeRx(seq)}(?![\\w-])`).test(prose) && !quoted.includes(seq)) return c;
        }
      }
    }
    return "";
  }
}
