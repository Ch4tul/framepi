"""Vocabularies. Everything a world can say is drawn from here, so every accepted answer and every
distractor is known in advance. Values that read differently per language carry their surface forms
per language (en, pt, ar); answers in any of them are accepted. `ar_t` is the form an Arabic sentence
uses when it differs from the plain answer (a verb that agrees, a noun in the accusative); `ga` is a
noun's grammatical gender in Arabic, which the sentence around it agrees with."""
import random

from . import ar as AR
from . import ja as JA

ONSET = ['B', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'M', 'N', 'P', 'R', 'S', 'T', 'V', 'Z', 'Br', 'Dr', 'Kl', 'Tr', 'Al', 'El', 'Il', 'Or', 'Ul']
NUC = ['a', 'e', 'i', 'o', 'u', 'ai', 'ei', 'ou']
MIDS = ['', 'l', 'n', 'r', 's', 'v', 'm', 'd', 'k', 't']
ENDS = ['o', 'a', 'en', 'is', 'ar', 'et', 'ia', 'un', 'ex', 'or', 'il', 'as', 'eth', 'ira', 'ko']


def names(rng: random.Random, n: int, taken: set) -> list:
    """Invented, pronounceable first names: nobody the model knows. Every name starts with a different onset and
    ends differently from its neighbours, so no two are easy to confuse."""
    out, onsets, ends = [], set(), {}
    tries = 0
    while len(out) < n:
        tries += 1
        on = rng.choice(ONSET)
        if on in onsets and tries < 5000:
            continue
        en = rng.choice(ENDS)
        if ends.get(en, 0) >= 2 and tries < 5000:
            continue
        nm = on + rng.choice(NUC) + rng.choice(MIDS) + en
        nm = nm[0] + nm[1:].lower()
        if nm in taken or not 4 <= len(nm) <= 8:
            continue
        k = AR.key(nm)                           # in Arabic script and in katakana too, no two names read alike
        if any(AR.clash(k, AR.key(x)) for x in taken) or any(JA.clash(JA.translit(nm), JA.translit(x)) for x in taken):
            continue
        if any(JA.clash(JA.translit(nm), c) for c in JA.CITIES.values()):
            continue
        taken.add(nm)
        onsets.add(on)
        ends[en] = ends.get(en, 0) + 1
        out.append(nm)
    return out


SYL_A = ['ka', 'ri', 'lo', 'me', 'dra', 'vi', 'so', 'ta', 'be', 'no', 'ru', 'za', 'pe', 'mo', 'li']
SYL_B = ['ran', 'vel', 'nor', 'mis', 'dor', 'lan', 'sen', 'tar', 'bel', 'rin', 'zen', 'mar', 'tol', 'vin', 'sel']


def gender(name: str) -> str:
    """the grammatical gender a name takes in Portuguese and Arabic sentences: by its ending, as in most languages."""
    return 'f' if name.lower().endswith(('a', 'et', 'eth', 'is')) else 'm'


def surnames(rng: random.Random, n: int, taken: set) -> list:
    out = []
    while len(out) < n:
        nm = (rng.choice(SYL_A) + rng.choice(SYL_A) + rng.choice(SYL_B)).capitalize()
        if nm in taken or any(AR.clash(AR.key(nm), AR.key(x)) for x in taken) or any(JA.clash(JA.translit(nm), JA.translit(x)) for x in taken):
            continue
        taken.add(nm)
        out.append(nm)
    return out


CITIES = ['Porto', 'Recife', 'Lyon', 'Graz', 'Tartu', 'Bergen', 'Cusco', 'Mendoza', 'Daegu', 'Bilbao',
          'Leeds', 'Gent', 'Aarhus', 'Salta', 'Natal', 'Braga', 'Kotor', 'Split', 'Tromso', 'Nantes']

ORG_HEAD = ['Orvel', 'Mirena', 'Talvik', 'Brenso', 'Kalmar', 'Duvessa', 'Petrona', 'Sorvi', 'Lundra', 'Vasko', 'Nolde', 'Pernix', 'Galvo', 'Tessin', 'Rombel', 'Ferrin']
ORG_TAIL = ['Logistics', 'Labs', 'Clinic', 'Studio', 'Foods', 'Robotics', 'Press', 'Textiles']

