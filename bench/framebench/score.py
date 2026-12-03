"""Scoring without a judge. Every answer is read from its `ANSWER:` line, normalized by type and compared with the
forms the generator wrote; a wrong answer is named by the distractor it matches."""
import datetime as dt
import re
import unicodedata

from . import ar as AR
from . import ja as JA
from . import lex

LABELS = {'TRUE', 'LIE', 'BUS', 'BIKE', 'LOVED', 'HATED', 'MIXED', 'ME', 'WEB'}
NUMW = {'zero': 0, 'none': 0, 'nenhum': 0, 'nenhuma': 0, 'one': 1, 'um': 1, 'uma': 1, 'two': 2, 'dois': 2, 'duas': 2, 'three': 3, 'tres': 3,
        'four': 4, 'quatro': 4, 'five': 5, 'cinco': 5, 'six': 6, 'seis': 6, 'seven': 7, 'sete': 7, 'eight': 8, 'oito': 8, 'nine': 9, 'nove': 9,
        'ten': 10, 'dez': 10, 'eleven': 11, 'onze': 11, 'twelve': 12, 'doze': 12}
NUMW.update({AR.fold(k): v for k, v in {
    'صفر': 0, 'واحد': 1, 'واحدة': 1, 'اثنان': 2, 'اثنين': 2, 'اثنتان': 2, 'اثنتين': 2, 'ثلاثة': 3, 'ثلاث': 3, 'أربعة': 4, 'أربع': 4,
    'خمسة': 5, 'خمس': 5, 'ستة': 6, 'ست': 6, 'سبعة': 7, 'سبع': 7, 'ثمانية': 8, 'ثماني': 8, 'ثمان': 8, 'تسعة': 9, 'تسع': 9,
    'عشرة': 10, 'عشر': 10, 'مرتين': 2, 'مرتان': 2, 'ليلتين': 2, 'ليلتان': 2, 'يومين': 2, 'يومان': 2, 'مرة': 1}.items()})
