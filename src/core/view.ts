// VIEW — what comes back, where it hangs, and what the marks say (§5.6, §5.7).
// Ported from reference/ref104.py. One renderer for every answer: a frame is never shown outside
// its tree, a result is shown as ↳ under the frame it was tried on, and the marks say whether the
// frame can be trusted, whether it is stale and what its rule scored.
import { C } from "./config.ts";
import { frameOf } from "./frames.ts";
import { diff, withoutParent } from "./terms.ts";
import type { Value } from "./frames.ts";
import { Index } from "./index.ts";
import type { Ledger } from "./ledger.ts";

const DAY = 86_400_000;

export class View {
  readonly ledger: Ledger;
  readonly index: Index;

  /** One Index per memory (§3.4): the affixes are learned once, so the view and the write agree on
   * which words are the same word. A second Index learns the same log again and may disagree. */
  constructor(ledger: Ledger, index: Index) { this.ledger = ledger; this.index = index; }

  /** control and format characters go (a newline stays one space); `<` `>` become single brackets: nothing in a frame starts a tag. */
  static sanitize(t: string): string {
    return [...t]
      .filter((c) => !(/\p{Cc}|\p{Cf}/u.test(c) && c !== "\n"))
      .join("")
      .replace(/\n/g, " ")
      .replace(/</g, "‹")
      .replace(/>/g, "›");
  }

  private textOf(i: number): string {
    const t = this.ledger.textOf(i);
    if (t === null) throw new Error(`#${i} has no text to show`); // the reference would fail here too; it says it plainly
    return t;
  }

  /** A13.5: the versions among these notes — two notes of one relation that differ in a single
   * value, the same test the save side uses to say "same as #12 but where=Lisbon" (Index.similar).
   * Shown together, the model cannot tell the old one from the new one: they carry the day they
   * were saved, and the newer comes first. Groups are the connected pairs. */
  versions(ids: number[]): number[][] {
    const fr = new Map<number, Value>();
    for (const i of ids) {
      try { fr.set(i, frameOf(this.textOf(i))); } catch { /* a note we cannot read has no versions */ }
    }
    const up = new Map<number, number>(ids.map((i) => [i, i]));
    const find = (i: number): number => (up.get(i) === i ? i : find(up.get(i) as number));
    const xs = [...fr.keys()];
    for (let a = 0; a < xs.length; a++) {
      for (let b = a + 1; b < xs.length; b++) {
        const A = fr.get(xs[a] as number) as Value;
        const B = fr.get(xs[b] as number) as Value;
        if (A[0] !== "frame" || B[0] !== "frame" || A[1] !== B[1]) continue;
        if (diff(A, B).length === 1) up.set(find(xs[a] as number), find(xs[b] as number));
      }
    }
    const by = new Map<number, number[]>();
    for (const i of xs) by.set(find(i), [...(by.get(find(i)) ?? []), i]);
    return [...by.values()].filter((g) => g.length > 1);
  }

  /** scope, how many times it was met, whether it is stale, what it cites that is gone, what its rule scored. */
  marks(i: number): string {
    const l = this.ledger;
    let m = "";
    const sc = l.q1("SELECT scope FROM current WHERE id=?", i) as string | null;
    if (sc === "g") m += " [global]";
    else if (sc && sc !== (l.viewer ?? l.project)) m += ` [${l.label(sc)}]`;
    const n = l.n(i);
    if (n >= 2) m += ` ×${n}`;
    if (n === 0) m += " ⚠";
    if (n >= 1) {
      const u = l.lastSeen(i);
      if (u !== null && Math.floor((l.now - u) / DAY) >= C.staleDays) {
        m += ` [seen ${new Date(u).toISOString().slice(0, 7)}]`;
      }
    }
    if (l.disputed.has(i)) {
      const d = l.notedDay(i);
      if (d !== "") m += ` [noted ${d}]`;
    }
    const dead = (l.col("SELECT dst FROM cites WHERE src=? ORDER BY dst", i) as number[])
      .map(Number)
      .filter((x) => l.exists(x) && !l.active(x)); // of the visible scopes only
    if (dead.length > 0) m += ` [retired: ${dead.slice(0, 3).map((x) => `#${x}`).join(", ")}${dead.length > 3 ? "…" : ""}]`;
    const [ok, fail] = this.index.score(i);
    if (ok + fail) m += ` [ok ${ok} · fail ${fail}]`;
    return m;
  }

