// A13 — evidência no lugar das regras de busca (docs/BACKLOG.md, A13; a razão está no achado 1 e 2
// de docs/GOAL-1.1.1.md: 120 das 940 perguntas bateram no teto porque as duas regras começavam
// buscas e nenhuma as acabava, e o I4 respondia UNKNOWN a perguntas de conhecimento geral porque o
// protocolo dizia que toda pergunta é uma pergunta de memória).
//
// As seis partes, cada uma com o seu teste:
//   1 as duas frases saem do texto fixo        → test/protocol.test.ts ("A13: the two search rules are out")
//   2 a linha de cobertura                    → aqui
//   3 o conjunto fechado dum nome ou relação   → aqui
//   4 o [noted AAAA-MM-DD] no recall           → aqui
//   5 notas que disputam a mesma coisa         → aqui
//   6 as dicas saem do recall                  → aqui
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY } from "../src/core/ledger.ts";
import { C } from "../src/core/config.ts";
import { bareMemory } from "./support.ts";

const world = () => {
  const w = bareMemory();
  w.l.project = "g";
  w.l.now = 100 * DAY;
  w.l.today = "";
  w.gate.direct = true;
  return w;
};
const save = (w: ReturnType<typeof world>, ...frames: string[]): string => {
  w.l.saved = 0;
  return w.mem.remember(frames, [], "project");
};
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

test("A13.2: toda busca por palavras abre com o que as palavras cobrem, e o que não existe vem com 0", () => {
  const w = world();
  save(w, "went(who=Ana, to=concert, where=Recife, when=2026-03-07)", "went(who=Bob, to=trip, where=Lagos)",
    "rule(trigger=[staging], steps=\"1) wait\")");

  const line = w.rec.recall("ana concert").split("\n")[0];
  assert.ok(line.startsWith("matches: "), `a busca não abre com a cobertura: ${JSON.stringify(line)}`);
  assert.match(line, /\bana 1\b/, `a palavra ana não conta uma nota: ${line}`);
  assert.match(line, /concert 1/, `a palavra concert não conta uma nota: ${line}`);
  assert.match(line, /· all 1 · shown 1 of 1$/, `as contas de all/shown estão erradas: ${line}`);

  // o caso do I4: nenhuma nota tem as palavras. Não é "nothing." a uma palavra — são contas que
  // dizem que a memória não tem nada a dizer, e é isso que dá ao modelo licença para responder do
  // que sabe (ou de dizer que não sabe) sem ninguém lho mandar.
  const none = w.rec.recall("water boils degrees");
  assert.match(none, /^matches: /, `a busca vazia não dá contas: ${JSON.stringify(none)}`);
  assert.match(none, /boils 0\b/, `a palavra que não existe não aparece com 0: ${none}`);
  assert.match(none, /none of these words is in the notes/, `não diz que nada bate: ${none}`);

  // o bloco de cada pedido diz o mesmo, antes das notas
  const [block] = w.rec.evoke("ana concert tonight?", [], C.facts, C.rules, "ana concert tonight?", false);
  const head = block.split("\n");
  assert.ok(head[0].startsWith("<framepi"), "o bloco começa na tag");
  assert.ok(head[1].startsWith("matches: "), `a segunda linha do bloco é a cobertura: ${JSON.stringify(head[1])}`);
  // 3 notas, e nenhuma regra pedida: nada de palavras → nada de linha de cobertura inventada
  const bare = w.rec.evoke("", [], C.facts, C.rules, "", false)[0];
  assert.equal(bare, "", "sem palavras não há bloco, logo não há linha de cobertura");
});

test("A13.2: as palavras raras vão primeiro e as de duas letras ficam de fora", () => {
  const w = world();
  save(w, "went(who=Ana, to=concert)", "went(who=Bob, to=trip)");
  const line = w.rec.recall("is the of a concert trip").split("\n")[0];
  const words = line.replace(/^matches: /, "").split(" · ").filter((x) => /\d/.test(x) && !/^(all|shown) /.test(x));
  assert.ok(words.length <= C.coverageWords, `a linha tem mais de ${C.coverageWords} palavras: ${line}`);
  assert.ok(!words.some((x) => /^(is|the|of|a) \d/.test(x)), `as palavras de duas letras ficaram na linha: ${line}`);
  assert.ok(/concert 1/.test(line) && /trip 1/.test(line), `as palavras da pergunta não aparecem: ${line}`);
});

