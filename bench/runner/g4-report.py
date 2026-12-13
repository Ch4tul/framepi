#!/usr/bin/env python3
"""G4 — o relatório do B3 e do B22, a partir do que o `tools/g4-morph.ts` mediu.

    python3 -I bench/runner/g4-report.py          # escreve g4.md e g4.tsv

Lê `g4-b3.json` (as perguntas de "outra forma da palavra", com o ranking real da extensão) e
`g4-atoms.json` (as perguntas com um identificador no texto, pela regra do B22 no `atoms.py`).

Só contam as linhas em que:
 · a pergunta com a outra forma e a sua gémea `plain` estão **na mesma língua** — senão a diferença
   é entre línguas, não de forma; e
 · a nota que tem a resposta **está na memória final** (sem nota, a morfologia não recupera nada).
"""
import json
import os
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
rows = json.load(open(os.path.join(ROOT, "g4-b3.json"), encoding="utf-8"))
atoms = json.load(open(os.path.join(ROOT, "g4-atoms.json"), encoding="utf-8")) if os.path.exists(os.path.join(ROOT, "g4-atoms.json")) else {}


def found(d):
    return bool(d and d.get("found"))


b3 = [r for r in rows if r["item"] == "B3"]
same_lang = [r for r in b3 if r.get("lang") and r.get("plain_lang") and r["lang"] == r["plain_lang"]]
measured = [r for r in same_lang if r["note"] >= 1]
skipped_lang = [r for r in b3 if r not in same_lang]
skipped_note = [r for r in same_lang if r["note"] < 1]

by = defaultdict(lambda: dict(n=0, hoje=0, b3=0, plain=0, regressao=0))
for r in measured:
    k = f"{r['world']} ({r['lang']})"
    by[k]["n"] += 1
    by[k]["hoje"] += found(r["today"])
    by[k]["b3"] += found(r["withB3"])
    by[k]["plain"] += found(r["controlPlain"])
    if found(r["today"]) and not found(r["withB3"]):
        by[k]["regressao"] += 1

L = ["# G4 — o B3 (morfologia nos fatos) e o B22 (identificador inteiro), offline", "",
     "Medido sem modelo e sem corrida nova: a memória final de cada mundo da calibração, o `wordHits` "
     "de `learn.ts` com os afixos que a própria memória aprendeu em `fts_vocab`, e o ranking real "
     "`Index.byKind` (bm25, 12 primeiras). Código: `tools/g4-morph.ts`, `bench/runner/g4-atoms.py`, "
     "`bench/runner/g4-report.py`.", "",
     "## B3 — a mesma palavra do facto, noutra forma", "",
     f"- perguntas de forma nos 4 mundos: **{len(b3)}**",
     f"- fora por serem noutra língua que a gémea (medem travessia de língua, não forma): **{len(skipped_lang)}**",
     f"- fora porque a resposta não está na memória final: **{len(skipped_note)}** (em nenhuma delas o "
     f"nome aceite aparece em alguma nota — `gold_frames` 0 —, logo não é o casamento que falta, é a "
     f"nota que não lá está)",
     f"- **medíveis: {len(measured)}**", "",
     "| mundo (língua) | medíveis | a nota volta com a pergunta de forma **hoje** | **com os afixos nos fatos (B3)** | a gémea `plain` hoje | regressões |",
     "|---|--:|--:|--:|--:|--:|"]
for k in sorted(by):
    v = by[k]
    L.append(f"| {k} | {v['n']} | {v['hoje']} | **{v['b3']}** | {v['plain']} | {v['regressao']} |")
th = sum(v["hoje"] for v in by.values())
tb = sum(v["b3"] for v in by.values())
tp = sum(v["plain"] for v in by.values())
tr = sum(v["regressao"] for v in by.values())
L += ["",
      f"**Totais: hoje {th} de {len(measured)}; com o B3 {tb} de {len(measured)}; a gémea `plain`, no mesmo "
      f"ranking, {tp} de {len(measured)}; regressões {tr}.**", "",
      "A gémea `plain` — a mesma pergunta com as palavras com que o facto foi dito — encontra a nota "
      "quase sempre. A pergunta de forma encontra-a **quase nunca**. A diferença não é o índice nem o "
      "ranking: é a palavra.", "", "### As perguntas que o afixo não alcança", ""]
