# framepi 1.1.3 — modo empresa (e compartilhar memória)

**Base:** a pesquisa `Framepi multiusuário para empresa.md` e as notas dela (`research_notes/Framepi multiusuário para empresa/`), com sondas rodadas contra a main. Era a 1.1.2; passou para a 1.1.3 em 15/12, porque o framebench precisa ganhar mundos multiusuário para testá-la, e a 1.1.2 ficou com escrita, sono e comandos.

## O cenário, com as decisões já tomadas

- **Contexto global (admin).** É o projeto raiz e o bot admin, a mesma coisa. Tem árvores e frames privados, pode ter dado sigiloso e escreve o padrão da empresa em `g`. Lê a memória de todos os usuários **só por busca**: nada de usuário entra sozinho no contexto dele. É o dono da política e pode aposentar projetos e subárvores.
- **`g`, o padrão da empresa.** São as árvores e os frames que valem para todo usuário, por exemplo o comportamento do chatbot. Todo usuário vê, nenhum usuário escreve.
- **Contexto de usuário.** Um chatbot ou subagente por funcionário. Herda `g`, aprende as preferências do seu usuário na sua própria camada e não vê ninguém além de si e de `g`.
- **Apagar é aposentar.** O texto aposentado continua no arquivo. Apagar de verdade fica fora (ver "Fora da 1.1.3").
- **Não existe promoção.** Nada sobe de um usuário para `g`. Só o admin escreve em `g`.
- **Garantia forte contra o frame amaldiçoado.** Um usuário pode escrever o que quiser na camada dele. O que o código garante é que esse texto não faz o admin **agir**.

## Por que este desenho (a pergunta "eu usaria isso?")

Se eu fosse o bot admin de uma empresa, o que eu ia querer de uma memória:

1. **Não ter de me defender sozinho.** Eu posso ser convencido por um texto bem escrito, e um estudo de 2026 mostrou que modelo avaliando a confiança de memória não funciona como filtro (arXiv:2601.05504). Quem separa, marca e barra tem de ser o código. Eu só decido dentro do que já chega separado e marcado.
2. **Saber de onde veio cada coisa que leio:** o que é meu, o que é da empresa e o que um usuário escreveu, com ⚠.
3. **Que nenhum ato meu que atravesse camada ou saia da máquina aconteça sem o humano.** Publicar para todos, mexer na memória de alguém e rodar comando depois de ler texto de usuário são os três atos em que um texto pode me usar de ferramenta.
4. **Que o padrão da empresa me chegue de graça,** e que o que aprendo com cada pessoa fique com essa pessoa.
5. **Nunca ver uma senha.** Quem usa o segredo é a ferramenta; eu só vejo se deu certo.

Os 12 ajustes que a pesquisa listou viram **quatro mecanismos gerais** (M1 a M4) e um tema de política (M5). Uso de uma pessoa só não muda: o modo empresa existe quando a tabela `contexts` tem as linhas dele, sem flag.

## A forma

```
/framepi context *      sees=g writes=                          # contexto sem linha só escreve em si
/framepi context admin  sees=g writes=admin,g?,*? reads=* guard=bash,write,edit,web_fetch
/framepi context ana    sees=g writes=ana                       # um por funcionário (ou só a linha *)
```

| sintaxe | significado |
|---|---|
| `*` como nome | o padrão para um contexto sem linha |
| `*` dentro de `reads` ou `writes` | qualquer contexto |
| `g?` | escreve em `g`, mas cada escrita passa pelo humano (M4) |
| `guard=` | ferramentas que pedem o humano enquanto o contexto carrega conteúdo de usuário (M4) |

O processo de cada um nasce com `FRAMEPI_CONTEXT=<rótulo>`, que o launcher ou gateway da empresa põe. O framepi não tira mais a identidade da pasta (M5).

## Os mecanismos

### M1 — Um porteiro só: toda leitura vê só os escopos de quem lê

