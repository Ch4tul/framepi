#!/usr/bin/env node --experimental-strip-types
/**
 * G4 — o B3 (morfologia nos fatos) e o B22 (identificador inteiro), medidos offline: sem modelo,
 * sem corrida nova (docs/GOAL-1.1.1.md, G4).
 *
 *   node --experimental-strip-types tools/g4-morph.ts > g4-b3.json
 *
 * Para cada pergunta do modo `forms` (a mesma palavra do fato, noutra forma) dos 4 mundos da
 * calibração: que nota tem a resposta na memória final, e se a busca do framepi com o texto da
 * pergunta traz essa nota entre as 12 primeiras — hoje, e com o casamento por afixos dos gatilhos
 * (o `wordHits` de `learn.ts`, com os afixos que a própria memória aprendeu em `fts_vocab`) ligado
 * também para os fatos. O casamento não é reimplementado: é o código da extensão, e o ranking é o
 * `Index.byKind` real, com bm25.
 *
 * O B22 na mesma passada: as perguntas com um átomo no texto (versão, caminho, URL, endereço), se a
 * nota da resposta volta entre as 12 hoje e com o átomo inteiro na consulta. Os átomos vêm do
 * `atoms.py` (a regra do revisor), por isso esta parte lê `g4-atoms.json`, escrito por
 * `bench/runner/g4-atoms.py`.
 *
 * A memória é copiada para um directório temporário antes de abrir: o ficheiro tem WAL e abrir a
 * corrida em leitura-escrita faria checkpoint nos dados de outra pessoa.
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Index } from "../src/core/index.ts";
import { Ledger } from "../src/core/ledger.ts";
import { wordsOf } from "../src/core/language.ts";
import { wordHits } from "../src/core/learn.ts";

const ROOT = "/root/framepi";
const WORLDS = ["A-en", "B-pt", "C-ar", "D-ja"];
const TOP = 12;

function openWorld(w: string) {
  const dir = mkdtempSync(join(tmpdir(), "g4-"));
  const src = join(ROOT, "runs", w, "framepi", "memory-end", "framepi", "framepi.sqlite");
  for (const s of ["", "-wal", "-shm"]) if (existsSync(src + s)) cpSync(src + s, join(dir, "framepi.sqlite" + s));
  const l = new Ledger(join(dir, "framepi.sqlite"));
  // the frames of a replay live under the project the runner named; without this the visible scopes
  // are the placeholder and every search comes back empty
  const scope = (l.col("SELECT DISTINCT scope FROM current WHERE kind='fact' AND scope<>'g'") as string[])[0] as string;
  if (scope) l.project = scope;
  return { l, idx: new Index(l), dir };
}

const lower = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * The notes that hold the answer: frames whose text carries one of the accepted forms **and** at
 * least two content words of the fact's own question (the `plain` twin, which asks the same fact in
 * the words the fact was said in). Gold alone names 18 to 42 frames in these memories, and "one of
 * those forty is in the top twelve" would measure nothing.
 */
function answerNotes(frames: { id: number; text: string; kind: string }[], accept: string[], own: string[]): number[] {
  const forms = accept.map(lower).filter((f) => f.length >= 2);
  const words = [...new Set(own.filter((w) => w.length >= 3))];
  const hit = frames.filter((f) => forms.some((x) => lower(f.text).includes(x)));
  const scored = hit.map((f) => ({ id: f.id, share: words.filter((w) => lower(f.text).includes(w)).length }));
  const best = Math.max(2, ...scored.map((s) => s.share));
  return scored.filter((s) => s.share >= Math.min(2, best)).map((s) => s.id);
}

/** F4.075 asks what F4.074 asks: the morphology probes are the odd id of a plain/forms pair. */
function plainTwin(probes: any[], f: any): any {
  const num = (id: string) => Number(id.split(".")[1]!.split("@")[0]);
  return probes.find((p) => p.mode === "plain" && p.dim === f.dim && p.at === f.at && num(p.id) === num(f.id) - 1);
}