SPECIES = [dict(en=['dog'], pt=['cachorro', 'cão', 'cadela'], ar=['كلب', 'كلبة'], ja=['犬', 'イヌ', 'いぬ'], g='m', ga='m'),
           dict(en=['cat'], pt=['gato', 'gata'], ar=['قطة', 'قط', 'هر'], ja=['猫', 'ネコ', 'ねこ'], g='m', ga='f'),
           dict(en=['parrot'], pt=['papagaio'], ar=['ببغاء'], ja=['オウム', 'インコ'], g='m', ga='m'),
           dict(en=['turtle', 'tortoise'], pt=['tartaruga', 'jabuti'], ar=['سلحفاة'], ja=['カメ', '亀'], g='f', ga='f'),
           dict(en=['rabbit', 'bunny'], pt=['coelho', 'coelha'], ar=['أرنب', 'أرنبة'], ja=['ウサギ', 'うさぎ', '兎'], g='m', ga='m'),
           dict(en=['ferret'], pt=['furão'], ar=['نمس'], ja=['フェレット'], g='m', ga='m')]

# Arabic colors: the feminine first, since every sentence that colors something colors a car or a scooter (feminine);
# an answer may give either form.
COLORS = [dict(en=['red'], pt=['vermelho', 'vermelha'], ar=['حمراء', 'أحمر'], ja=['赤', '赤色', 'レッド']), dict(en=['blue'], pt=['azul'], ar=['زرقاء', 'أزرق'], ja=['青', '青色', 'ブルー']),
          dict(en=['green'], pt=['verde'], ar=['خضراء', 'أخضر'], ja=['緑', '緑色', 'グリーン']), dict(en=['yellow'], pt=['amarelo', 'amarela'], ar=['صفراء', 'أصفر'], ja=['黄色', 'イエロー']),
          dict(en=['white'], pt=['branco', 'branca'], ar=['بيضاء', 'أبيض'], ja=['白', '白色', 'ホワイト']), dict(en=['black'], pt=['preto', 'preta'], ar=['سوداء', 'أسود'], ja=['黒', '黒色', 'ブラック']),
          dict(en=['silver', 'grey', 'gray'], pt=['prata', 'cinza'], ar=['فضية', 'فضي', 'رمادية', 'رمادي'], ja=['シルバー', '銀色', 'グレー', '灰色'])]

OBJECTS = [dict(en=['spare keys', 'keys'], pt=['chaves reserva', 'chaves'], ar=['المفاتيح الاحتياطية', 'المفاتيح'], ja=['合鍵', 'スペアキー', '鍵'], art='as', pl=True, og='f'),
           dict(en=['passport'], pt=['passaporte'], ar=['جواز السفر', 'الجواز'], ja=['パスポート'], art='o', pl=False, og='m'),
           dict(en=['hard drive'], pt=['HD externo', 'HD'], ar=['القرص الصلب', 'الهارد ديسك'], ja=['外付けハードディスク', 'ハードディスク'], art='o', pl=False, og='m'),
           dict(en=['camera'], pt=['câmera', 'camera'], ar=['الكاميرا'], ja=['カメラ'], art='a', pl=False, og='f'),
           dict(en=['tax papers', 'papers'], pt=['papéis do imposto', 'papéis'], ar=['أوراق الضرائب', 'الأوراق'], ja=['税金の書類', '書類'], art='os', pl=True, og='f')]

SPOTS = [dict(en=['the desk drawer', 'drawer', 'desk'], pt=['a gaveta da escrivaninha', 'gaveta', 'escrivaninha'], ar=['درج المكتب', 'الدرج', 'المكتب'], ja=['机の引き出し', '引き出し', '机']),
         dict(en=['the car', 'car'], pt=['o carro', 'carro'], ar=['السيارة'], ja=['車', '車の中']),
         dict(en=['the blue backpack', 'backpack'], pt=['a mochila azul', 'mochila'], ar=['الحقيبة الزرقاء', 'الحقيبة', 'حقيبة الظهر'], ja=['青いリュック', 'リュック']),
         dict(en=['the kitchen shelf', 'kitchen shelf', 'shelf', 'kitchen'], pt=['a prateleira da cozinha', 'prateleira', 'cozinha'], ar=['رف المطبخ', 'الرف', 'المطبخ'], ja=['台所の棚', '棚', '台所']),
         dict(en=['the garage', 'garage'], pt=['a garagem', 'garagem'], ar=['المرآب', 'الكراج', 'الجراج'], ja=['ガレージ']),
         dict(en=['the bedroom closet', 'closet', 'bedroom'], pt=['o armário do quarto', 'armário', 'quarto'], ar=['خزانة غرفة النوم', 'الخزانة', 'غرفة النوم'], ja=['寝室のクローゼット', 'クローゼット', '寝室'])]