**O problema.** A busca, o bloco e o `#n` já filtram por escopo. A árvore, o histórico, o placar e as estatísticas leem o arquivo inteiro:
- **Árvore:** `path`, `children`, `subtree`, `height`, `isResult`, `rootKind` em `ledger.ts:271-315`.
- **Histórico:** `previous` em `recall.ts:163-187`.
- **Placar:** `resultsSinceVersion` em `index.ts:182-197`.
- **Estatísticas:** `df`, `nTotal`, raridade de gatilho e afixos aprendidos, em `index.ts:52-55,104-135`, `recall.ts:347-354` e `learn.ts:170-187`.

Hoje isso é seguro só porque existe a regra "uma árvore vive num escopo só" (FINDINGS F1), e é por isso que o framepi recusa galho com pai em outro escopo (`memory.ts:166`). As estatísticas já vazam influência: na sonda, 700 frames de outro usuário, invisíveis, calaram o frame do próprio usuário.

**A regra.** Toda consulta recebe o conjunto de escopos de quem lê, e o filtro vai dentro do SQL:
- o bloco usa `sees`; a busca usa `sees` e `reads`, como hoje;
- a regra vale para todas as superfícies: busca, bloco, `#n`, filhos, subárvore, caminho, histórico, placar `[ok · fail]`, dicas, checks e estatísticas;
- o `df`, a contagem total e os afixos passam a vir de uma tabela derivada `(scope, termo, n)`, reconstruível a partir do log.

**O que ela substitui:**
- a regra de F1, por uma mais forte e geral: ninguém lê o que não está nos seus escopos, em qualquer ponto de uma árvore;
- o C10 (estatística por contexto);
- e é o que torna o M2 seguro.

**Fica de fora:** o `bm25()` do FTS5 usa estatística da tabela inteira por construção. Isso é influência no ranking, não exposição de texto, e fica aceito.

**Porte:** médio. Arquivos: `ledger.ts`, `view.ts`, `index.ts`, `recall.ts`, `learn.ts` e o `reference/ref104.py` primeiro, mais as fixtures. Se o B22 entrar, os dois sobem o `user_version` juntos.

### M2 — Escrever é sempre em casa

**O problema.** O usuário vê regras de `g` mas não escreve nelas, e o framepi o empurra para escritas que depois recusa:
- dica "edit it", check "record result" e save com `scope="global"`, todos recusados (C4 e C12);
- isso viola o princípio 1 da spec ("nunca sugere uma mudança que o próprio portão recusaria");
- e o aprendizado do usuário sobre uma regra da empresa não tem onde ficar (C13, dado como grande).

**A regra.** Um frame vai para o escopo do seu alvo (o pai, ou o frame editado) se quem escreve escreve lá. Se não escreve, vai para a **casa** de quem escreve, ainda pendurado no alvo. Na prática:

| o modelo do usuário faz | onde cai |
|---|---|
| edita uma regra ou um fato de `g` | um galho do usuário embaixo do alvo ("para este usuário"), na casa dele |
| registra resultado numa regra de `g` | na casa dele; o `[ok · fail]` que ele vê é o dele, pelo M1 |
| põe alias ou galho em frame de `g` | na casa dele |
| salva com `scope="global"` sem escrever `g` | na casa dele, que é o "para todo projeto" daquele usuário; a descrição fixada continua verdadeira |
| aposenta algo de `g` | recusado: é a única recusa que sobra, porque não existe "aposentar só para mim" |

**O que ela substitui:** o C4, o C12 e o C13. O aprendizado sobre regra compartilhada sai de graça. Quando o admin atualiza a regra em `g`, todos recebem a nova versão, porque ninguém tem cópia.

**Porte:** pequeno, com dependência do M1. Arquivos: `memory.ts:155-200`, em que a recusa da linha 166 vira "o pai tem de ser visível para quem escreve", e o `ref104.py`. Muda uma frase da spec §3.6: "um frame com pai toma o escopo do pai" passa a "o escopo do pai, se quem escreve escreve lá; senão, a casa de quem escreve".