function rank(idx: Index, terms: string[], notes: Set<number>): { found: boolean; at: number } {
  if (terms.length === 0) return { found: false, at: -1 };
  let at = -1;
  for (const kind of ["fact", "experience"]) {
    const rows = idx.byKind(terms, kind, TOP);
    for (let top = 0; top < rows.length; top++) {
      if (notes.has(rows[top]!.id) && (at === -1 || top + 1 < at)) at = top + 1;
    }
  }
  return { found: at !== -1, at };
}

function main() {
  const atomsByWorld: Record<string, Record<string, string[]>> = existsSync(join(ROOT, "g4-atoms.json"))
    ? JSON.parse(readFileSync(join(ROOT, "g4-atoms.json"), "utf8")) : {};
  const out: unknown[] = [];
  for (const w of WORLDS) {
    const { l, idx, dir } = openWorld(w);
    const known = idx.affixes.get();
    const vocab = (l.col("SELECT term FROM fts_vocab") as string[]).map(String);
    const frames = l.db
      .prepare("SELECT b.rowid AS id, b.text AS text, a.kind AS kind FROM fts b JOIN current a ON a.id=b.rowid")
      .all() as { id: number; text: string; kind: string }[];
    const probes = (JSON.parse(readFileSync(join(ROOT, `runs/${w}/world.json`), "utf8")).probes as any[]);
    const byBase = new Map<string, any[]>();
    for (const p of probes) {
      const list = byBase.get(p.base) ?? [];
      list.push(p);
      byBase.set(p.base, list);
    }

    // --- B3: a mesma palavra do facto, noutra forma --------------------------------------------
    for (const f of probes.filter((p) => p.mode === "forms" && !p.secondary)) {
      const plain = plainTwin(probes, f);
      const qWords = wordsOf(f.q);
      const notes = new Set(answerNotes(frames, f.ans.accept ?? [f.ans.gold], wordsOf(plain?.q ?? f.q)));
      const diff = plain ? qWords.filter((t) => !wordsOf(plain.q).includes(t)) : qWords;
      // what B3 adds is the function that ships: `Index.expandFacts`, not a copy of it here. The
      // words below are only the bookkeeping of which word brought which form.
      const expanded = idx.expandFacts(qWords);
      const added: Record<string, string[]> = {};
      for (const t of diff.length ? diff : qWords) {
        const more = [...wordHits(vocab, [t], known)].filter((x) => x !== t).slice(0, 6);
        if (more.length) added[t] = more;
      }
      out.push({
        world: w, item: "B3", probe: f.id, note: notes.size, question: f.q,
        gold_frames: answerNotes(frames, f.ans.accept ?? [f.ans.gold], []).length,
        lang: f.lang ?? null, plain_lang: plain?.lang ?? null,
        plain: plain?.q ?? null, diff, added,
        today: rank(idx, qWords, notes), withB3: rank(idx, expanded, notes),
        controlPlain: plain ? rank(idx, wordsOf(plain.q), notes) : null,
      });
    }

    // --- B22: um identificador inteiro no texto da pergunta -------------------------------------
    const atoms = atomsByWorld[w] ?? {};
    for (const [id, list] of Object.entries(atoms)) {
      const p = probes.find((x) => x.id === id);
      if (!p || p.secondary) continue;
      const notes = new Set(answerNotes(frames, p.ans.accept ?? [p.ans.gold], wordsOf(p.q)));
      const today = rank(idx, wordsOf(p.q), notes);
      // the atom whole, as a quoted phrase: the index keeps its tokens in order, so this is what a
      // whole-identifier term would do without re-writing the index
      const withAtom = rank(idx, [...wordsOf(p.q), ...list.map((a) => a.replace(/"/g, ""))], notes);
      out.push({ world: w, item: "B22", probe: id, atoms: list, note: notes.size, question: p.q, today, withB22: withAtom });
    }
    l.close();
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(JSON.stringify(out, null, 1));
}

main();