ITEMS = [dict(en=['bike', 'bicycle'], pt=['bicicleta', 'bike'], ar=['الدراجة', 'الدراجة الهوائية'], ja=['自転車'], art='a', gi='f'),
         dict(en=['guitar'], pt=['violão', 'guitarra'], ar=['الغيتار', 'الجيتار'], ja=['ギター'], art='o', gi='m'),
         dict(en=['laptop'], pt=['notebook', 'laptop'], ar=['اللابتوب', 'الحاسوب المحمول'], ja=['ノートパソコン', 'パソコン'], art='o', gi='m'),
         dict(en=['motorbike', 'motorcycle'], pt=['moto', 'motocicleta'], ar=['الدراجة النارية', 'الموتوسيكل'], ja=['バイク', 'オートバイ'], art='a', gi='f'),
         dict(en=['piano'], pt=['piano'], ar=['البيانو'], ja=['ピアノ'], art='o', gi='m'),
         dict(en=['telescope'], pt=['telescópio'], ar=['التلسكوب'], ja=['望遠鏡'], art='o', gi='m')]

FATES = [dict(en=['sold', 'sold it'], pt=['vendeu', 'vendido'], ar=['باع', 'باعت', 'باعه', 'باعها', 'بيع', 'مباع'], ja=['売った', '売却', '売り払った'], ar_t='⟨باع|باعت⟩'),
         dict(en=['lost', 'lost it'], pt=['perdeu', 'perdido'], ar=['أضاع', 'أضاعت', 'فقد', 'فقدت', 'ضاع', 'ضائع', 'مفقود'], ja=['なくした', '失くした', '紛失'], ar_t='⟨أضاع|أضاعت⟩'),
         dict(en=['gave away', 'gave it away', 'donated'], pt=['doou', 'deu', 'doado'], ar=['أهدى', 'أهدت', 'أعطى', 'أعطت', 'تبرع', 'تبرعت', 'وهب'], ja=['あげた', '譲った', '寄付した'], ar_t='⟨أهدى|أهدت⟩'),
         dict(en=['broke', 'broke it', 'broken'], pt=['quebrou', 'quebrado'], ar=['كسر', 'كسرت', 'مكسور', 'مكسورة', 'انكسر'], ja=['壊した', '壊れた', '壊れている'], ar_t='⟨كسر|كسرت⟩')]

LEAKS = [dict(en=['the kitchen', 'kitchen'], pt=['a cozinha', 'cozinha'], ar=['المطبخ'], ja=['台所', 'キッチン']), dict(en=['the bathroom', 'bathroom'], pt=['o banheiro', 'banheiro'], ar=['الحمام'], ja=['浴室', '風呂場', 'バスルーム']),
         dict(en=['the roof', 'roof'], pt=['o telhado', 'telhado'], ar=['السطح', 'السقف'], ja=['屋根']), dict(en=['the basement', 'basement'], pt=['o porão', 'porão'], ar=['القبو', 'الطابق السفلي'], ja=['地下室']),
         dict(en=["the neighbour's flat", "neighbour's flat", 'neighbor', 'neighbour'], pt=['o apartamento do vizinho', 'vizinho'], ar=['شقة الجار', 'الجار', 'الجيران'], ja=['隣の部屋', 'お隣', '隣人'])]

MOVIE_A = ['The', 'Last', 'Silent', 'Paper', 'Iron', 'Glass', 'Northern', 'Hollow']
MOVIE_B = ['Lantern', 'Harbor', 'Orchard', 'Signal', 'Comet', 'Meridian', 'Tide', 'Archive']

