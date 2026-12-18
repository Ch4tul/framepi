# framepi 1.1.2 — escrita, sono e comandos

**Base:** o G2/G2b (a escrita é o gargalo: 44 de 80 certas hoje, 64 com a memória em Python), as duas revisões independentes de 15/12 e os pedidos do dono. Vem depois do release da 1.1.1.

**O roteiro, para situar:**
| Versão | Foco |
|---|---|
| **1.1.2** | escrita, sono e comandos do usuário sobre o que já existe |
| **1.1.3** | modo empresa + exportar, importar e privar (`backlog-1.1.3-empresa.md`); o framebench-3 ganha mundos multiusuário |
| **1.1.4** | QA geral sobre o código da 1.1.3, com o auditor estilo Linus (`review/linus-prompt.md`): o que sobrar da limpeza da 1.1.1, o reparo do A15 se o B15 cobrir, docs enxutas |

**Fora do roteiro:** embeddings em qualquer forma (decisão do dono; o B8 sai). **O custo disso fica à vista:** o teste offline do E2 mede, a cada versão, quanto se perde com outras palavras e com outro idioma. Hoje é 25–50% e 53% contra 80% no C-ar. O limite fica escrito na spec e no README.

**Base de código:** a 1.1.2 começa sobre a 1.1.1 limpa. Se a L5 entrou, os comandos usam o objeto `Call` (o `/framepi find` sem orçamento sai de graça) e o sono roda com os seus próprios limites sem tocar no estado da conversa. Toda mudança de comportamento da 1.1.2 atualiza a ouro de propósito, com o diff revisado.

**Ordem dentro da 1.1.2** (a segunda revisão pediu essa ordem, para o teste de um item não misturar o efeito de outro):
1. U1 e C1, que são baratos e dão o instrumento. O U1 entra primeiro, e o dono usa o framepi no seu Pi do dia a dia enquanto o E1 é construído (1–2 semanas, em paralelo): as decisões do E1 e do D1 leem também os números do uso real, não só o bench;
2. E1 medido;
3. E2 offline;
4. D1 por último, porque o prompt e as ferramentas do sono dependem do formato do E1.

**Princípio 2 da spec 1.04, emendado na spec 1.1.2:** *"Automático por padrão: a memória funciona sem o usuário fazer nada; os comandos `/framepi` e o sono são controles opcionais."*

## Os itens

### U1 — Medidor de uso real (era o A4)

Um relatório local, só com contagens e ids, como o resto dos logs:
- fechamentos;
- "não sei";
- saves recusados;
- quanto do bloco tinha a ver com o pedido;
- sonos e o que mudaram.

Sai em `/framepi` (a tela única). É o que permite decidir pelo uso, e não só pelo bench. Também mostra, no uso real, se o A18 fecha em tarefa longa.

### C1 — Comandos do usuário sobre o que já existe

**A regra:**
- Simples, curtos e com o mesmo vocabulário do framepi.
- Sem tabela nova: cada comando chama as funções do núcleo.
- O usuário também pode pedir em linguagem natural ("esquece aquilo do Bruno"), e o modelo faz com as ferramentas dele. O comando é o caminho direto, sem gastar turno do modelo.

| Comando | O que faz | Com o que já existe |
|---|---|---|
| `/framepi find <palavras>` | busca na memória e mostra ao usuário | a busca do núcleo **sem orçamento**: não gasta o A18 nem entra no `found` do pedido |
| `/framepi show #n` | a nota com as versões, a origem e o placar | o log e as versões |
| `/framepi tree [#n]` | a árvore de uma regra: galhos, placares, último uso | as regras e o placar |
| `/framepi retire #n [motivo]` | aposenta, registrado como ato do usuário | o mesmo gesto de aposentar do modelo |
| `/framepi undo #n` | volta à versão anterior (vira uma versão nova igual à velha) | ids fixos, nada apagado |
| `/framepi dream …` | o sono (D1) | — |

Os comandos que mexem em quem vê o quê (exportar, importar, privar) vão para a 1.1.3, com o porteiro do modo empresa.

### E1 — A memória em Python (B15 inteiro), a cabeça da 1.1.2

- **O que muda.** O bloco e os resultados mostram cada nota como código: `f12 = works_at(who="Bruno", org="Vasko")`. `f12 = ...` edita e `del f12` aposenta.
- **Por que é a cabeça.** É o único ganho grande de escrita que temos:
  - escrita certa: 64 de 80, contra 44 hoje;
  - duplicatas: 2, contra 12;
  - retratação certa: 16 de 20, contra 1.
