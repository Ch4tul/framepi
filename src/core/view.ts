// VIEW — what comes back, where it hangs, and what the marks say (§5.6, §5.7).
// Ported from reference/ref104.py. One renderer for every answer: a frame is never shown outside
// its tree, a result is shown as ↳ under the frame it was tried on, and the marks say whether the
// frame can be trusted, whether it is stale and what its rule scored.
import { C } from "./config.ts";
import { frameOf } from "./frames.ts";
import { roles, vtext, withoutParent } from "./terms.ts";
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

  /** A13.5: what a note claims — its relation and its first value. The same claim twice in one
   * view is the old version and the new one side by side, and the model has no way to tell which
   * is which: those two carry the day they were saved and the newer is shown first. */
  claim(i: number): string {
    try {
      const fr = frameOf(this.textOf(i));
      const rs = [...roles(fr).entries()];
      const first = rs.find(([r, v]) => r !== "parent" && r !== null && v[0] !== "frame") ?? rs[0];
      return `${(fr as ["frame", string, unknown])[1]} ${(first ? vtext(first[1]) : "").toLowerCase()}`;
    } catch {
      return "";
    }
  }

  /** the ids among these that claim something another of them claims. */
  disputeIds(ids: number[]): Set<number> {
    const by = new Map<string, number[]>();
    for (const i of ids) {
      const k = this.claim(i);
      if (k === "" || k.endsWith(" ")) continue;
      by.set(k, [...(by.get(k) ?? []), i]);
    }
    return new Set([...by.values()].filter((g) => g.length > 1).flat());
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
    if (l.noted || l.disputed.has(i)) {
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
    // A13.5: where two notes claim the same thing, the newer one is shown first — the model has
    // to read the newest version of a thing, not whichever was saved first.
    const prevDisputed = l.disputed;
    l.disputed = this.disputeIds([...sel, ...res]);
    if (l.disputed.size > 0) {
      const seen = new Set<string>();
      for (const r of roots) {
        const k = this.claim(r);
        if (!l.disputed.has(r) || seen.has(k)) continue;
        seen.add(k);
        const group = roots.filter((x) => l.disputed.has(x) && this.claim(x) === k)
          .sort((a, b) => (l.notedDay(b) > l.notedDay(a) ? 1 : l.notedDay(b) < l.notedDay(a) ? -1 : a - b));
        const at = roots.indexOf(group[0] as number);
        for (const g of group) roots.splice(roots.indexOf(g as number), 1);
        roots.splice(at, 0, ...group);
      }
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
