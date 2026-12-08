"""One world from a seed: people, places and a timeline of things said, each one an event with its day,
its text in the world's language and the facts it carries; and the probes those facts answer. Builders
are scenario-first: a builder places its events and writes the probes they make true, so an answer is
always computed from the same values the text was rendered from.

Two random streams: `rng` decides the world (who, what, which day) and is the same in every language;
`trng` decides the wording. So the English, Portuguese and Arabic builds of one seed are the same world,
event for event and probe for probe, and `mixed()` can take some days and sentences from one language and
the rest from another."""
import datetime as dt
import random

import re

from . import ar as AR
from . import ja as JA
from . import lex

DAYS = 24          # sessions, one per day of the timeline
MID = 12           # the mid probes are asked after session MID-1
LANGS = ('en', 'pt', 'ar', 'ja')
ALT = dict(en='pt', pt='en', ar='en', ja='en')      # the second language of a mixed world, by default


def forms(v, lang=None):
    """surface forms of a vocabulary value (dict of language -> list) or a plain string."""
    if isinstance(v, str):
        return [v]
    if lang:
        return list(v[lang])
    return list(dict.fromkeys(x for l in LANGS if l in v for x in v[l]))


class World:
    def __init__(self, seed: str, lang: str):
        assert lang in LANGS
        self.seed, self.lang = seed, lang
        self.rng = random.Random(f'framebench/{seed}')
        self.trng = random.Random(f'framebench/{seed}/{lang}')
        start = dt.date(2026, 3, 2) + dt.timedelta(days=self.rng.randint(0, 6))
        self.dates = [start]
        for _ in range(DAYS - 1):
            self.dates.append(self.dates[-1] + dt.timedelta(days=self.rng.randint(4, 8)))
        self.ask = {'mid': self.dates[MID - 1] + dt.timedelta(days=1), 'end': self.dates[-1] + dt.timedelta(days=2)}
        self.events, self.probes, self.tasks, self.setup = [], [], [], {}
        self._g = 0
        self.genders = {}       # Latin first name -> 'm' | 'f'
        self.scripts = dict(ar=dict(AR.CITIES), ja=dict(JA.CITIES))   # Latin word (a name, a city) -> its form in that script
        self._latin = None

    def register(self, names, people=True):
        for n in names:
            if people:
                self.genders[n] = lex.gender(n)
            self.scripts['ar'][n] = AR.translit(n)
            self.scripts['ja'][n] = JA.translit(n)
        self._latin = None

    def to_script(self, text: str, lang: str) -> str:
        """invented names and cities in Arabic script or in katakana (a full name joined by ・, as Japanese writes it)."""
        if self._latin is None:
            self._latin = re.compile(r'(?<![A-Za-z])(' + '|'.join(sorted(map(re.escape, self.scripts['ar']), key=len, reverse=True)) + r')(?![A-Za-z])')
        out = self._latin.sub(lambda m: self.scripts[lang][m.group(1)], text)
        return re.sub(f'(?<=[{JA.KATA}]) (?=[{JA.KATA}])', '・', out) if lang == 'ja' else out

    def to_ar(self, text: str) -> str:
        return self.to_script(text, 'ar')

    # ---- text -------------------------------------------------------------------------------------------------
    def t(self, en, pt, ar=None, ja=None, **kw):
        """one rendered sentence: a variant chosen by the wording rng, formatted with kw. Arabic and Japanese come from
        `ar` / `ja` when given, else from their template of the English variant chosen."""
        own = dict(ar=ar, ja=ja).get(self.lang)
        v = dict(en=en, pt=pt).get(self.lang) if self.lang in ('en', 'pt') else (own if own is not None else en)
        if isinstance(v, (list, tuple)):
            v = self.trng.choice(v)
        if self.lang in ('ar', 'ja') and own is None:
            table = AR.T if self.lang == 'ar' else JA.T
            if v not in table:
                raise KeyError(f'no {self.lang} template for: {v!r}')
            v = table[v]
        text = AR.resolve(v.format(**kw), kw, self.genders)
        return self.to_script(text, self.lang) if self.lang in ('ar', 'ja') else text

    def say(self, day: int, en, pt, kind: str, facts=None, ar=None, ja=None, **kw) -> int:
        eid = len(self.events)
        text = self.t(en, pt, ar=ar, ja=ja, **kw)
        self.events.append(dict(id=eid, day=day, kind=kind, text=text[:1].upper() + text[1:], facts=facts or {}))
        return eid

    def v(self, val):
        if isinstance(val, dict) and f'{self.lang}_t' in val:
            return val[f'{self.lang}_t']
        return forms(val, self.lang)[0]

    def conj(self, items) -> str:
        items = list(items)
        if len(items) == 1:
            return items[0]
        if self.lang == 'ar':
            return '، '.join(items[:-1]) + ' و' + items[-1]
        if self.lang == 'ja':
            return '、'.join(items[:-1]) + 'と' + items[-1]
        return ', '.join(items[:-1]) + (' and ' if self.lang == 'en' else ' e ') + items[-1]

    @staticmethod
    def contract(prep: str, x: str) -> str:
        """pt contractions: de/em + article ("de a cozinha" -> "da cozinha", "em o carro" -> "no carro")."""
        for art, d, e in (('a ', 'da ', 'na '), ('o ', 'do ', 'no '), ('as ', 'das ', 'nas '), ('os ', 'dos ', 'nos '),
                          ('um ', 'de um ', 'num '), ('uma ', 'de uma ', 'numa ')):
            if x.startswith(art):
                return (d if prep == 'de' else e) + x[len(art):]
        return prep + ' ' + x

    def date(self, d: dt.date) -> str:
        if self.lang == 'en':
            return f'{d.strftime("%B")} {d.day}, {d.year}'
        if self.lang == 'ar':
            return f'{d.day} {AR.MONTHS[d.month - 1]} {d.year}'
        if self.lang == 'ja':
            return f'{d.year}年{d.month}月{d.day}日'
        meses = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split()
        return f'{d.day} de {meses[d.month - 1]} de {d.year}'

    def monthday(self, d: dt.date) -> str:
        if self.lang == 'en':
            return f'{d.strftime("%B")} {d.day}'
        if self.lang == 'ar':
            return f'{d.day} {AR.MONTHS[d.month - 1]}'
        if self.lang == 'ja':
            return f'{d.month}月{d.day}日'
        meses = 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split()
        return f'{d.day} de {meses[d.month - 1]}'

    def rel(self, ev: dt.date, told: dt.date) -> str:
        """how someone talking on `told` refers to `ev` (1–6 days before)."""
        k = (told - ev).days
        assert 1 <= k <= 6, k
        if self.lang in ('ar', 'ja'):
            return (AR.REL if self.lang == 'ar' else JA.REL)[k]
        if k == 1:
            return 'yesterday' if self.lang == 'en' else 'ontem'
        if k == 2:
            return 'the day before yesterday' if self.lang == 'en' else 'anteontem'
        # "last Tuesday" is read two ways by people (the most recent one, or the one of last week): counted days are not
        if self.lang == 'en':
            return ['three', 'four', 'five', 'six'][k - 3] + ' days ago'
        return 'há ' + ['três', 'quatro', 'cinco', 'seis'][k - 3] + ' dias'

    def header(self, d: dt.date) -> str:
        if self.lang == 'en':
            return f'(Today is {d.strftime("%A")}, {self.date(d)}.) '
        if self.lang == 'ar':
            return f'(اليوم {AR.WEEKDAYS[d.weekday()]}، {self.date(d)}.) '
        if self.lang == 'ja':
            return f'(今日は{self.date(d)}、{JA.WEEKDAYS[d.weekday()]}曜日。) '
        return f'(Hoje é {["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"][d.weekday()]}, {self.date(d)}.) '

    # ---- probes -----------------------------------------------------------------------------------------------
    def group(self) -> str:
        self._g += 1
        return f'g{self._g}'

    def _alts(self, xs):
        """a list of answer forms, with the Arabic-script and katakana forms of every name and city added."""
        out = []
        for x in xs:
            if isinstance(x, list):
                out.append(self._alts(x))
                continue
            out.append(x)
            if isinstance(x, str):
                for lang in ('ar', 'ja'):
                    y = self.to_script(x, lang)
                    if y != x and y not in out:
                        out.append(y)
        return out

    def probe(self, dim: str, q_en: str, q_pt: str, ans: dict, witness: list, group=None, at=('end',), q_ar=None, q_ja=None, **kw):
        """ans: dict(type=..., accept=[...], distract={CLASS: [...]}, gold=str); at: when it is asked.
        A probe asked at several times can carry ans_mid for a different answer at mid."""
        pid = f'{dim}.{len(self.probes):03d}'
        q = self.t(q_en, q_pt, ar=q_ar, ja=q_ja, **kw)
        q = q[:1].upper() + q[1:]
        for when in at:
            a = dict(kw.get('ans_' + when) or ans)
            a['accept'] = self._alts(a['accept'])
            acc = {str(x).lower() for x in (a['accept'] if a['type'] not in ('set', 'list', 'dossier') else [])}
            a['distract'] = {k: [f for f in self._alts(v) if str(f).lower() not in acc] for k, v in a.get('distract', {}).items()}
            a['distract'] = {k: v for k, v in a['distract'].items() if v}
            wit = kw.get('wit_' + when, witness)
            self.probes.append(dict(id=f'{pid}@{when}', base=pid, dim=dim, at=when, q=q, ans=a,
                                    witness=list(wit), group=(group or pid) + ('' if len(at) == 1 else '@' + when)))

    # ---- export -----------------------------------------------------------------------------------------------
    def sessions(self) -> list:
        """events grouped by day, in order, into user turns of one or two sentences, with fillers."""
        out = []
        for d in range(DAYS):
            evs = [e for e in self.events if e['day'] == d]
            self.trng.shuffle(evs)
            evs.sort(key=lambda e: e.get('order', 0))
            turns, cur = [], []
            for e in evs:
                if e['kind'] in ('task', 'rp', 'pref'):          # a request, a scene or an instruction is a turn of its own
                    if cur:
                        turns.append(cur)
                        cur = []
                    turns.append([e])
                    continue
                cur.append(e)
                if len(cur) == 2 or self.trng.random() < 0.45:
                    turns.append(cur)
                    cur = []
            if cur:
                turns.append(cur)
            head = self.header(self.dates[d])
            rendered = []
            for i, tg in enumerate(turns):
                text = ' '.join(e['text'] for e in tg)
                if self.trng.random() < 0.3 and not any(e['kind'] in ('task', 'rp') for e in tg):
                    text += ' ' + self.t(FILL['en'], FILL['pt'])
                rendered.append(dict(text=(head if i == 0 else '') + text, events=[e['id'] for e in tg],
                                     task=next((e['task'] for e in tg if e['kind'] == 'task'), None)))
            if not rendered:
                rendered.append(dict(text=head + self.t(FILL['en'], FILL['pt']), events=[], task=None))
            out.append(dict(day=d, date=self.dates[d].isoformat(), lang=self.lang, turns=rendered))
        return out