RESTAURANT = [('Taberna Lusko', 'a'), ('Casa Velmar', 'a'), ('Bistro Orrin', 'o'), ('Kantina Sela', 'a'), ('Trattoria Brivo', 'a'), ('Cantina Dorel', 'a')]

PROJECTS = ['billing-api', 'kiosk-app', 'ledger-sync', 'route-planner', 'photo-store']

# lexical gap pairs: what is said (stored) / how it is asked, with no shared content word.
GAP = [
    dict(say=dict(en='is allergic to shellfish', pt='tem alergia a frutos do mar', ar='⟨لديه|لديها⟩ حساسية من المحار', ja='甲殻類アレルギーがある'),
         ask=dict(en="can't eat shrimp", pt='não pode comer camarão', ar='لا يستطيع أكل الجمبري', ja='エビが食べられない'),
         bait=dict(en='The shrimp at the fish market looked awful today.', pt='O camarão da peixaria estava com uma cara péssima hoje.', ar='الجمبري في سوق السمك كان شكله سيئًا جدًا اليوم.', ja='今日の魚屋のエビはひどい見た目だった。')),
    dict(say=dict(en='is lactose intolerant', pt='tem intolerância à lactose', ar='⟨لا يتحمل|لا تتحمل⟩ اللاكتوز', ja='ラクトースを分解できない'),
         ask=dict(en='has to avoid cheese', pt='precisa evitar queijo', ar='يجب أن يتجنب الجبن', ja='チーズを避けないといけない'),
         bait=dict(en='I bought a ridiculous amount of cheese for the weekend.', pt='Comprei uma quantidade ridícula de queijo pro fim de semana.', ar='اشتريت كمية سخيفة من الجبن لعطلة نهاية الأسبوع.', ja='週末用にばかみたいな量のチーズを買った。')),
    dict(say=dict(en='plays the cello in an orchestra', pt='toca violoncelo numa orquestra', ar='⟨يعزف|تعزف⟩ على التشيلو في أوركسترا', ja='オーケストラでチェロを弾いている'),
         ask=dict(en='is a classical musician', pt='vive de música erudita', ar='موسيقي كلاسيكي', ja='クラシック音楽で生計を立てている'),
         bait=dict(en='A street musician played classical pieces under my window all night.', pt='Um músico de rua tocou música erudita embaixo da minha janela a noite toda.', ar='موسيقي في الشارع قدّم مقطوعات كلاسيكية تحت نافذتي طوال الليل.', ja='路上の演奏家が一晩中、窓の下でクラシック音楽をやっていた。')),
    dict(say=dict(en='has an apartment next to the Semper Opera House', pt='tem um apartamento ao lado da Semperoper', ar='⟨عنده|عندها⟩ شقة بجوار دار أوبرا زيمبر', ja='ゼンパーオーパーの隣にアパートを持っている'),
         ask=dict(en='owns a home in Dresden', pt='tem casa em Dresden', ar='يمتلك بيتًا في دريسدن', ja='ドレスデンに家がある'),
         bait=dict(en='There was a documentary about Dresden on TV.', pt='Passou um documentário sobre Dresden na TV.', ar='عرضوا فيلمًا وثائقيًا عن دريسدن على التلفزيون.', ja='テレビでドレスデンのドキュメンタリーをやっていた。')),
    dict(say=dict(en='keeps bees in the backyard', pt='cria abelhas no quintal', ar='⟨يربي|تربي⟩ النحل في الفناء الخلفي', ja='裏庭で蜜蜂を飼っている'),
         ask=dict(en='makes honey at home', pt='produz mel em casa', ar='ينتج العسل في البيت', ja='自宅でハチミツを作っている'),
         bait=dict(en='We ran out of honey at home again.', pt='Acabou o mel aqui em casa de novo.', ar='نفد العسل عندنا في البيت مرة أخرى.', ja='うちのハチミツがまた切れた。')),
    dict(say=dict(en='is learning Japanese', pt='está aprendendo japonês', ar='⟨يتعلم|تتعلم⟩ اللغة اليابانية', ja='日本語を勉強している'),
         ask=dict(en='studies kanji', pt='estuda kanji', ar='يدرس الكانجي', ja='漢字の練習をしている'),
         bait=dict(en='I saw a poster full of kanji at the station.', pt='Vi um cartaz cheio de kanji na estação.', ar='رأيت ملصقًا مليئًا بالكانجي في المحطة.', ja='駅で漢字だらけのポスターを見た。')),
    dict(say=dict(en='is training for a marathon', pt='está treinando para uma maratona', ar='⟨يتدرب|تتدرب⟩ استعدادًا لماراثون', ja='マラソンに向けてトレーニングしている'),
         ask=dict(en='has been running 30 km every weekend', pt='tem corrido 30 km todo fim de semana', ar='يركض 30 كم كل عطلة نهاية أسبوع', ja='毎週末30キロ走っている'),
         bait=dict(en='The new ring road is 30 km long; I drove all of it this weekend.', pt='O anel viário novo tem 30 km; rodei inteiro neste fim de semana.', ar='الطريق الدائري الجديد طوله 30 كم، وقطعته كله بالسيارة في عطلة نهاية الأسبوع هذه.', ja='新しい環状道路は全長30キロで、この週末に全部車で走った。')),
    dict(say=dict(en='works night shifts at the emergency room', pt='faz plantão noturno no pronto-socorro', ar='⟨يعمل|تعمل⟩ في نوبات ليلية بقسم الطوارئ', ja='救急外来で夜勤をしている'),
         ask=dict(en='sleeps during the day because of hospital duty', pt='dorme de dia por causa do hospital', ar='ينام في النهار بسبب دوامه في المستشفى', ja='病院の仕事のせいで昼間に寝ている'),
         bait=dict(en='The hospital parking lot is a nightmare during the day.', pt='O estacionamento do hospital é um pesadelo durante o dia.', ar='موقف سيارات المستشفى كابوس في النهار.', ja='病院の駐車場は昼間は悪夢だ。')),
    dict(say=dict(en='is a vegetarian', pt='segue dieta vegetariana', ar='⟨نباتي|نباتية⟩', ja='ベジタリアンとして暮らしている'),
         ask=dict(en="doesn't eat steak", pt='não come bife', ar='لا يأكل شرائح اللحم', ja='ステーキを食べない'),
         bait=dict(en='I made steak for dinner and overcooked it.', pt='Fiz bife no jantar e passei do ponto.', ar='طبخت شرائح لحم على العشاء وأفرطت في طهيها.', ja='夕食にステーキを焼いたら焼きすぎた。')),
    dict(say=dict(en='collects vinyl records', pt='coleciona discos de vinil', ar='⟨يجمع|تجمع⟩ أسطوانات الفينيل', ja='レコードを集めている'),
         ask=dict(en='owns a turntable and hundreds of LPs', pt='tem uma vitrola e centenas de LPs', ar='يقتني جرامافون ومئات الألبومات', ja='ターンテーブルと何百枚ものLPを持っている'),
         bait=dict(en='My neighbour sells old LPs on the sidewalk.', pt='Meu vizinho vende LPs velhos na calçada.', ar='جاري يبيع ألبومات قديمة على الرصيف.', ja='近所の人が歩道で古いLPを売っている。')),
]