  baseLine(i: number, level: number): string {
    return "  ".repeat(level) + `#${i} ` + View.sanitize(level ? withoutParent(this.textOf(i)) : this.textOf(i));
  }

  /**
   * Descendants of i in pre-order, without results, up to `levels` below and `chars` (counting i's own
   * line). `auto` is the view that comes back unasked: only trusted frames, and it stops at every frame
   * with a trigger — that one comes back by itself.
   */
  below(i: number, chars: number, levels: number, auto = false): number[] {
    const l = this.ledger;
    const level0 = l.path(i).length - 1;
    const out: number[] = [];
    const used = [this.baseLine(i, level0).length + 1];
    const full = [false];
    const walk = (x: number, d: number): void => {
      for (const c of l.children(x)) {
        if (full[0]) return;
        if (l.isResult(c) || d > levels) continue;
        if (auto && ((l.q1("SELECT kind FROM current WHERE id=?", c) as string | null) === "rule" || !l.trusted(c))) continue;
        const size = this.baseLine(c, level0 + d).length + 1;
        if (used[0] + size > chars) {
          full[0] = true;
          return;
        }
        out.push(c);
        used[0] += size;
        walk(c, d + 1);
      }
    };
    walk(i, 1);
    return out;
  }

  /** the single renderer: each frame inside its tree; results as ↳ under the frame they tried. Sets `printed`. */
  render(selIn: number[], resIn: number[] = [], order: number[] = []): string[] {
    const l = this.ledger;
    const sel = new Set(selIn);
    const res = new Set(resIn);
    for (const r of res) sel.add(l.parent(r));
    for (const x of [...sel]) for (const p of l.path(x)) sel.add(p);
    const roots: number[] = [];
    for (const x of [...order, ...[...sel].sort((a, b) => a - b)]) {
      const r = l.path(x).at(-1) as number;
      if (!roots.includes(r)) roots.push(r);
    }
    // A13.5: where two notes are versions of one thing, the newer one is shown first — the model
    // has to read the newest version of a thing, not whichever was saved first.
    const prevDisputed = l.disputed;
    const groups = this.versions([...sel, ...res]);
    l.disputed = new Set(groups.flat());
    const newest = (a: number, b: number): number =>
      l.notedDay(b) > l.notedDay(a) ? 1 : l.notedDay(b) < l.notedDay(a) ? -1 : b - a;
    for (const g of groups) {
      const inRoots = roots.filter((x) => g.includes(x));
      if (inRoots.length < 2) continue;
      const at = roots.indexOf(inRoots[0] as number);
      for (const x of inRoots) roots.splice(roots.indexOf(x), 1);
      roots.splice(at, 0, ...inRoots.sort(newest));
    }
    const lines: string[] = [];
    const ids: number[] = [];
    const walk = (x: number, d: number): void => {
      const k = l.subtree(x).filter((y) => y !== x && !sel.has(y) && !l.isResult(y)).length;
      lines.push(this.baseLine(x, d) + this.marks(x) + (k ? ` (+${k} below)` : ""));
      ids.push(x);
      for (const r of l.children(x).filter((c) => res.has(c))) {
        lines.push("  ".repeat(d + 1) + `↳ #${r} ` + View.sanitize(withoutParent(this.textOf(r))) + this.marks(r));
        ids.push(r);
      }
      for (const c of l.children(x)) if (sel.has(c) && !l.isResult(c)) walk(c, d + 1);
    };
    for (const r of roots) walk(r, 0);
    l.disputed = prevDisputed;
    l.printed = ids;
    return lines;
  }
}
