// Os caminhos que nem a suite nem o ouro tocavam.
//
// Cada teste aqui nasceu de uma linha que a cobertura da fase R (R4, ver
// docs/golden.md) dizia nunca ter corrido. O portão da cobertura já passava sem
// eles; o que eles prendem são os caminhos onde o código escolhe não rebentar —
// que é precisamente onde uma limpeza (fase L) costuma mudar o comportamento.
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

// 1. §7.8, Q15 — um ficheiro escrito por um framepi mais novo. Recusar é pouco: tem
// de se dizer em que sentido erro, porque "versão 7" lê-se como "actualiza" quando o
// que aconteceu foi um downgrade por cima de uma memória viva.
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
  // O outro lado do mesmo ternário — "older than this framepi and is not migrated" —
  // não é alcançável com VERSION = 2: 0 é vazio, 1 é migrado, 2 somos nós. Fica
  // escrito para o dia em que houver um 3, e um formato 1->2 que deixe de existir.
});

// 2. §3.5 — o log é a verdade; `current` é dobrado dele. Um texto que já não se lê
// (um frame que entrou por outra porta, ou escrito por outra mão) fica no log e sai
// das tabelas derivadas: não inventamos um frame a partir de um texto ilegível.
test("a log row whose text cannot be read stays in the log and leaves the derived tables", () => {
  const l = new Ledger(":memory:");
  const r = applyStep(l, { op: 0, target: 0, scope: "g", external: 0, text: "lives_in(who=Ana, where=Porto)" });
  l.db
    .prepare("INSERT INTO log (pos, ms, op, id, hash, text, scope, external, session) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(r.pos + 1, 1, 0, r.id, "x", "lives_in(who=", "g", 0, "S1");
  l.rebuildDerived();
  assert.equal(l.rootKind(r.id), null, "o texto ilegível não chega ao `current`");
  assert.equal(
    (l.db.prepare("SELECT count(*) AS c FROM log WHERE text = 'lives_in(who='").get() as { c: number }).c,
    1,
    "mas continua no log: o log é imutável",
  );
});

// 3. O texto de um frame que não se lê não é reescrito: `without_parent`/`with_parent`
// devolvem-no byte a byte, porque apagar-lhe o `parent=` seria escrever por cima de
// uma linha que não compreendemos.
test("without_parent and with_parent leave unreadable text alone", () => {
  for (const bad of ["lives_in(who=Ana", 'lives_in(who="Ana, where=)', "frame(=)", "("]) {
    assert.equal(withoutParent(bad), bad, `sem parent: ${bad}`);
    assert.equal(withParent(bad, 3), bad, `com parent: ${bad}`);
  }
});

// 4. §6 — uma chamada não pode aposentar o mundo inteiro: o que passa o tecto por
// chamada é dito, e não feito.
test("more retire than one call may take: the rest is named and ignored", () => {
  const w = bareMemory();
  const ids: number[] = [];
  // uma chamada não salva mais do que o seu tecto, por isso os frames vêm a duas
  // vezes: o que se quer medir é o `retire` duma só chamada, não os saves.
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

// 5. Um frame que não se lê não é gravado, e a resposta diz qual foi e porquê — não
// "nada foi gravado".
test("a frame that cannot be parsed is not saved, and the reply says which one", () => {
  const w = bareMemory();
  const out = w.mem.remember(["lives_in(who=Ana", "lives_in(who=Beto, where=Viseu)"], [], "g");
  assert.match(out, /frame 1 not saved: missing '\)'/, out);
  assert.match(out, /#1 new/, "o que se lê entra, com o número que sobra do que não entrou");
  assert.equal(w.l.active(2), false, "e o ilegível não tem id próprio: #1 é o segundo da lista");
});

// 6. Uma entrada de compaction do Pi não é texto nem mensagem: é o início de um
// contexto, e diz o que ficou.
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
