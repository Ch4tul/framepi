Bom bissect. O radical está excluído, e a corrida do C-ar (sem o A9 e o controle da base) é a certa. Falta uma peça para o pacote fechar a questão de uma vez.

## 1. Põe na mesma fila, depois do `r111s` e do `r111q2`

O **`framepi-r110b` no C-ar**: a extensão de `/root/fp-110`, a mesma do r110, com o drive do G1f e a checagem de `project`. É ~1 h.

As duas corridas de agora medem a 1.1.1. Só esta diz se o 67 do r110 no C-ar foi alto, e todos os replays desde o G1 comparam contra essa rodada única. Com ela, o C-ar tem dois de cada lado: r110 e r110b, r111q e r111q2, mais o r111s.

Anota também se o llama.cpp, o contêiner, as flags ou o proxy mudaram entre 9/12 13:00 UTC e hoje.

## 2. O pacote (`g1g-pack`, pequeno), quando o r110b cair

- **`g1g-resultado.md`, com a tabela do C-ar:** r110, r110b, r111q, r111q2 e r111s, mais o D-ja (r110, r111q, r111u).
- **Os compares, por mundo:**
  - r110 × r110b (o ruído da 1.1.0);
  - r111q × r111q2 (o ruído da base);
  - r111q × r111s (o A9);
  - **(r110 + r110b) × (r111q + r111q2)**: as duas de cada lado juntas. Se o compare não aceitar dois runs por lado, a média por grupo com o intervalo à mão serve.
- **Os números de cada rodada:** cortadas, `FALSE_UNKNOWN`, I1 por classe, `nothing.`, perguntas com data, chamadas por pergunta e disparos do A9 (`nothing (same search as before).`).
- **As perdas estáveis, e só elas:** as perguntas do C-ar que **as duas** 1.1.0 acertam e **as duas** bases erram. Manda a lista com classe e cortada, e as `qsessions` dos dois lados dessas perguntas. Uma pergunta que muda entre duas rodadas do mesmo código é ruído; só as estáveis me dizem alguma coisa, e é pouca sessão para mandar.

**Como eu decido:**
- **O r110b cai para perto da base:** o r110 foi alto. A base empata e o plano segue com a média das duas rodadas da 1.1.0 como referência.
- **O r110b fica em ~67 e a base fica em ~60 nas duas rodadas:** a perda é real. Se o r111s recuperar, é o A9. Se não recuperar, leio as perdas estáveis.

## 3. Enquanto a GPU roda (só CPU), para o framebench-2 antes de congelar

**O relatório mostra a pergunta cortada separada do erro de resposta.** Em cada sistema, ao lado do placar:
- quantas respostas bateram no teto;
- o placar só entre as que não bateram.

O veredicto continua no placar inteiro, contando cortada como erro, porque um giro até o teto é custo de verdade para quem usa. A coluna nova mostra quanto de cada diferença é giro e quanto é resposta. No `compare`, o mesmo par de números para A e B. Inclua um teste no smoke.

## 4. G5a — quanto o B21 pode render (offline, sem modelo, minutos)

Roda na mesma passada do G4, só com CPU. Pode rodar enquanto o G1e usa a GPU.

O B21 mostra, no fim de um pedido, os identificadores (versão, caminho, URL, endereço, hash com separador) que o usuário e o modelo disseram e que nenhuma nota tem. Antes de construir isso, a pergunta é: nos mundos da calibração, quantos identificadores ficaram de fora da memória, e quantos deles alguma pergunta cobra?

**Dados:** as 4 rodadas da calibração (`runs/<W>/framepi`, W = A-en, B-pt, C-ar, D-ja): as sessões **dos dias** (não as `qsessions`), a memória final (o sqlite) e o `world.json` com as perguntas e respostas esperadas.

**A regra de identificador** é a do B22. O código vai no fim deste arquivo: salve como `atoms.py`. A função `atoms(texto)` devolve os trechos que a regra guardaria inteiros, e já está conferida nos exemplos do backlog. Rode com `python3 -I`.

**Passos, por mundo:**
1. **Ditos:** os átomos de todo texto de usuário e de assistente nas sessões dos dias. Resultado de ferramenta fica de fora, pela regra do B21. Guarde o dia de cada átomo.
2. **Na memória:** um átomo está na memória se aparece, ignorando maiúsculas, no texto de alguma nota ativa da memória final.
3. **Fora:** os ditos que não estão na memória.
4. **Cobrados:** as perguntas cujo texto ou resposta esperada contém um átomo dito. Para cada uma, marque se o átomo está fora e como o framepi foi nela na calibração (`scores.jsonl`: OK ou a classe do erro).

**Entregue `g5a.md` com:**
- uma tabela por mundo: átomos ditos, na memória, fora, perguntas que cobram átomo, quantas dessas cobram átomo fora, e o resultado do framepi nessas;
- até 10 exemplos de átomo fora, com a frase em que apareceu e o dia.

**Como decido com isso:**
- **Até umas 5 perguntas por mundo cobrando átomo fora (perto de 1% das perguntas):** o bench não mede o B21, o G5b não roda e o framebench-2 não muda. O B21 fica opcional, para o uso real.
- **Bem mais que isso:** a medida de identificadores plantados entra no framebench-2 antes do congelamento e o G5b roda num mundo vivido.

## Anexo — `atoms.py`

```python
import unicodedata, re
SEP = set("./_:#@-")
LEAD = set("/~.#-")
def unspaced(c):
    n = unicodedata.name(c, "")
    return n.startswith(("CJK", "HIRAGANA", "KATAKANA", "HANGUL", "THAI", "LAO", "KHMER", "MYANMAR", "TIBETAN"))
def ok(c):
    return c.isalnum() and not unspaced(c)
def pieces(s):
    return [p for p in re.split(r"[^\w]|_", s) if p]
def atoms(text):
    out, run = [], ""
    def flush(r):
        r = r.rstrip("./_:#@~-")
        seps = sum(1 for ch in r if ch in SEP or ch == "/")
        if len(pieces(r)) >= 2 and (any(ch.isdigit() for ch in r) or seps >= 2):
            out.append(r)
    for c in unicodedata.normalize("NFKC", text).casefold() + " ":
        if ok(c) or ((c in SEP or c == "/" or c == "~") and (run != "" or c in LEAD)):
            run += c
        else:
            if run: flush(run)
            run = ""
    return list(dict.fromkeys(out))
if __name__ == "__main__":
    for s in ["publicamos a 1.1.1 e não a 1.1.0", "edit /srv/app/memory.py e/ou read/write", "branch fix/parse-quotes commit 5c05807",
              "set FB_PROJECT=abc, e.g. U.S.", "gateway 10.20.30.40:8443 em 10/12", "https://example.com/releases/v1.1.1.",
              "バージョン1.1.1を公開した", "نشرنا الإصدار 1.1.1 في src/calc.py", "A casa estava acabada; git push --force-with-lease"]:
        print(s, "→", atoms(s))
```