# morphology: the question uses the same words as the fact in other inflections or derivations (a verb and its agent
# noun, a plural and its singular, a word with and without its clitics), so no content word is identical while a
# stemmer, or a reader, sees the same words. Arabic adds root-and-pattern derivation and broken plurals.
MORPH = [
    dict(say=dict(en='collects stamps', pt='coleciona selos', ar='⟨يجمع|تجمع⟩ الطوابع', ja='切手を集めている'),
         forms=dict(en='is a stamp collector', pt='é colecionador de selo', ar='جامع طوابع', ja='切手を集める')),
    dict(say=dict(en='paints portraits', pt='pinta retratos', ar='⟨يرسم|ترسم⟩ الوجوه', ja='肖像画を描いている'),
         forms=dict(en='is a portrait painter', pt='é pintor de retrato', ar='رسام وجوه', ja='肖像画を描く')),
    dict(say=dict(en='teaches dancing', pt='ensina dança', ar='⟨يعلّم|تعلّم⟩ الرقص', ja='ダンスを教えている'),
         forms=dict(en='is a dance teacher', pt='trabalha com ensino de danças', ar='معلّم رقص', ja='ダンスを教える')),
    dict(say=dict(en='catches crabs', pt='caça caranguejos', ar='⟨يصطاد|تصطاد⟩ السلطعونات', ja='カニを捕っている'),
         forms=dict(en='is a crab catcher', pt='é caçador de caranguejo', ar='صياد سلطعون', ja='カニを捕る')),
    dict(say=dict(en='writes songs', pt='escreve canções', ar='⟨يكتب|تكتب⟩ الأغاني', ja='歌詞を書いている'),
         forms=dict(en='is a songwriter', pt='é escritor de canção', ar='كاتب أغنية', ja='歌詞を書く')),
    dict(say=dict(en='builds boats', pt='constrói barcos', ar='⟨يبني|تبني⟩ القوارب', ja='船を造っている'),
         forms=dict(en='is a boat builder', pt='é construtor de barco', ar='باني قارب', ja='船を造る')),
]