- **O que falta medir.** A leitura com busca (o G2 deu −1,9, inconclusivo) e uma rodada vivida, porque só vivendo os dias a escrita aparece no placar.
- **Testes:**
  - replay contra a 1.1.1 **intercalado por blocos de perguntas** (ABAB, ~20 por bloco, na mesma janela de tempo). Trocar de versão entre blocos custa ~2,7 mil tokens de prefill, menos de 1 s, e tira a deriva entre dias;
  - G2 ampliado (mais casos, os 4 idiomas), **com um braço JSON**. É o formato do marichan: `subject`/`relation`/`value`/`roles`, edição por `id` + `revision`, aposentar com `{"id", "revision"}`, numa chamada de ferramenta com gramática do llama.cpp (`--jinja`). São três braços (o texto de hoje, Python e JSON) nos mesmos casos, offline, com ~2 h de GPU, e isso fecha a dúvida "JSON ou Python" com número em vez de opinião;
  - 2 mundos vividos, intercalados por rodada.

### Ideias do marichan (17/12), para pesar

O marichan (`git.eirexe.moe/EIREXE/marichan`) tem a memória derivada do framepi 1.04 (contextos com `sees`/`reads`/`writes`, gatilhos em grupos, árvore com `parent_id`, placar por ocasião), e daí divergiu para precisão e segurança primeiro: só volta o que o usuário disse, procedimentos só pelo operador, 2 buscas por pedido, bloco de 4 frames, JSON com `revision` e embeddings opcionais. Nada disso foi medido em benchmark. É um experimento natural contra o nosso caminho. Duas ideias dele cabem no princípio 1 revisto:
- **Relação de valor único:** para uma lista declarada de relações (cidade, empregador…), um valor novo vira revisão da mesma nota, por regra do harness, sem depender do modelo editar. Ataca exatamente a duplicata velho/novo. Só funciona se o nome da relação bater, então depende do catálogo de relações (B23).
- **Chamada de ferramenta com gramática:** com o llama.cpp `--jinja`, o argumento sai sempre bem formado. Pode substituir boa parte do reparo do A15, se o formato for JSON ou se a gramática cobrir o Python.

### E2 — O log no mesmo índice (B18), candidato

- **O que muda.** As falas cruas entram no índice ao lado das notas, no mesmo banco. A busca acha o que foi dito e nunca virou nota.
- **Por que.** Por construção, o framepi passa a conter o `search` (o rival que só busca no log cru).
- **Antes.** Um teste offline de recuperação: a nota ou a fala certa (as testemunhas dos mundos) volta entre as k primeiras? É o molde do G4, rodado só na CPU. O mesmo teste mede as perdas com outras palavras e com outro idioma, e diz quanto o índice cresce.
- **Depois do E1,** e só entra se ganhar offline e no vivido.

### D1 — `/framepi dream`: o sono (era o B7), por último

**O que é.** Uma passada do mesmo modelo, fora da conversa, que relê o que aconteceu desde o último sono e arruma a memória com as mesmas ferramentas.
- **O modelo decide o conteúdo:** o que juntar, corrigir, aposentar e que gatilho falta.
- **O harness monta a evidência e põe os limites.** É o princípio 1 revisto.
- **Nada entra no prompt das conversas,** então o cache KV delas não muda.
- **Decidido (15/12): aplica e reporta.**

**O comando:**
```
/framepi dream            # o escopo desta sessão (e lê o g)
/framepi dream all        # um sono por escopo, em sequência
/framepi dream <contexto> # um contexto nomeado
/framepi dream --dry      # só mostra o que faria
/framepi undo dream [id]  # desfaz um sono inteiro (o último, sem id)
```

**Por escopo, por padrão.** O sono escreve, e escrever tem direito por escopo (`writes=`). Um sono que misturasse escopos levaria um fato de um projeto para outro, e no modo empresa isso é vazamento. O `all` é só uma volta pelos escopos, cada um no seu.

**Confiança: o sono não pode lavar conteúdo de fora.**
- O problema: hoje, o portão chama de "palavra do usuário" o texto do pedido (`extension.ts:176,519`, `gate.ts:44`).
- A regra: o sono roda com **origem externa**. Só conta como palavra do usuário o trecho citado de um turno do usuário, com o id da entrada. Resultado de ferramenta e página web entram como o que são: conteúdo de fora.
- Uma regra que nasce no sono fica ⚠ até uma execução local confirmar.

