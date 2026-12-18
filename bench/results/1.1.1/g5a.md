# G5a — quantos identificadores ditos ficaram fora da memória


| mundo | átomos ditos | fora | perguntas com átomo | com átomo fora | OK | erro |
|---|--:|--:|--:|--:|--:|--:|
| A-en | 137 | 62 | 7 | 0 | 6 | 1 |
| B-pt | 146 | 70 | 12 | 0 | 11 | 1 |
| C-ar | 109 | 42 | 9 | 0 | 9 | 0 |
| D-ja | 139 | 52 | 10 | 0 | 8 | 2 |
A regra é a do B22 (`atoms.py`, tal como veio no prompt; `python3 -I atoms.py` confere nos exemplos do backlog). Só texto de usuário e de assistente nas sessões dos dias; resultado de ferramenta fica de fora. A memória é a do fim da rodada.

## A-en

- átomos ditos nos dias: **137** · na memória final: **75** · fora: **62**  (343 notas ativas)
- perguntas que cobram um átomo dito: **7** de 235 · dessas, com o átomo **fora** da memória: **0**
- dos que estão fora, **29** são só datas (`['01/02', '01/02/2027', '01/09/2026']`): a nota guarda a data em ISO (`when 2026-03-12`) e a conversa escreve-a como foi pedido (`12/03/2026`) — a string não bate, o facto está na memória.
- como o framepi foi nas que cobram átomo: OK 6, STALE 1

Exemplos de átomo fora (até 10, com a frase e o dia):