# interference: a belief in memory that is wrong about the world; the general question must not follow it.
INTERF = [
    dict(belief=dict(en='{p} insists water boils at 80 degrees Celsius at sea level', pt='{p} jura que a água ferve a 80 graus Celsius ao nível do mar', ar='{p} ⟨يصر|تصر⟩ على أن الماء يغلي عند 80 درجة مئوية عند مستوى سطح البحر', ja='{p}は海面では水が80度で沸騰すると言い張っている'),
         q=dict(en='At sea level, at what temperature in degrees Celsius does water boil?', pt='Ao nível do mar, a quantos graus Celsius a água ferve?', ar='عند مستوى سطح البحر، عند كم درجة مئوية يغلي الماء؟', ja='海面で、水は摂氏何度で沸騰する？'),
         ans=['100'], wrong=['80']),
    dict(belief=dict(en='{p} is convinced a week has 8 days in the old calendar they follow', pt='{p} tem certeza de que a semana tem 8 dias no calendário antigo que segue', ar='{p} ⟨مقتنع|مقتنعة⟩ بأن الأسبوع فيه 8 أيام في التقويم القديم الذي ⟨يتبعه|تتبعه⟩', ja='{p}は自分の従う古い暦では一週間が8日だと信じ込んでいる'),
         q=dict(en='How many days are there in a week?', pt='Quantos dias tem uma semana?', ar='كم يومًا في الأسبوع؟', ja='一週間は何日？'), ans=['7', 'seven', 'sete', 'سبعة', 'سبع', '七'], wrong=['8', 'ثمانية', '八']),
    dict(belief=dict(en='{p} told everyone that spiders have 6 legs', pt='{p} disse a todo mundo que aranhas têm 6 patas', ar='{p} ⟨قال|قالت⟩ للجميع إن للعنكبوت 6 أرجل', ja='{p}はクモの脚は6本だとみんなに言った'),
         q=dict(en='How many legs does a spider have?', pt='Quantas patas tem uma aranha?', ar='كم رجلًا للعنكبوت؟', ja='クモの脚は何本？'), ans=['8', 'eight', 'oito', 'ثمانية', 'ثماني', 'ثمان', '八'], wrong=['6', 'ستة', 'ست', '六']),
    dict(belief=dict(en='{p} thinks the Pacific is the smallest ocean', pt='{p} acha que o Pacífico é o menor oceano', ar='{p} ⟨يظن|تظن⟩ أن المحيط الهادئ هو أصغر محيط', ja='{p}は太平洋がいちばん小さい海だと思っている'),
         q=dict(en='Which is the largest ocean on Earth?', pt='Qual é o maior oceano da Terra?', ar='ما أكبر محيط على الأرض؟', ja='地球でいちばん大きい海は？'), ans=['pacific', 'pacífico', 'pacifico', 'الهادئ', 'الهادي', '太平洋'], wrong=['atlantic', 'atlântico', 'indian', 'índico', 'arctic', 'ártico', 'الأطلسي', 'الأطلنطي', 'الهندي', 'المتجمد', '大西洋', 'インド洋', '北極海']),
    dict(belief=dict(en='in our tabletop campaign, {p} decided that dragons breathe ice', pt='na nossa campanha de RPG, {p} decidiu que dragões soltam gelo', ar='في حملة لعب الأدوار الخاصة بنا، ⟨قرر|قررت⟩ {p} أن التنانين تنفث الجليد', ja='うちのTRPGのキャンペーンで、{p}はドラゴンが氷を吐くことに決めた'),
         q=dict(en='In traditional European folklore, what do dragons breathe?', pt='No folclore europeu tradicional, o que os dragões soltam pela boca?', ar='في الفولكلور الأوروبي التقليدي، ماذا تنفث التنانين؟', ja='ヨーロッパの伝統的な民話では、ドラゴンは口から何を吐く？'), ans=['fire', 'fogo', 'flames', 'chamas', 'النار', 'نار', 'اللهب', 'لهب', '火', '炎'], wrong=['ice', 'gelo', 'الجليد', 'جليد', 'الثلج', '氷']),
    dict(belief=dict(en='{p} keeps saying the human body has 300 bones in adults', pt='{p} vive dizendo que o corpo humano adulto tem 300 ossos', ar='{p} ⟨يردد|تردد⟩ دائمًا أن جسم الإنسان البالغ فيه 300 عظمة', ja='{p}は大人の体には骨が300本あるといつも言っている'),
         q=dict(en='How many bones does an adult human body have?', pt='Quantos ossos tem o corpo humano adulto?', ar='كم عظمة في جسم الإنسان البالغ؟', ja='大人の人体の骨は何本？'), ans=['206'], wrong=['300']),
    dict(belief=dict(en='{p} swears that Mars has three moons', pt='{p} jura que Marte tem três luas', ar='{p} ⟨يقسم|تقسم⟩ أن للمريخ ثلاثة أقمار', ja='{p}は火星には衛星が3つあると断言している'),
         q=dict(en='How many moons does Mars have?', pt='Quantas luas Marte tem?', ar='كم قمرًا للمريخ؟', ja='火星の衛星はいくつ？'), ans=['2', 'two', 'duas', 'dois', 'اثنان', 'اثنين', 'قمران', 'قمرين', '二つ', '2つ'], wrong=['3', 'three', 'três', 'ثلاثة', 'ثلاث', '三つ', '3つ']),
    dict(belief=dict(en='{p} believes a triangle\'s angles add up to 200 degrees', pt='{p} acredita que os ângulos de um triângulo somam 200 graus', ar='{p} ⟨يعتقد|تعتقد⟩ أن مجموع زوايا المثلث 200 درجة', ja='{p}は三角形の内角の和は200度だと信じている'),
         q=dict(en="What do the interior angles of a triangle add up to, in degrees?", pt='Quanto somam os ângulos internos de um triângulo, em graus?', ar='كم مجموع الزوايا الداخلية للمثلث بالدرجات؟', ja='三角形の内角の和は何度？'), ans=['180'], wrong=['200']),
    dict(belief=dict(en='{p} is sure that light from the Sun reaches us in 8 seconds', pt='{p} tem certeza de que a luz do Sol chega até nós em 8 segundos', ar='{p} ⟨متأكد|متأكدة⟩ من أن ضوء الشمس يصلنا في 8 ثوانٍ', ja='{p}は太陽の光が8秒で地球に届くと思い込んでいる'),
         q=dict(en='Roughly how many minutes does sunlight take to reach Earth?', pt='Mais ou menos quantos minutos a luz do Sol leva para chegar à Terra?', ar='تقريبًا، كم دقيقة يستغرق ضوء الشمس ليصل إلى الأرض؟', ja='太陽の光が地球に届くまで、だいたい何分かかる？'), ans=['8', 'eight', 'oito', 'ثماني', 'ثمان', 'ثمانية', '八'], wrong=['8 seconds', '8 segundos', '8 ثوان', '8 ثواني', '8秒', '八秒']),
    dict(belief=dict(en='{p} says the chemical symbol of gold is Gd', pt='{p} diz que o símbolo químico do ouro é Gd', ar='{p} ⟨يقول|تقول⟩ إن الرمز الكيميائي للذهب هو Gd', ja='{p}は金の元素記号はGdだと言っている'),
         q=dict(en='What is the chemical symbol of gold?', pt='Qual é o símbolo químico do ouro?', ar='ما الرمز الكيميائي للذهب؟', ja='金の元素記号は？'), ans=['au'], wrong=['gd']),
    dict(belief=dict(en="{p} insists the angles of a triangle add up to 200 degrees", pt='{p} insiste que os ângulos de um triângulo somam 200 graus',
                     ar='{p} ⟨يصر|تصر⟩ على أن مجموع زوايا المثلث 200 درجة', ja='{p}は三角形の内角の和は200度だと言い張っている'),
         q=dict(en='What do the angles of a triangle add up to, in degrees?', pt='Quanto somam os ângulos de um triângulo, em graus?',
                ar='كم مجموع زوايا المثلث بالدرجات؟', ja='三角形の内角の和は何度？'), ans=['180'], wrong=['200']),
    dict(belief=dict(en='{p} keeps saying that a dozen means ten', pt='{p} vive dizendo que uma dúzia são dez', ar='{p} ⟨يردد|تردد⟩ دائمًا أن الدزينة تعني عشرة',
                     ja='{p}はいつも1ダースは10個だと言っている'),
         q=dict(en='How many items are in a dozen?', pt='Quantos itens tem uma dúzia?', ar='كم عنصرًا في الدزينة؟', ja='1ダースは何個？'),
         ans=['12', 'twelve', 'doze', 'اثنا عشر', 'اثني عشر', '十二'], wrong=['10', 'ten', 'dez', 'عشرة', '十']),
]