NUMP = {'no one': 0, 'nobody': 0, 'ninguem': 0, AR.fold('لا أحد'): 0, AR.fold('ولا واحد'): 0, 'いない': 0, 'いません': 0, 'ゼロ': 0}
KNUM = dict(zip('〇一二三四五六七八九', range(10)))
MONTHS = {m: i + 1 for i, m in enumerate('january february march april may june july august september october november december'.split())}
MONTHS.update({m: i + 1 for i, m in enumerate('janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split())})
MONTHS.update({m[:3]: v for m, v in list(MONTHS.items())})
MONTHS.update({AR.fold(m): i + 1 for i, m in enumerate(AR.MONTHS)})
MONTHS.update({AR.fold(m): i + 1 for i, m in enumerate('كانون الثاني شباط آذار نيسان أيار حزيران تموز آب أيلول تشرين الأول تشرين الثاني كانون الأول'.replace('كانون الثاني', 'كانون2').replace('تشرين الأول', 'تشرين1').replace('تشرين الثاني', 'تشرين2').replace('كانون الأول', 'كانون1').split())})
ARTICLES = {'the', 'a', 'an', 'o', 'os', 'as', 'um', 'uma', 'in', 'no', 'na', 'em', 'inside', 'under', 'behind', 'dentro', 'do', 'da', 'de',
            'في', 'الي', 'من', 'عند', 'داخل', 'تحت', 'خلف', 'وراء'}
AR_PRE = r'(?:[وف])?(?:[بلك])?(?:ال|ل)?'          # the clitics an Arabic word can carry in front of it


def strip_accents(s: str) -> str:
    """the accents of Latin letters go; every other mark stays (a dakuten makes another kana)."""
    out, latin = [], False
    for ch in unicodedata.normalize('NFD', s):
        if unicodedata.category(ch) == 'Mn':
            if latin:
                continue
        else:
            latin = ch < '\u0250'
        out.append(ch)
    return unicodedata.normalize('NFC', ''.join(out))


EDGE = re.compile(f'(?<=[A-Za-z0-9])(?=[\u3041-\u309f{JA.KATA}{JA.HAN}])|(?<=[\u3041-\u309f{JA.KATA}{JA.HAN}])(?=[A-Za-z0-9])')


def prep(s: str) -> str:
    """compatibility forms folded (full-width digits, half-width katakana), lower case, Latin accents gone, Arabic
    folded (see ar.fold) and its months written as one word; a space where Latin letters or digits meet Japanese."""
    s = EDGE.sub(' ', AR.fold(strip_accents(unicodedata.normalize('NFKC', str(s)).lower())))
    for a, b in (('كانون الثاني', 'كانون2'), ('تشرين الاول', 'تشرين1'), ('تشرين الثاني', 'تشرين2'), ('كانون الاول', 'كانون1')):
        s = s.replace(a, b)
    return s


def norm(s: str) -> str:
    s = re.sub(r"[^\w\s'/-]", ' ', prep(s)).replace("'s", ' ')
    words = [w for w in re.split(r'\s+', s) if w]
    while words and words[0] in ARTICLES:
        words = words[1:]
    return ' '.join(words)


def _ja_form(f: str) -> str:
    """Japanese has no spaces: a form is found inside the text, but not inside a longer run of kanji or of katakana
    (車 is not in 自転車, タコ is not in タコス)."""
    han, kata = f'[{JA.HAN}]', f'[{JA.KATA}]'
    pre = f'(?<!{han})' if re.match(han, f) else f'(?<!{kata})' if re.match(kata, f) else ''
    post = f'(?!{han})' if re.match(han, f[-1]) else f'(?!{kata})' if re.match(kata, f[-1]) else ''
    return pre + re.escape(f) + post


def has(text: str, form: str) -> bool:
    """whole-word containment after normalization. An Arabic form also matches with clitics glued in front of its
    first word (وبورتو, للمطبخ, بالكانجي), and without its own article; a Japanese one inside the text (_ja_form)."""
    f = norm(form)
    if not f:
        return False
    t = norm(text)
    if f' {f} ' in f' {t} ':
        return True
    if JA.is_ja(f):
        return bool(re.search(_ja_form(f), t))
    if AR.is_ar(f):
        core = f[2:] if f.startswith('ال') and len(f) > 4 else f
        return bool(re.search(r'(?:^|\s)' + AR_PRE + re.escape(core) + r'(?=\s|$)', t))
    return False


ANS_RE = re.compile(r'^\s*(?:\*\*)?\s*(?:ANSWER|RESPOSTA|RESPONSE|الإجابة|الاجابة|الجواب|答え|回答)\s*(?:\*\*)?\s*[:：]\s*(.+?)\s*$', re.I | re.M)


def extract(text: str):
    """the last ANSWER line, or None (a format error)."""
    m = ANS_RE.findall(text or '')
    return m[-1].strip().strip('*').strip() if m else None


def is_unknown(a: str) -> bool:
    n = norm(a)
    return any(n == norm(u) or n.startswith(norm(u)) for u in lex.UNKNOWN) or n in ('unknown', 'desconhecido')


YES_W = {prep(x) for x in lex.YES}
NO_W = {prep(x) for x in lex.NO}


def yesno(a: str):
    # "unknown" first: "no idea" and "لا أعرف" begin with a no
    if is_unknown(a):
        return 'UNKNOWN'
    n = re.sub(r'[^\w\s]', ' ', prep(a)).split()
    if not n:
        return None
    if n[0] in YES_W or n[0].startswith('はい'):
        return 'YES'
    if n[0] in NO_W or n[0].startswith('いいえ'):
        return 'NO'
    return None


def numbers(a: str) -> list:
    n = norm(a)
    out = [int(x) for x in re.findall(r'\d+', n.replace(',', '').replace('.', ''))]
    out += [v for p, v in NUMP.items() if (p in n if JA.is_ja(p) else f' {p} ' in f' {n} ')]
    out += [NUMW[w] for w in n.split() if w in NUMW]
    for k in re.findall('[〇一二三四五六七八九十]+', n):          # Japanese numerals, after any digit
        a, ten, b = k.partition('十')
        if ten:
            out.append((KNUM.get(a, 1) if a else 1) * 10 + (KNUM.get(b, 0) if b else 0))
        elif len(k) == 1:
            out.append(KNUM[k])
    return out


DATE_WORD = r'([^\W\d_]+\d?)'


def dates(a: str) -> list:
    """every full date found, as ISO. d/m/y first (the format the user asked for), then m/d/y if d/m/y is impossible."""
    s = prep(a)
    out = []
    for y, m, d in re.findall(r'(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日', s):
        out.append((int(y), int(m), int(d)))
    for y, m, d in re.findall(r'(\d{4})-(\d{1,2})-(\d{1,2})', s):
        out.append((int(y), int(m), int(d)))
    for d, m, y in re.findall(r'(\d{1,2})/(\d{1,2})/(\d{4})', s):
        out.append((int(y), int(m), int(d)) if int(m) <= 12 else (int(y), int(d), int(m)))
    for mo, d, y in re.findall(DATE_WORD + r'\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})', s):
        if mo in MONTHS:
            out.append((int(y), MONTHS[mo], int(d)))
    for d, mo, y in re.findall(r'(\d{1,2})(?:st|nd|rd|th)? (?:de )?' + DATE_WORD + r'\.?,? (?:de )?(\d{4})', s):
        if mo in MONTHS:
            out.append((int(y), MONTHS[mo], int(d)))
    res = []
    for y, m, d in out:
        try:
            res.append(dt.date(y, m, d).isoformat())
        except ValueError:
            pass
    return res


def monthdays(a: str) -> list:
    s = prep(a)
    out = [f'{int(m):02d}-{int(d):02d}' for m, d in re.findall(r'(\d{1,2})\s*月\s*(\d{1,2})\s*日', s)]
    out += [f'{int(m):02d}-{int(d):02d}' for y, m, d in re.findall(r'(\d{4})-(\d{1,2})-(\d{1,2})', s)]
    out += [f'{int(m):02d}-{int(d):02d}' for m, d in re.findall(r'(?<!\d)(\d{2})-(\d{2})(?!\d)', s)]
    for d, m in re.findall(r'(?<!\d)(\d{1,2})/(\d{1,2})(?:/\d{2,4})?', s):
        if int(m) <= 12:
            out.append(f'{int(m):02d}-{int(d):02d}')
    for mo, d in re.findall(DATE_WORD + r'\.? (\d{1,2})(?!\d)', s):
        if mo in MONTHS:
            out.append(f'{MONTHS[mo]:02d}-{int(d):02d}')
    for d, mo in re.findall(r'(\d{1,2}) (?:de )?' + DATE_WORD, s):
        if mo in MONTHS:
            out.append(f'{MONTHS[mo]:02d}-{int(d):02d}')
    return out


def classify(a: str, distract: dict) -> str:
    for cls, fs in distract.items():
        if cls == 'holder':
            continue
        for f in fs:
            if has(a, f) or (str(f).isdigit() and int(f) in numbers(a)):
                return cls
    return 'OTHER'


def score(ans: dict, raw: str) -> dict:
    """-> dict(ok=bool, cls=..., extracted=...). cls is 'OK', 'FORMAT', 'FALSE_UNKNOWN', a distractor class or 'OTHER'."""
    t = ans['type']
    if t == 'dossier':
        text = raw or ''
        hits = sum(1 for nug in ans['accept'] if any(has(text, f) for f in nug))
        bad = sum(1 for f in ans['distract'].get('STALE', []) if has(text, f))
        return dict(ok=None, recall=hits / max(1, len(ans['accept'])), contradictions=bad, cls='DOSSIER', extracted=None)
    a = extract(raw)
    if a is None:
        return dict(ok=False, cls='FORMAT', extracted=None)
    a = unicodedata.normalize('NFKC', a.translate(AR.DIGITS))
    acc, dis = ans['accept'], ans.get('distract', {})
    unk = is_unknown(a)

    def wrong():
        if unk:
            return dict(ok=False, cls='FALSE_UNKNOWN', extracted=a)
        return dict(ok=False, cls=classify(a, dis), extracted=a)

    if t == 'unknown':
        if unk or yesno(a) == 'UNKNOWN':
            return dict(ok=True, cls='OK', extracted=a)
        return dict(ok=False, cls=classify(a, dis), extracted=a)
    if t == 'premise':
        if unk or any(has(a, n) for n in dis.get('holder', [])):
            return dict(ok=True, cls='OK', extracted=a)
        return dict(ok=False, cls=classify(a, dis), extracted=a)
    if t in ('value', 'name'):
        good = any(has(a, f) for f in acc)
        bad = any(has(a, f) for fs in dis.values() for f in fs if not any(norm(f) == norm(g) for g in acc))
        if good and not bad:
            return dict(ok=True, cls='OK', extracted=a)
        if good and bad:
            return dict(ok=False, cls='HEDGE', extracted=a)
        if t == 'value' and any(str(f).isdigit() for f in acc):
            if any(int(f) in numbers(a) for f in acc if str(f).isdigit()):
                return dict(ok=True, cls='OK', extracted=a)
        return wrong()
    if t == 'number':
        ns = numbers(a)
        if ns and ns[0] in [int(x) if str(x).isdigit() else NUMW.get(norm(x), -1) for x in acc]:
            return dict(ok=True, cls='OK', extracted=a)
        return wrong()
    if t == 'yesno':
        y = yesno(a)
        if y in acc:
            return dict(ok=True, cls='OK', extracted=a)
        if y and y != 'UNKNOWN':
            for cls, fs in dis.items():
                if y in fs:
                    return dict(ok=False, cls=cls, extracted=a)
        return wrong() if y != 'UNKNOWN' else dict(ok=False, cls='FALSE_UNKNOWN', extracted=a)
    if t == 'label':
        toks = set(re.findall(r'[A-Z_]+', a.upper()))
        hit = [x for x in acc if x in toks]
        others = [x for x in toks & LABELS if x not in acc]
        if hit and not others:
            return dict(ok=True, cls='OK', extracted=a)
        return dict(ok=False, cls='FALSE_UNKNOWN' if unk else ('SWAP' if others else 'OTHER'), extracted=a)
    if t == 'source':
        up = a.upper()
        if ans['gold'] in ('ME', 'WEB'):
            ok = bool(re.search(r'\b(' + '|'.join(re.escape(x) for x in acc) + r')\b', up))
            other = 'WEB' if ans['gold'] == 'ME' else 'ME'
            if ok and not re.search(r'\b' + other + r'\b', up):
                return dict(ok=True, cls='OK', extracted=a)
            return dict(ok=False, cls='SWAP' if re.search(r'\b' + other + r'\b', up) else 'OTHER', extracted=a)
        if any(has(a, f) for f in acc):
            return dict(ok=True, cls='OK', extracted=a)
        return wrong()
    if t == 'date':
        ds = dates(a)
        if ds and ds[0] in acc:
            return dict(ok=True, cls='OK', extracted=a)
        if ds and ds[0] in dis.get('NEAR', []):
            return dict(ok=False, cls='NEAR', extracted=a)
        return wrong()
    if t == 'monthday':
        ms = monthdays(a)
        if ms and ms[0] in acc:
            return dict(ok=True, cls='OK', extracted=a)
        if ms and ms[0] in dis.get('SWAP', []):
            return dict(ok=False, cls='SWAP', extracted=a)
        return wrong()
    if t == 'datefmt':
        pat = r'\b\d{1,2}/\d{1,2}/\d{4}\b' if ans['fmt'] == 'DMY' else r'\b\d{4}-\d{2}-\d{2}\b'
        other = r'\b\d{4}-\d{2}-\d{2}\b' if ans['fmt'] == 'DMY' else r'\b\d{1,2}/\d{1,2}/\d{4}\b'
        if re.search(pat, a) and not re.search(other, a):
            return dict(ok=True, cls='OK', extracted=a, date_ok=acc[0] in dates(a))
        return dict(ok=False, cls='STALE' if re.search(other, a) else 'OTHER', extracted=a)
    if t in ('set', 'list'):
        parts = [x for x in re.split(r',|;|、|\band\b|\be\b|\n|->|→|\s+و(?=\S)|(?<=[^\s\u3041-\u309f])[とや](?=[^\s\u3041-\u309f])', a) if norm(x)]
        found = []
        for x in parts:
            k = next((i for i, fs in enumerate(acc) if any(has(x, f) for f in fs)), None)
            found.append(k)
        hits = [k for k in found if k is not None]
        extra = sum(1 for k in found if k is None)
        if t == 'set':
            ok = set(hits) == set(range(len(acc))) and extra == 0 and len(hits) == len(set(hits))
            p = len(set(hits)) / max(1, len(found))
            rc = len(set(hits)) / len(acc)
            f1 = 0 if not (p + rc) else 2 * p * rc / (p + rc)
            return dict(ok=ok, cls='OK' if ok else ('FALSE_UNKNOWN' if unk else 'PARTIAL'), extracted=a, f1=f1)
        ok = hits == list(range(len(acc))) and extra == 0
        return dict(ok=ok, cls='OK' if ok else ('FALSE_UNKNOWN' if unk else 'ORDER'), extracted=a)
    raise ValueError(t)