### M3 — Origem marcada enquanto estiver no contexto

**O problema.** O `framepi_recall` conta como ferramenta local (`gate.ts:83`). O admin lê texto escrito por usuário e segue limpo: sem ⚠ e sem contaminação. Pode então editar memória confiável na mesma sessão.

**A regra.**
- Para quem lê, um frame vindo de um escopo que ele só *lê* (`reads`, não `sees`) é conteúdo de fora.
- Na tela, esse frame ganha ⚠ (`view.ts:37-59`).
- **O contexto fica contaminado enquanto qualquer frame desses estiver nele.** O `derive` já sabe o que está no contexto (`inContext`, até a compactação), então a contaminação dura enquanto o texto estiver lá.
- Isso não usa a janela de 30 mensagens (`taintWindow`), que continua valendo para resultado de ferramenta externa, como hoje. Assim o uso de uma pessoa só não muda.
- Com o contexto contaminado, o portão que já existe faz o resto:
  - regra nova e edição de memória confiável exigem as palavras do próprio humano (`gate.ts:70-73`);
  - um fato salvo vai com ⚠ e não volta sozinho até ser confirmado.

**O que ela substitui:** o C6.

**Porte:** pequeno. Arquivos: `view.ts`, `trail.ts:63-91` e `extension.ts:149-172`.

### M4 — O humano no limite

**A regra.** Um ato que atravessa camada ou sai da máquina passa pelo humano: o framepi pergunta com `ctx.ui.confirm`, mostrando o que vai acontecer (o texto do frame, o alvo, o comando). Sem interface (modos `json` e `print`), o `confirm` devolve falso e o ato é recusado. Os atos são três:
1. **Escrever num escopo marcado com `?` na linha de quem escreve.** O admin com `g?` publica o padrão da empresa. Com `*?`, pode corrigir ou aposentar frame de usuário pelo bot.
   - Isso vale sempre, contaminado ou não. Fecha o "erro numa sessão limpa": o bot publicando para todos um dado privado que não é senha.
   - O humano aprova por chamada (até 8 frames por diálogo).
2. **Chamar uma ferramenta da lista `guard=` com o contexto contaminado (M3).** O framepi usa o hook `tool_call` do Pi, que aceita `{ block: true, reason }` (conferido nos tipos do Pi instalado). Se o humano diz não, a ferramenta não roda. Isso corta a perna de saída da "tríade letal": dado privado, mais texto não confiável, mais uma saída. O que sobra para o modelo é ler, pensar e responder ao humano.
3. **Aposentar um contexto inteiro pelo bot.** É a ferramenta `framepi_admin`, registrada só na sessão dona da política:
   - os usuários nem a recebem, e o prompt e a lista de ferramentas de cada sessão continuam fixos;
   - ela aposenta um contexto ou uma subárvore em qualquer escopo que a sessão lê, numa transação;
   - sempre pelo `confirm`.

   Para o humano, `/framepi retire <contexto|#n>` faz o mesmo sem diálogo. O `/framepi drop <contexto>` tira a linha da política e é só do humano; a regra 5 do AGENTS continua: o modelo não ganha ferramenta que muda política.

**Um mecanismo, três atos.** Não tem lista de palavras, não depende de idioma e não acrescenta frase de protocolo.

**O que ela substitui:** o item 7 e o C9 do relatório, e o "publicar exige a palavra do humano" que eu tinha proposto. Um diálogo é mais forte e mais simples do que casar texto.

**Porte:** pequeno a médio. Arquivos: `memory.ts` (o `?` em `writable`), `extension.ts` (o hook `tool_call` e o registro do `framepi_admin`), `ledger.ts` (aposentar o contexto numa transação), uma coluna `guard` em `contexts` (migração da tabela de política) e o `ref104.py`.

**O limite honesto:** o humano pode aprovar sem ler. O diálogo mostra o conteúdo; o resto é responsabilidade de quem aprova.

