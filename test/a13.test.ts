// A13 — evidência no lugar das regras de busca (docs/BACKLOG.md, A13; a razão está no achado 1 e 2
// de docs/GOAL-1.1.1.md: 120 das 940 perguntas bateram no teto porque as duas regras começavam
// buscas e nenhuma as acabava, e o I4 respondia UNKNOWN a perguntas de conhecimento geral porque o
// protocolo dizia que toda pergunta é uma pergunta de memória).
//
// As seis partes, cada uma com o seu teste:
//   1 as duas frases saem do texto fixo        → test/protocol.test.ts ("A13: the two search rules are out")
//   2 a linha de cobertura SAIU (G1d): a busca vazia volta a ser `nothing.`  → aqui
//   3 o conjunto fechado é o casamento da própria busca                     → aqui
//   4 o dia saiu de toda nota; fica nas versões                             → aqui
//   5 versões: mesma relação, um valor de diferença                         → aqui
//   6 as dicas saem do recall                  → aqui
// O porquê de a linha de cobertura e o `byValue` terem caído está no docs/BACKLOG.md, A13
// («Resultado do G1» e «A revisão`): `all 0` contado da pergunta inteira, e um conjunto que dizia
// estar inteiro quando casava só o valor exacto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY } from "../src/core/ledger.ts";
import { NOTHING_AGAIN } from "../src/core/recall.ts";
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

test("A13.2 revista: a busca que nada acha diz nothing., e nem a resposta nem o bloco abrem com contas", () => {
  const w = world();
  save(w, "went(who=Ana, to=concert, where=Recife, when=2026-03-07)", "went(who=Bob, to=trip, where=Lagos)",
    "rule(trigger=[staging], steps=\"1) wait\")");

  const hit = w.rec.recall("ana concert recife");
  assert.ok(hit.includes("went(who=Ana"), `a busca perdeu a nota:\n${hit}`);
  assert.ok(!/^matches:/m.test(hit), `a resposta voltou a abrir com a linha de cobertura:\n${hit}`);

  // o I4: nenhuma nota tem as palavras. O A9 volta a valer — "nothing." limpo e, feita a mesma
  // busca outra vez, diz que já foi feita, que é o que parte o ciclo.
  assert.equal(w.rec.recall("water boils degrees"), "nothing.", `a busca vazia não é um nothing. limpo`);
  assert.equal(w.rec.recall("water boils degrees"), NOTHING_AGAIN, "a mesma busca repetida não disse que já tinha sido feita");
  w.l.startRequest();
  assert.equal(w.rec.recall("water boils degrees"), "nothing.", "um pedido novo recomeça com a busca limpa");

  // o bloco de cada pedido: a tag e as notas, sem contas no meio
  const [block] = w.rec.evoke("ana concert tonight?", [], C.facts, C.rules, "ana concert tonight?", false);
  assert.ok(block.split("\n")[0].startsWith("<framepi"), "o bloco começa na tag");
  assert.ok(!block.includes("matches: "), `o bloco voltou a abrir com contas:\n${block}`);
  assert.equal(w.rec.evoke("", [], C.facts, C.rules, "", false)[0], "", "sem palavras não há bloco");
});