test("A13.3: uma busca que é só um nome, ou só uma relação, traz o conjunto todo, das mais antigas para as mais novas", () => {
  const w = world();
  for (let i = 0; i < 35; i++) save(w, `friend(name=Klometh, since=2026-01, note=n${i})`);
  save(w, "friend(name=Other, since=2026-01, note=x)");

  for (const [q, total] of [["Klometh", 35], ["friend", 36]] as [string, number][]) {
    const out = w.rec.recall(q).split("\n");
    const ids = out.filter((l) => l.startsWith("#")).map((l) => Number(l.slice(1)));
    assert.ok(out[0].startsWith(`matches: ${q} ${total} · all ${total} · shown ${C.countLimit} of ${total}`),
      `${q}: a cobertura do conjunto fechado está errada: ${out[0]}`);
    assert.match(out[0], /add a role or a when to narrow/, `${q}: passando do limite não diz como apertar: ${out[0]}`);
    assert.equal(ids.length, C.countLimit, `${q}: não mostrou ${C.countLimit} notas`);
    assert.deepEqual(ids, [...ids].sort((a, b) => a - b), `${q}: as notas não vêm das mais antigas para as mais novas`);
    assert.ok(!out.some((l) => l.includes("name=Other")), `${q}: trouxe uma nota de fora do conjunto`);
  }
  // uma pergunta com mais do que o nome continua a busca por relevância
  const mixed = w.rec.recall("Klometh since 2026");
  assert.ok(!mixed.startsWith("matches: Klometh 35 · all 35"), "uma pergunta com mais palavras foi tratada como nome só");
});

test("A13.4: cada nota dum resultado de recall diz o dia em que foi salva; o bloco não", () => {
  const w = world();
  w.l.now = 100 * DAY;
  save(w, "went(who=Ana, to=concert, where=Recife)");
  const day = dayOf(w.l.now);
  const hit = w.rec.recall("concert");
  assert.ok(hit.includes(`[noted ${day}]`), `o recall não diz o dia: ${hit}`);
  const [block] = w.rec.evoke("ana concert recife?", [], C.facts, C.rules, "ana concert recife?", false);
  assert.ok(block.includes("#1 went(who=Ana"), `o bloco perdeu a nota: ${block}`);
  assert.ok(!block.includes("[noted "), `o bloco põe dias onde não há disputa:\n${block}`);
});

test("A13.5: notas que disputam a mesma coisa levam o dia e a mais nova vem primeiro, no bloco também", () => {
  const w = world();
  w.l.now = 100 * DAY;
  save(w, "lives_in(who=Ana, where=Lisbon)");
  w.l.now = 104 * DAY;
  save(w, "lives_in(who=Ana, where=Porto)");
  w.l.now = 106 * DAY;
  save(w, "works_at(who=Ana, org=Vasko)");
  const old = dayOf(100 * DAY), newer = dayOf(104 * DAY);

  const hit = w.rec.recall("Ana");
  assert.ok(hit.includes(`[noted ${old}]`) && hit.includes(`[noted ${newer}]`), `o recall não deu o dia das duas:\n${hit}`);
  assert.ok(hit.indexOf("Porto") < hit.indexOf("Lisbon"), `a mais nova não veio primeiro no recall:\n${hit}`);

  const [block] = w.rec.evoke("where does Ana live now?", [], C.facts, C.rules, "where does Ana live now?", false);
  assert.ok(block.includes(`[noted ${newer}]`) && block.includes(`[noted ${old}]`), `o bloco não deu o dia às duas:\n${block}`);
  assert.ok(block.indexOf("Porto") < block.indexOf("Lisbon"), `o bloco mostrou primeiro a versão velha:\n${block}`);
  // a nota que não disputa com ninguém não leva dia nenhum
  assert.ok(/works_at\(who=Ana, org=Vasko\)(?!\s*\[noted)/.test(block), `uma nota sem disputa apanhou um dia:\n${block}`);
});

test("A13.6: a dica de manutenção sai da resposta do recall, uma por nota, e é o pedido que a leva", () => {
  const w = world();
  w.gate.user = "the staging deploy at night broke again";
  save(w, "rule(trigger=[staging, nightlies], then=\"wait for the morning run\")");

  const first = w.rec.recall("staging");
  assert.ok(!first.includes("did not come back on its own here"), `a resposta do recall ainda dá a dica:\n${first}`);
  assert.equal(w.l.tips.size, 1, `o pedido não ficou com uma dica: ${[...w.l.tips.values()].join(" | ")}`);
  assert.ok([...w.l.tips.values()][0]?.includes("did not come back on its own here"), "a dica perdida não foi guardada para o fim do pedido");

  const second = w.rec.recall("staging nightlies deploy");
  assert.ok(!second.includes("did not come back on its own here"), "a segunda resposta voltou a dar a dica");
  assert.equal(w.l.tips.size, 1, "a mesma nota deu duas dicas no mesmo pedido");

  // e um pedido novo recomeça limpo
  w.l.startRequest();
  assert.equal(w.l.tips.size, 0, "as dicas do pedido anterior ficaram no ledger");
});

test("A11: a explicação do ⚠ diz-se uma vez por pedido, não uma vez por recall", () => {
  const w = world();
  w.gate.tainted = true;              // o que se salva com conteúdo de fora fica ⚠ (§4)
  w.gate.direct = false;
  save(w, "note(says=a word from a web page nobody asked about)");
  w.gate.tainted = false;
  w.gate.direct = true;
  const one = w.rec.recall("word");
  const two = w.rec.recall("word says");
  assert.ok(one.includes("external source only"), `a primeira resposta não explica o ⚠:\n${one}`);
  assert.ok(!two.includes("external source only"), "a explicação do ⚠ repetiu-se no mesmo pedido");
  w.l.startRequest();
  assert.ok(w.rec.recall("word").includes("external source only"), "um pedido novo deixou de explicar o ⚠");
});