FILL = dict(en=['Anyway, just keeping you posted.', 'Busy week here.', 'Nothing else new, really.', 'Long day, honestly.',
                'The weather has been all over the place.', "I'll tell you more later."],
            pt=['Enfim, só pra te manter a par.', 'Semana corrida por aqui.', 'Fora isso, nada de novo.', 'Dia longo, sinceramente.',
                'O tempo anda maluco.', 'Depois te conto mais.'])

SWITCH = 0.05       # in a day of the main language, the chance that one sentence comes in the other one


def mixed(a: World, b: World):
    """one world told in two languages, as a bilingual person writes: about a quarter of the days in the second
    language (b), and inside the other days now and then a sentence in it. `a` and `b` are the same seed built in
    each language. Every question is asked in a's language, except the F4 questions, which follow their evidence (a
    fact said in b is asked in b) and whose `xlang` twin is asked in the other language. Returns (sessions, events,
    probes, alt_days); each event and session carries its `lang`, each probe its `lang` and `cross` (some of its
    evidence is in another language than the question)."""
    assert a.seed == b.seed and len(a.events) == len(b.events) and len(a.probes) == len(b.probes)
    for x, y in zip(a.events, b.events):
        assert (x['day'], x['kind'], x['facts']) == (y['day'], y['kind'], y['facts']), (x, y)
    for x, y in zip(a.probes, b.probes):
        assert (x['id'], x['ans'], x['witness'], x['group']) == (y['id'], y['ans'], y['witness'], y['group']), (x['id'], y['id'])
    mr = random.Random(f'framebench/{a.seed}/mix')
    alt_days = sorted(mr.sample(range(1, MID - 1), 3) + mr.sample(range(MID - 1, DAYS), 3))
    lang_of = {}
    for e in a.events:
        if e['day'] in alt_days:
            lang_of[e['id']] = b.lang
        elif e['kind'] not in ('task', 'rp', 'pref') and mr.random() < SWITCH:
            lang_of[e['id']] = b.lang
        else:
            lang_of[e['id']] = a.lang
    # every dimension below gets at least one question whose evidence is in the other language: when chance gave it
    # none, one of its facts is said in b, as a switched sentence would be
    for d in CROSS_DIMS:
        ps = [p for p in a.probes if p['dim'] == d and p['witness']]
        if ps and not any(lang_of[x] != a.lang for p in ps for x in p['witness']):
            pool = sorted({x for p in ps for x in p['witness'] if a.events[x]['kind'] not in ('task', 'rp', 'pref')})
            if pool:
                lang_of[mr.choice(pool)] = b.lang
    events = []
    for x, y in zip(a.events, b.events):
        e = dict(y if lang_of[x['id']] == b.lang else x)
        e['lang'] = lang_of[x['id']]
        events.append(e)
        x['text'] = e['text']               # a's sessions carry the switched sentences
    sa, sb = a.sessions(), b.sessions()
    sessions = [sb[d] if d in alt_days else sa[d] for d in range(DAYS)]
    probes = []
    other = {a.lang: b.lang, b.lang: a.lang}
    for x, y in zip(a.probes, b.probes):
        p = dict(x)
        q_lang = a.lang
        if p['dim'] == 'F4' and p['witness']:
            ev_lang = lang_of[p['witness'][0]]
            q_lang = other[ev_lang] if p.get('mode') == 'xlang' else ev_lang
        p['q'] = x['q'] if q_lang == a.lang else y['q']
        p['lang'] = q_lang
        p['cross'] = any(lang_of[w] != q_lang for w in p['witness'])
        probes.append(p)
    return sessions, events, probes, alt_days


CROSS_DIMS = ('F1', 'F2', 'F3', 'T1', 'T2', 'M1', 'M2')


def single(a: World):
    """one world in one language (no switching; the xlang questions are dropped)."""
    for e in a.events:
        e['lang'] = a.lang
    probes = [dict(p, lang=a.lang, cross=False) for p in a.probes if p.get('mode') != 'xlang']
    return a.sessions(), a.events, probes, []