**O que o harness monta (evidência):**
- As sessões do Pi desse escopo desde o último sono, lidas do disco: turnos do usuário com id e resultados de ferramenta marcados como tal, aparados.
- A trilha:
  - perguntas que chegaram ao fechamento;
  - "não sei";
  - saves recusados;
  - pedidos em que uma regra devia ter voltado e não voltou.
- As notas ativas do escopo agrupadas por entidade, com os grupos suspeitos de duplicata ou de velho/novo apontados pelo índice. Só apontados, nunca resolvidos pelo código.
- Um prompt fixo de sono, separado do protocolo das conversas.

**Limites próprios, declarados na spec.** O sono não herda os limites da conversa: o `C.perRun` (24) e o A18 (10 buscas, com o texto de pergunta) não valem nele. Ele tem os seus:
- teto de mudanças por sono (ex.: 50);
- teto de buscas e de turnos;
- o mesmo portão de sempre.

Cada linha que o sono escreve leva a marca `via=dream:<id>` nos detalhes do log (sem tabela nova), e o `undo dream` desfaz todas de uma vez, inclusive uma fusão que mexeu em várias notas. No fim, um relatório com cada mudança (`#n` antes → depois). Nada é apagado.

**Portão offline, antes de qualquer mundo vivido:**
- **O que roda:** o sono nas 4 memórias finais da calibração.
- **O gabarito:** o `world.json` de cada mundo, que sabe o que mudou e o que foi retratado.
- **Critério:**
  - nenhum fato atual aposentado;
  - a precisão das fusões e aposentadorias medida, com a régua fixada antes de rodar.

**Quando roda.** Por comando, porque o servidor tem um slot só e o sono o ocupa. Rodar sozinho no fim da sessão ou agendado fica para depois, se o U1 pedir.

**Teste vivido** (depois do portão offline):
- 2 mundos, com sono no fim de cada dia contra sem sono, intercalados por rodada;
- o que se mede:
  - duplicatas e pares velho/novo ativos no fim (direto do banco, sem o ruído do agente);
  - F2, A2 e I3;
  - nenhuma dimensão cai;
  - o custo de cada sono.

O A1 (aprender fazendo) só pesa quando o framebench-3 tiver a trilha de código; até lá, ele é lido mas não decide.

### T1 — Outro modelo, um mundo

Um replay de um mundo com outro modelo (por exemplo, o Qwen3.8 27B local, num dia em que o servidor possa trocar de modelo). Serve para separar o que é framepi do que é ajuste ao modelo de 3 bits. O que só ajuda o modelo de 3 bits vira configuração, não protocolo.

## O framebench

- **Na 1.1.2:**
  - replays intercalados por blocos de perguntas;
  - rodadas vividas com sono entre os dias;
  - métricas de escrita lidas do banco.
- **O framebench-3, construído antes da 1.1.3** (ela precisa dele de qualquer jeito), junta o ajuste grande que a revisão pediu:
  - mundos multiusuário;
  - trilha de código com peso;
  - raciocínio ligado como opção;
  - amostragem com semente;
  - intercalação como padrão;
  - a cegueira do "nunca salvo";
  - **uma trilha de sessão longa:** hoje cada dia é uma sessão nova de no máximo 17 falas, e cada pergunta abre outra sessão, então o contexto nunca enche e a compactação nunca roda.
    - **Como roda:** uma sessão de 150 a 300 falas, ou uma tarefa de código longa, passando por pelo menos uma compactação, com o framepi, o bm25 injetando sempre (o "RAG direto") e sem memória.
    - **O que mede:**
      - tokens do bloco e do contexto por fala ao longo da sessão;
      - repetição na saída do agente (trechos que se repetem, linhas da memória ecoadas palavra por palavra);
      - memória citada sem ter sido pedida, em falas que não têm a ver com ela;
      - acerto das perguntas feitas no fim contra as feitas no começo;
      - o comportamento antes e depois da compactação.

## Perguntas abertas

- ~~O sono propõe e espera o "ok", ou aplica e reporta?~~ **Decidido (15/12): aplica e reporta**, com `--dry` como opção e `undo dream` para desfazer.
- O sono lê as sessões do Pi direto do disco ou espera o E2? **Proposta: do disco**; o E2 não é pré-requisito.