test("A13.3 revista: o conjunto fechado é o casamento da própria busca, e a linha diz o total dele", () => {
  const w = world();
  // o achado do G1: 26 notas dizem «Traien Bebemar»; o valor inteiro só casava 2 e dizia «all 2 ·
  // shown 2 of 2», que é uma busca comum a mentir que estava completa
  for (let i = 0; i < 26; i++) save(w, `friend(name=Traien Bebemar, since=2026-01, note=n${i})`);
  save(w, "friend(name=Other, since=2026-01, note=x)");

  const out = w.rec.recall("Traien").split("\n");
  assert.equal(out[0], "(all 26 with traien)", `a linha do conjunto fechado está errada: ${out[0]}`);
  const ids = out.filter((l) => l.startsWith("#")).map((l) => Number(l.slice(1)));
  assert.equal(ids.length, 26, `não trouxe as 26 notas: ${ids.length}`);
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b), "as notas não vêm das mais antigas para as mais novas");
  assert.ok(!out.some((l) => l.includes("name=Other")), "trouxe uma nota de fora do conjunto");

  // mais de C.countLimit notas: volta a busca ranqueada de antes, sem cabeçalho nenhum
  for (let i = 0; i < C.countLimit + 1; i++) save(w, `friend(name=Klometh, since=2026-01, note=k${i})`);
  const many = w.rec.recall("Klometh").split("\n");
  assert.ok(!many.some((l) => l.startsWith("(all ")), `um conjunto de ${C.countLimit + 1} notas fechou-se:\n${many[0]}`);
  assert.ok(!many.some((l) => l.startsWith("matches: ")), `a busca ranqueada abriu com contas:\n${many[0]}`);

  // têm de estar TODAS as palavras na mesma nota: é o casamento da busca, não a soma das palavras
  const w2 = world();
  save(w2, "went(who=Ana, to=concert)", "went(who=Bob, to=trip)");
  const both = w2.rec.recall("ana trip");
  assert.ok(!both.includes("(all "), `fechou-se um conjunto de notas que não têm as duas palavras:\n${both}`);

  // mais de três palavras, ou um #n na pergunta, não fecham nada
  const w3 = world();
  for (let i = 0; i < 5; i++) save(w3, `friend(name=Klometh, since=2026-01, note=n${i})`);
  assert.ok(!w3.rec.recall("Klometh since 2026 note").includes("(all "), "uma busca de quatro palavras fechou-se");
  assert.ok(!w3.rec.recall("#1 Klometh").includes("(all "), "uma busca com um id fechou-se");
});

test("A13.4 revista: o dia não vem em toda nota do recall; só nas versões", () => {
  const w = world();
  w.l.now = 100 * DAY;
  save(w, "went(who=Ana, to=concert, where=Recife)");
  const hit = w.rec.recall("concert");
  assert.ok(hit.includes("#1 went(who=Ana"), `o recall perdeu a nota:\n${hit}`);
  assert.ok(!hit.includes("[noted "), `o recall voltou a dar o dia a toda nota:\n${hit}`);
  const [block] = w.rec.evoke("ana concert recife?", [], C.facts, C.rules, "ana concert recife?", false);
  assert.ok(block.includes("#1 went(who=Ana"), `o bloco perdeu a nota: ${block}`);
  assert.ok(!block.includes("[noted "), `o bloco põe dias onde não há versões:\n${block}`);
});

test("A13.5 revista: versões — uma relação, um valor de diferença — saem juntas com o dia, a mais nova primeiro", () => {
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
  // a nota que não é versão de ninguém não leva dia nenhum
  assert.ok(/works_at\(who=Ana, org=Vasko\)(?!\s*\[noted)/.test(block), `uma nota sem versão apanhou um dia:\n${block}`);
});

test("A13.5 revista: duas notas da mesma relação que diferem em mais um valor não são versões", () => {
  // era isto que a regra antiga (mesma relação, mesmo primeiro valor) juntava: duas idas diferentes
  // ao mesmo tempo, cada uma com o seu dia, como se uma fosse a versão velha da outra
  const w = world();
  w.l.now = 100 * DAY;
  save(w, "went(who=Ana, to=concert, where=Recife, when=2026-03-07)");
  w.l.now = 104 * DAY;
  save(w, "went(who=Ana, to=trip, where=Lagos, when=2026-03-11)");
  const hit = w.rec.recall("Ana");
  assert.ok(hit.includes("#1 went") && hit.includes("#2 went"), `o recall perdeu uma das duas:\n${hit}`);
  assert.ok(!hit.includes("[noted "), `duas notas que diferem em tudo apanharam o dia:\n${hit}`);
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
