// O custo de um `evoke` com uma memória cheia: 4 000 fatos, 400 regras, 40 pedidos.
//
// É o comando que mede o número que se cita no CHANGELOG e nos commits. Não é um teste e
// não está no CI: uma máquina emprestada dá outro número, e um número que muda sozinho é
// pior do que nenhum. Corre-se assim:
//
//     node --experimental-strip-types tools/perf.ts

import { Ledger } from "../src/core/ledger.ts";
import { Gate } from "../src/core/gate.ts";
import { Index } from "../src/core/index.ts";
import { View } from "../src/core/view.ts";
import { Memory } from "../src/core/memory.ts";
import { Recall } from "../src/core/recall.ts";

const l = new Ledger(":memory:");
l.setContext("g", "", ["g"], ["g"]);
const index = new Index(l), view = new View(l, index), gate = new Gate(l), mem = new Memory(l, gate, index);
const rec = new Recall(l, index, gate, view);
mem.momentText = (lines: string, written: string[]) => rec.moment(lines, written);
l.project = "p"; l.session = "S1"; l.now = 100 * 86_400_000;
for (let k = 0; k < 4000; k++) mem.remember([`lives_in(who=Pessoa${k}, where=Cidade${k}, when=2026-01-${(k % 28) + 1})`], [], "g");
for (let k = 0; k < 400; k++) mem.remember([`rule(trigger=[pessoa${k}, cidade${k}], steps="1) olhar 2) anotar")`], [], "g");
l.now = 140 * 86_400_000;
gate.user = "onde vive a pessoa 12 e o que diz a regra sobre cidade 30";
gate.direct = true;
const t0 = process.hrtime.bigint();
let blocks = 0;
for (let k = 0; k < 40; k++) { gate.user = `onde vive a pessoa ${k} e o que diz a regra sobre cidade ${k}`; blocks += rec.evoke(gate.user).length; }
const ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log(`40 evoke: ${ms.toFixed(0)} ms · ${(ms / 40).toFixed(1)} ms cada · ${blocks} de bloco`);