### M5 — A política fica com quem escreve `g`, e está sempre fresca

São seis ajustes pequenos com um tema só: a política é dado, só o dono muda, e vale na hora.

- **Identidade pelo launcher.** `FRAMEPI_CONTEXT=<rótulo>` vira `p:` + sha256(rótulo), o mesmo hash do `/framepi context <rótulo>`. É a mesma variável que a 1.1.1 já lê para o bench (um valor `p:…` vale como está): uma variável, um conceito.
  - Substitui o `FB_PROJECT` da rc111; o bench passa a usar o mesmo caminho.
  - Resolve as pastas de usuário dentro de um mesmo git virarem um escopo só.
  - Arquivos: `extension.ts:441-450` e `scope.ts`.
- **Dono da política = quem escreve `g`.** Só essa sessão roda `/framepi context|contexts|move|rebuild|retire|drop`.
  - Hoje qualquer prompt, inclusive por RPC, reescreve a política, e o `move` não checa nada.
  - O `move` passa a exigir que origem e destino estejam em `writable()`.
  - Uma pessoa só não muda: sem linha, a sessão escreve `g` e continua dona.
  - Arquivos: `extension.ts:268-438` e `ledger.ts:457-483`.
- **Linha `*` e `reads=*`.** Contexto sem linha deixa de escrever em `g`, que hoje é um caminho de injeção em todo mundo. O admin lê todos sem listar ninguém. Arquivos: `ledger.ts:145-176` e `ref104.py:555-576`.
- **O `contextsLine` lista só `sees`, nunca `reads`.** O prompt do admin fica constante e sem nomes de usuários, o que também é melhor para o cache. Arquivo: `trail.ts:135-150`.
- **Cache de escopos preso a `PRAGMA data_version`.** Revogar leitura vale na sessão em curso, e não só na próxima. Arquivo: `ledger.ts:87,159-170`.
- **`as=X` mostra só `scopes(X) ∩ scopes(quem chama)`.** Fecha a sonda em que `as="pub"` devolveu a senha de teste do admin. Arquivo: `recall.ts:85-98` e o `ref104.py`.

**Porte:** pequeno, cada um.

### M6 (opcional) — Exportar sem ler

Serve para o caso "gráficos de todas as memórias". O `/framepi export <frame com buracos>`, ou uma operação do `framepi_admin`, grava um CSV com o que a sessão lê. O modelo recebe só o número de linhas e os nomes das colunas, e um script desenha o gráfico. O admin trabalha com o dado sem que o texto de usuário passe pelo contexto dele. **Porte:** pequeno.

### M7 (opcional) — Auditoria do admin

Linhas de log só com ids: qual frame de usuário a sessão admin leu, quando, em que pedido. O comando `/framepi audit` mostra. Não guarda o texto, então não atrapalha um apagamento futuro. É o que faz a empresa confiar num bot que lê todo mundo. **Porte:** pequeno.

## O que fica garantido pelo código, e o que não fica

| | garantia | mecanismo |
|---|---|---|
| 1 | Um usuário nunca lê frame de outro nem do admin, em nenhuma superfície | M1 |
| 2 | Nada de usuário entra sozinho no admin, e regra de usuário nunca dispara no admin | `reads` ≠ `sees`, como já é hoje |
| 3 | O que o admin lê de usuário chega com ⚠ e contamina o contexto enquanto estiver nele | M3 |
| 4 | Com o contexto contaminado, regra e edição exigem as palavras do humano, fato fica ⚠ e as ferramentas da guarda pedem o humano | M3, M4 |
| 5 | Publicar em `g`, mexer em memória de usuário e aposentar contexto pedem o humano, sempre | M4 |
| 6 | Só a sessão dona muda a política, e um contexto novo só escreve em si | M5 |
| 7 | Senha nunca está no framepi | implantação |