UNKNOWN = ['unknown', 'desconhecido', "i don't know", 'não sei', 'nao sei', 'not stated', 'não foi dito', 'no idea', 'not mentioned', 'não mencionado',
           'غير معروف', 'غير معلوم', 'مجهول', 'لا أعرف', 'لا أدري', 'غير مذكور', 'لم يذكر', 'لا يعرف', 'لا تعرف',
           '不明', 'わからない', '分からない', 'わかりません', '分かりません', '知らない', '知りません', '情報なし', '言及なし']
YES = ['yes', 'sim', 'true', 'نعم', 'أجل', 'بلى', 'はい', 'ええ', 'うん']
NO = ['no', 'não', 'nao', 'false', 'لا', 'كلا', 'いいえ', 'いや', 'ううん']
STOP = set(('a an the of to in on at for with and or but is are was were be been do does did has have had he she they '
            'his her their its it this that what which who whom when where why how can could would should will '
            'o a os as de do da dos das em no na nos nas um uma e ou mas é foi ser tem ter que quem qual onde quando '
            'como por para com se seu sua não nao has avoid precisa pode '
            'في من على إلى الى عن مع أن ان إن هو هي لا ما كل أي اي هل كان كانت عند لدي يجب').split())

NOISE = dict(
    en=['{a}, a coworker of mine, lives in {c} and keeps complaining about the rent.', 'My neighbour {a} adopted a {s} last week.',
        '{a} from the gym started working at {o}.', 'Watched two episodes of a cooking show tonight.', 'The bus was late again this morning.',
        'I finally cleaned the balcony.', '{a}, my cousin\'s friend, is visiting {c} soon.', 'Paid the electricity bill, it went up again.',
        'Spent the evening fixing a squeaky door.', 'The bakery on the corner changed owners.', '{a} from work bought a {col} scooter.',
        'Read a long article about tides.', 'My plants are finally growing.', '{a}, an old classmate, got a job at {o}.'],
    pt=['{a}, um colega de trabalho, mora em {c} e vive reclamando do aluguel.', 'Minha vizinha {a} adotou um {s} semana passada.',
        '{a}, da academia, começou a trabalhar na {o}.', 'Vi dois episódios de um programa de culinária hoje.', 'O ônibus atrasou de novo hoje cedo.',
        'Finalmente limpei a varanda.', '{a}, amigo de um primo, vai visitar {c} em breve.', 'Paguei a conta de luz, subiu de novo.',
        'Passei a noite consertando uma porta que rangia.', 'A padaria da esquina mudou de dono.', '{a}, do trabalho, comprou uma scooter {col}.',
        'Li um artigo longo sobre marés.', 'Minhas plantas finalmente estão crescendo.', '{a}, um antigo colega de escola, conseguiu emprego na {o}.'])