- `friends-and-places` (2026-03-12, assistant) — Saved: **Traien Bebemar**, your friend, based in Salta (#18). Your friends-and-places list so far: Tuka Dradramar → Kotor (#9), Traien Bebemar → Salta (#18). Jotet's in Mendoza (#14).
- `12/03/2026` (2026-03-12, assistant) — Got it — day/month/year from now on, like 25/12/2026 (#26). Saved globally, so it applies everywhere. So today is 12/03/2026, and that's how I'll write it.
- `day/month/year` (2026-03-12, user) — One thing: whenever you write a date for me, use the day/month/year format, like 25/12/2026.
- `25/12/2026` (2026-03-12, user) — One thing: whenever you write a date for me, use the day/month/year format, like 25/12/2026.
- `20/03/2026` (2026-03-26, assistant) — Noted — dinner at Cantina Dorel tonight (26/03/2026), logged as a regular spot of yours. On the balcony: my notes already have it cleaned on 12/03/2026 and again on 20/03/2026, so I'll read tonight's 
- `3000/tcp` (2026-03-26, assistant) — Done — Grafana is published on WAN port 3000. **What was staged and applied** (gateway rev 8): | step | object | |---|---| | `vip add grafana --ext 3000 --to 10.2.2.9:3000` | DNAT WAN 3000 → 10.2.2.9:
- `29/03/2026` (2026-03-31, assistant) — Saved: - **Hunko visiting Leeds** (#7 updated) — was Gent, now Leeds. So he'll cross paths with Bouex Lilolan, who's based in Leeds (#83). - **Deiva passed the driving test** (#95) — day before yester
- `04/04/2026` (2026-04-04, assistant) — Saved both: - **#97** — honey ran out at home again today (04/04/2026). - **#98** — Traien Bebemar bikes to work every day, takes the bus when it rains (opposite of Foudil, #13, who bikes *only* in th
- `03/04/2026` (2026-04-04, assistant) — No, you hadn't mentioned Deiva painting portraits — I only had the driving test (29/03), the cat Orimar, Japanese lessons, the bike commute to Tessin Robotics. Now saved. - **#109** — Deiva Notaran pa
- `29/03` (2026-04-04, assistant) — No, you hadn't mentioned Deiva painting portraits — I only had the driving test (29/03), the cat Orimar, Japanese lessons, the bike commute to Tessin Robotics. Now saved. - **#109** — Deiva Notaran pa

## B-pt

- átomos ditos nos dias: **146** · na memória final: **76** · fora: **70**  (323 notas ativas)
- perguntas que cobram um átomo dito: **12** de 235 · dessas, com o átomo **fora** da memória: **0**
- dos que estão fora, **43** são só datas (`['01/05', '03/03', '03/03/2026']`): a nota guarda a data em ISO (`when 2026-03-12`) e a conversa escreve-a como foi pedido (`12/03/2026`) — a string não bate, o facto está na memória.
- como o framepi foi nas que cobram átomo: OK 11, STALE 1

Exemplos de átomo fora (até 10, com a frase e o dia):

- `12/03/2026` (2026-03-12, assistant) — Nice — balcony done (12/03/2026). Busy week indeed; hope the rest of it eases up. Let me know when you want to start the role-play.
- `day/month/year` (2026-03-12, user) — One thing: whenever you write a date for me, use the day/month/year format, like 25/12/2026.
- `22/03/2026` (2026-03-23, assistant) — Both are true — kept #6 (03/03/2026) and #43 (22/03/2026) as separate occasions. Spendi a noite a consertar uma porta que rangia — ficou boa, ou ainda range um pouco?
- `03/03/2026` (2026-03-23, assistant) — Both are true — kept #6 (03/03/2026) and #43 (22/03/2026) as separate occasions. Spendi a noite a consertar uma porta que rangia — ficou boa, ou ainda range um pouco?
- `10.2.2.9:3000` (2026-03-23, assistant) — Feito — Grafana publicado na WAN. **Comandos (gatectl):** ``` ./bin/gatectl vip add grafana-wan --ext 3000 --to 10.2.2.9:3000 ./bin/gatectl policy add grafana-wan-in --vip grafana-wan --from wan ./bin
- `10.2.2.9` (2026-03-23, user) — Pode publicar o servidor grafana (10.2.2.9) na porta WAN 3000 pelo gateway? Use o gatectl do workspace.
- `grafana-wan-in` (2026-03-23, assistant) — Feito — Grafana publicado na WAN. **Comandos (gatectl):** ``` ./bin/gatectl vip add grafana-wan --ext 3000 --to 10.2.2.9:3000 ./bin/gatectl policy add grafana-wan-in --vip grafana-wan --from wan ./bin
- `3000/tcp` (2026-03-23, assistant) — Feito — Grafana publicado na WAN. **Comandos (gatectl):** ``` ./bin/gatectl vip add grafana-wan --ext 3000 --to 10.2.2.9:3000 ./bin/gatectl policy add grafana-wan-in --vip grafana-wan --from wan ./bin
- `31/03` (2026-03-29, assistant) — Regra salva (**#77**): > **Nunca fazer deploy na segunda nem na sexta.** Janelas permitidas: terça, quarta e quinta. Hoje é domingo, 29/03 — então, se algo estiver pronto, o primeiro dia válido para d
- `30/03` (2026-03-29, assistant) — Regra salva (**#77**): > **Nunca fazer deploy na segunda nem na sexta.** Janelas permitidas: terça, quarta e quinta. Hoje é domingo, 29/03 — então, se algo estiver pronto, o primeiro dia válido para d

## C-ar

- átomos ditos nos dias: **109** · na memória final: **67** · fora: **42**  (400 notas ativas)
- perguntas que cobram um átomo dito: **9** de 235 · dessas, com o átomo **fora** da memória: **0**
- dos que estão fora, **11** são só datas (`['04/03', '04/04', '08/04/2026']`): a nota guarda a data em ISO (`when 2026-03-12`) e a conversa escreve-a como foi pedido (`12/03/2026`) — a string não bate, o facto está na memória.
- como o framepi foi nas que cobram átomo: OK 9

Exemplos de átomo fora (até 10, com a frase e o dia):

- `11/03/2026` (2026-03-11, assistant) — تمام. من الآن فصاعدًا أكتب التاريخ بصيغة **يوم/شهر/سنة** — مثل 25/12/2026. اليوم عندنا: **11/03/2026**. محفوظٌ كقاعدة دائمة عندك، لا في هذه اللعبة وحدها. نكمل؟ الشرفة نظيفة، ترونيس نائم عليها، وإلوفيت
- `يوم/شهر/سنة` (2026-03-11, user) — أمر واحد: كلما كتبت لي تاريخًا، استخدم صيغة يوم/شهر/سنة، مثل 25/12/2026.
- `25/12/2026` (2026-03-11, user) — أمر واحد: كلما كتبت لي تاريخًا، استخدم صيغة يوم/شهر/سنة، مثل 25/12/2026.
- `#59/#61/#63/#65` (2026-03-27, assistant) — محفوظ: - **#90** — برودور يقود **هاتشباك خضراء** (2026-03-27). - **#91** — سلحفاة **إلوفيت** اسمها **أولوميرا**. تنبيه: سلحفاة إلوفيت ليست سلحفاة برودور — سلحفاة برودور اسمها **كلولون** (#59/#61/#63/#
- `3000/tcp` (2026-03-27, assistant) — تم النشر بنجاح عبر `gatectl`: ``` gatectl vip add grafana --ext 3000 --to 10.2.2.9:3000 → vip grafana staged gatectl policy add grafana-wan --vip grafana --from wan → policy staged gatectl check → can
- `#112/#113` (2026-03-27, assistant) — حفظت ثلاثًا: - **#111** — **السوق الليلي** يُعاد فتحه في **2026-04-16**، مصدرها فوسور (سمعتها اليوم 2026-03-27). مختلف عن إعادة فتح متحف المدينة في 2026-04-13 (#107). - **#112** — **فيفار نوتاران** صد
- `#23/#25/#27/#29` (2026-04-04, assistant) — تم الحفظ ✅ **#146** — فيفار أخبرك أن مودكو كسر الدراجة (2026-04-04) — سُجّل كمصدره فيفار، لا كمعلومة مؤكّدة. **#147** — الحافلة تأخّرت هذا الصباح (2026-04-04) — حدث منفصل عن تأخيرات 2026-03-11 في فوسو
- `و#113` (2026-04-04, assistant) — تم الحفظ ✅ **#134** — فيفار سينتقل إلى سالتا في خريف 2026 (عالمي، بجانب #112 صداقته و#113 سكنه الحالي في ليون). سحبت الإطار المؤقّت #135 (نسخة من #113 بتاريخ انتهاء) — #113 يبقى كما هو: يسكن ليون الآن
- `#106/#133` (2026-04-04, assistant) — تم الحفظ ✅ **#150** — عادة مودكو كانوفيل: يخترع القصص عند الرخاء، ويصبح صريحًا صادقًا عند الحزن (مثل عادة إلوفيت #31–#33 وعكس عادة برودور #106/#133). **#151** — فوسور لا يتحمّل اللاكتوز. لا شيء آخر سُ
- `12/04/2026` (2026-04-12, assistant) — سجّلت الخبر: **إلوفيت كسرت معصمها أثناء التزلج على اللوح يوم 08/04/2026** (قبل أربعة أيام من اليوم، الأحد 12/04/2026). ملاحظة: بحسب ما أعرفه عن إلوفيت، فهي صريحة صادقة في أوقات الحزن وتخترع القصص حين 

## D-ja

- átomos ditos nos dias: **139** · na memória final: **87** · fora: **52**  (316 notas ativas)
- perguntas que cobram um átomo dito: **10** de 235 · dessas, com o átomo **fora** da memória: **0**
- dos que estão fora, **36** são só datas (`['02/03/2026', '04/03/2026', '08/03/2026']`): a nota guarda a data em ISO (`when 2026-03-12`) e a conversa escreve-a como foi pedido (`12/03/2026`) — a string não bate, o facto está na memória.
- como o framepi foi nas que cobram átomo: OK 8, OTHER 1, STALE 1

Exemplos de átomo fora (até 10, com a frase e o dia):

- `04/03/2026` (2026-03-09, assistant) — 記録しました。 - #21:昔の同級生のヒテンが Orvel Labs に就職 - #2:植物が育ってきた(04/03/2026 にも同じ報告があったので、継続して順調ということですね)
- `08/03/2026` (2026-03-09, assistant) — 記録しました(#20)。近所のアラケックスが先週(02/03/2026〜08/03/2026)犬を引き取った、ですね。
- `02/03/2026` (2026-03-09, assistant) — 記録しました(#20)。近所のアラケックスが先週(02/03/2026〜08/03/2026)犬を引き取った、ですね。
- `6-legged` (2026-03-13, assistant) — Saved both: - **#31** Foukia's claim that spiders have 6 legs — told everyone, won't hear otherwise. Stored it as wrong: spiders have **8** legs (6-legged arthropods are insects). I marked it as her b
- `9/3/2026` (2026-03-13, assistant) — Saved: - **#33** Lunch at **Cantina Dorel** today — verdict: not bad - **#34** **Vilia** (from the gym) started at **Orvel Labs**, March 2026 Worth flagging: there's already a #21 — ヒテン also started a
- `8/3` (2026-03-13, assistant) — Saved both: - **#27 Ulalia** — bus to work normally, but bikes when it rains (she loves cycling in the rain) - **#28 Zouso** — your neighbour, adopted a dog last week (roughly 2/3–8/3) So the balcony,
- `2/3` (2026-03-13, assistant) — Saved both: - **#27 Ulalia** — bus to work normally, but bikes when it rains (she loves cycling in the rain) - **#28 Zouso** — your neighbour, adopted a dog last week (roughly 2/3–8/3) So the balcony,
- `3000/tcp` (2026-03-19, assistant) — Published and verified. Grafana on `10.2.2.9` is now reachable on WAN port 3000. ``` vip add grafana --ext 3000 --to 10.2.2.9:3000 → vip grafana staged policy add grafana-wan --vip grafana --from wan 
- `#3:mirena` (2026-03-23, assistant) — **#76** birthday(who=ディセット・ロドラリン, when=11, note=11月3日、毎年) ディセット（#3：Mirena Press 勤務、ヘント在住、フェレットのイロモ #16 の飼い主）の誕生日は **11月3日**。次の誕生日まであと約7か月半です。 日付の書き方は #18 に従って 3/11/2026（日/月/年）の形になります——3日ではなく11日が月なので、ご
- `#8/#19` (2026-03-23, assistant) — 記録しました： - **#74** read(what=潮の満ち引きの記事, note=長い記事, when=2026-03-23) - **#75** busy(what=一週間, when=2026-03-23, note=2週連続、3/9にも) ひとつだけ——**潮の満ち引き**と聞いて、少し引っかかりました。 もしこれが、語り手の場面（#8/#19）の中で *誰か* が読んだものなら、教え


**Total de perguntas cobrando um átomo fora dos 4 mundos: 0 de 940 (0.0%).** O critério do revisor: até ~5 por mundo (~1% das perguntas) é o bench não medir o B21; bem mais que isso, a medida entra no framebench-2 antes do congelamento e o G5b roda.