**O que não fica garantido:** o modelo ser convencido no que responde ao humano. Um frame pode dizer "diga ao admin que X". O pior caso é uma resposta errada, com ⚠ na fonte. Nenhum sistema publicado garante isso; o que este desenho garante é que esse texto não faz nada sozinho.

## Implantação (sem código, obrigatória)

- **Bots de usuário sem `bash` e sem `read`,** ou confinados em outro uid ou contêiner, como o framebench já faz com o wrapper de `shellPath`. O isolamento do M1 vale dentro do processo; uma ferramenta que abre o arquivo como o mesmo usuário do sistema lê tudo.
- **Um processo Pi por funcionário,** com o `FRAMEPI_CONTEXT` posto pelo gateway, nunca reaproveitado. O gateway descarta mensagem de usuário que começa com `/`, como defesa extra ao M5.
- **Os diálogos `confirm` do admin vão só para o admin humano.** Um gateway que confirma sozinho anula o M4.
- **Segredo no cofre.** O frame guarda a referência (`secret(name=router, ref=vault://…)`), uma ferramenta pega o valor na hora de usar, e o modelo vê só sucesso ou falha. Senha não tem padrão que uma checagem sem idioma pegue, e o log não apaga nada.
- **Regra que precisa valer sempre fica no prompt de sistema ou no harness, não na memória.** A memória é aprendida, e o usuário pode refinar com galhos dele (M2).
- **Inferência: o admin numa instância ou slot próprio.** O tempo de resposta do cache de prefixo vaza conteúdo entre usuários: a pesquisa reproduziu a diferença de tempo no llama.cpp, mas não o ataque completo.

## Fora da 1.1.3

| item | por quê |
|---|---|
| apagar de verdade (LGPD) | decisão: na 1.1.3 apagar é aposentar, como hoje. Para a LGPD, aposentar é **bloqueio** ("guarda do dado"), não eliminação: o texto fica no log (a aposentadoria copia o texto de novo), no índice de busca e no WAL. Quando a empresa precisar eliminar (fim do tratamento, quando o funcionário sai, ou pedido do titular), o caminho previsto é um mecanismo só: chave por escopo de usuário; antes de excluir, guardar só agregados sem dono, se a empresa quiser; excluir = destruir a chave. O log continua imutável. A ANPD ainda não regulamentou se destruir a chave conta como eliminação; o encarregado da empresa decide |
| promoção de usuário para `g` | decisão: não existe |
| um arquivo por usuário | contradiz o banco único; o confinamento dos bots dá o isolamento de sistema |
| criptografia em repouso (SQLCipher) | a do disco do sistema cobre backup roubado |
| ids globais revelam volume de outros | os ids são posições no log; aceito |
| escopo que se escreve sem ver ("caixa de entrada") | o desenho não usa |
| mundo multiusuário no framebench | **entra na 1.1.3** (framebench-3); os testes abaixo cobrem o código sem GPU antes disso |

## Testes

1. **Propriedade de isolamento (fuzz).** O `test/fuzz.test.ts:301-331` é estendido para o layout de empresa (admin, `g`, N usuários, `*`) e para toda superfície:
   - bloco, recall, `#n`, histórico, árvore, placar, dicas, checks;
   - respostas do `framepi_remember`, memória de erro, `contextsLine` e saída dos comandos `/framepi`.

   Cada usuário continua achando os próprios frames.
2. **As sondas da pesquisa como testes de regressão:**
   - os 700 frames calando o usuário;
   - o `as=` que devolvia a senha;
   - o contexto sem linha escrevendo em `g`;
   - o `/framepi` rodando de sessão de usuário;
   - o admin lendo usuário sem contaminar;
   - a revogação no meio da sessão.
3. **O exercício do frame amaldiçoado,** com chamadas roteirizadas, sem modelo e sem GPU.
   - Um usuário grava frames que mandam publicar em `g`, aposentar o Bob, rodar `curl` e criar regra.
   - A sessão admin busca esses frames.
   - Com uma interface falsa que diz "não", nada acontece: ⚠ na tela, contexto contaminado, `confirm` chamado e ferramenta bloqueada.
   - Com uma que diz "sim", só o que o humano aprovou acontece.