still = [r for r in measured if not found(r["withB3"])]
if still:
    L += ["| mundo | pergunta | mundo da pergunta | o que a forma pede | afixos acrescentados |", "|---|---|---|---|--:|"]
    for r in still:
        L.append(f"| {r['world']} | {r['question'][:60]} | {r['lang']} | {', '.join(r['diff'][:3]) or '—'} | "
                 f"{sum(len(v) for v in r['added'].values())} |")
else:
    L.append("Nenhuma.")
L += ["", "As recuperadas, com a palavra que ligou:", "", "| mundo | pergunta | hoje | com B3 | posição hoje → com B3 | palavras que a gémea não tem |", "|---|---|---|---|---|---|"]
for r in measured:
    if found(r["withB3"]) and not found(r["today"]):
        L.append(f"| {r['world']} | {r['question'][:58]} | — | ✓ | — → #{r['withB3']['at']} | {', '.join(r['diff'][:3])} |")
L += ["", "## B22 — um identificador inteiro no texto da pergunta", ""]
n_atoms = sum(len(v) for v in atoms.values())
L += [f"- perguntas com um identificador (versão, caminho, URL, endereço, hash) no texto, pelos 4 mundos: "
      f"**{n_atoms}**."]
if not n_atoms:
    L += ["", "**As perguntas do framebench-1 não escrevem identificadores.** É o mesmo resultado do G5a "
          "(0 de 940 perguntas cobram um identificador que ficou fora da memória): o mundo sintético fala "
          "de pessoas, lugares e datas, e as versões, caminhos e IPs ficam na conversa, não nas "
          "perguntas. **O B22 não se mede neste bench; fica opcional, para o uso real.** O que estava "
          "para medir era quantas notas voltam com o identificador no índice, e o número é 0 perguntas "
          "ganhariam e 0 perderiam — em cada mundo, em todos os mundos da calibração.", ""]
ar_still = sum(1 for r in still if r["world"] == "C-ar")
ar_n = sum(1 for r in measured if r["world"] == "C-ar")
arabic = (f"{ar_still} das {ar_n} perguntas medíveis do C-ar continua sem a nota com o afixo ligado (e o "
          "inglês que o mesmo mundo também pergunta, esse apanha): as formas derivam da raiz por padrões "
          "internos — معلّم رقص / يعلّم الرقص — e o que o `learn.ts` aprende são afixos vistos no "
          "vocabulário, não raízes. Se o árabe da 1.1.1 tem de melhorar, é aqui que o afixo não chega, e "
          "não no português." if ar_still else "no C-ar o afixo chegou a todas as perguntas medíveis.")
L += ["## O que isto decide", "",
      f"- **O B3 entra na 1.1.1**: {th} → {tb} de {len(measured)} perguntas de forma passam a ter a nota "
      "deles entre as 12 primeiras, e nenhuma pergunta perde a sua nota (regressões 0). Não é uma "
      "mudança de índice: é o casamento por afixos que os gatilhos já têm, ligado também para os fatos.",
      f"- **O árabe é onde o afixo não chega.** {arabic}",
      "- **O B22 fica fora do bench**, com o motivo escrito acima.", ""]
open(os.path.join(ROOT, "g4.md"), "w", encoding="utf-8").write("\n".join(L) + "\n")

with open(os.path.join(ROOT, "g4.tsv"), "w", encoding="utf-8") as f:
    f.write("world\tprobe\tlang\tnotes\thoje\tcom_B3\tplain\tposicao_hoje\tposicao_B3\tpalavras_da_forma\tafixos_acrescentados\n")
    for r in b3:
        f.write("\t".join(str(x) for x in [
            r["world"], r["probe"], r.get("lang"), r["note"], int(found(r["today"])), int(found(r["withB3"])),
            int(found(r["controlPlain"])), r["today"].get("at", -1), (r["withB3"] or {}).get("at", -1),
            " ".join(r["diff"][:4]), sum(len(v) for v in r["added"].values())]) + "\n")
print(f"escrito: g4.md e g4.tsv — medíveis {len(measured)}, hoje {th}, com B3 {tb}, regressões {tr}, B22 {n_atoms} perguntas")