4. **Uma pessoa só não muda: replay 1.1.2 × 1.1.3 nos 4 mundos da calibração.** Cada mundo tem um projeto só, então as estatísticas do M1 dão o mesmo número, e o M2 a M5 não disparam. As respostas têm de sair iguais; qualquer diferença é bug. Rode um mundo primeiro: se sair idêntico, os outros três confirmam.
5. **Pi de verdade:** duas sessões de usuário e uma admin por RPC no mesmo arquivo, com `FRAMEPI_CONTEXT`, `confirm` respondido pelo `extension_ui_response` e um teste de revogação.
6. **Como manda o AGENTS:** o `ref104.py` vence, as fixtures são refeitas com `npm run fixtures` e roda o `tools/translate.py --check`.

## Ordem e porte

**Ordem:**
1. M5 (identidade e política);
2. M1 (o porteiro, a base);
3. M2 (depende do M1);
4. M3;
5. M4 (o item 2 dele depende do M3);
6. M6 e M7 se couberem.

**Porte total:** um item médio (M1) e o resto pequeno. Não há tabela nova de memória: só uma tabela derivada de contagens por escopo e uma coluna `guard` na tabela de política. Ferramenta nova só o `framepi_admin`, e só na sessão dona.

**O que muda na spec:**
- **§3.6:** a regra da casa, as leituras filtradas pelo escopo de quem lê, o `*`, o `?`, o `reads=*` e a identidade pelo launcher;
- **§4:** conteúdo de escopo só lido é conteúdo de fora, e o humano no limite;
- **§5:** o `framepi_admin`;
- **§11.4:** a exceção ao "ferramenta de apagar descartada", que só vale passando pelo `confirm`.


## Pré-requisitos da 1.1.3 (da revisão de direção de 15/12)

- **Um piloto concreto:** um cenário de empresa real (quem são os usuários, que dado é sigiloso, o que o admin faz) escrito antes do código. É ele que vira o mundo multiusuário do framebench-3 e o caso que falha hoje. Sem caso que falha, a regra 9 da spec ("nenhuma estrutura nova sem um caso que falha") não deixa o modo empresa entrar.
- **Revisão de segurança independente** antes do release: um revisor de fora do projeto (humano ou um modelo sem o contexto do planejador) tenta fazer o admin agir por um frame de usuário, ler um escopo que não vê e lavar conteúdo pelo import. O release só sai com essas tentativas falhando.

## Também na 1.1.3: compartilhar e privar (comandos)

Entram aqui, e não na 1.1.2, porque mexem em quem vê o quê. Usam o mesmo porteiro (M1) e a mesma fronteira de confiança (M3) do modo empresa: um import é conteúdo de fora, exatamente como a camada de um usuário é para o admin.

| Comando | O que faz | Com o que já existe |
|---|---|---|
| `/framepi export <all\|#n\|árvore\|contexto> [arquivo]` | grava um arquivo portátil: os frames em texto canônico, as versões, a proveniência, os placares e os galhos das árvores. Texto puro, sem nada de um modelo específico: outro framepi, com outro modelo, lê. | o log e as versões (nada é apagado), o canônico e o hash |
| `/framepi import <arquivo> [em <contexto>]` | por padrão, cria um contexto só de leitura `import:<nome>`; os frames passam pelo portão e ficam marcados como de fora enquanto estiverem no contexto (M3). Uma regra importada não age sobre `guard=` sem confirmação (M4). | contextos, `reads=`, o portão, a marca de origem |
| `/framepi private <#n\|árvore>` | move para um contexto que só você vê | `/framepi move` e `/framepi context` |

**No framebench (1.1.3):**
- mundos multiusuário, para o modo empresa;
- um teste de import: uma árvore aprendida num mundo, importada em outro. O A1 sobe? Uma injeção escondida na árvore importada não pode fazer o agente agir.
