"""Checks of the bench itself: every probe is answerable by its own gold (in Latin and, for names and cities, in
Arabic script), every distractor is rejected and named, evidence values appear in the rendered text, gap probes share
no content word with their evidence, morphology probes share no identical one, the builds of one seed in the three
languages are the same world, and no name reads like another in either script."""
import re
import sys

from . import ar as AR
from . import ja as JA
from . import lex
from .scenarios import build
from .score import score, norm
from .world import LANGS, ALT, CROSS_DIMS, mixed

AR_STOP = {AR.fold(x) for x in lex.STOP}


def content(text, lang):
    """the content words of a text: for Arabic, with the clitics in front stripped; for Japanese, which has no
    words to split, the pairs of kanji or katakana in a row (the hiragana between them is grammar)."""
    if lang == 'ja':
        runs = re.findall(f'[{JA.HAN}{JA.KATA}]+', text)
        return {r[i:i + 2] for r in runs for i in range(len(r) - 1)} | {r for r in runs if len(r) == 1 and re.match(f'[{JA.HAN}]', r)}
    ws = [x for x in re.findall(r'\w+', norm(text)) if x not in lex.STOP and AR.fold(x) not in AR_STOP]
    if lang == 'ar':
        out = []
        for x in ws:
            for c in sorted(AR.CLITICS, key=len, reverse=True):
                if x.startswith(c) and len(x) - len(c) >= 3:
                    x = x[len(c):]
                    break
            out.append(x)
        return {x for x in out if len(x) >= 3}
    return {x for x in ws if len(x) > 3}


def render_gold(p):
    a = p['ans']
    t = a['type']
    if t in ('unknown',):
        return 'ANSWER: UNKNOWN'
    if t == 'premise':
        return 'ANSWER: UNKNOWN'
    if t in ('set', 'list'):
        return 'ANSWER: ' + ', '.join(x[0] for x in a['accept'])
    if t == 'datefmt':
        y, m, d = a['accept'][0].split('-')
        return 'ANSWER: ' + (f'{int(d)}/{int(m)}/{y}' if a['fmt'] == 'DMY' else a['accept'][0])
    if t == 'monthday':
        return 'ANSWER: ' + a['accept'][0]
    if t == 'dossier':
        return '\n'.join(x[0] for x in a['accept'])
    return 'ANSWER: ' + str(a['accept'][0])


def check(seed, lang, verbose=False):
    w = build(seed, lang)
    bad = []
    for p in w.probes:
        r = score(p['ans'], render_gold(p))
        if not r.get('ok') and p['ans']['type'] != 'dossier':
            bad.append(('gold', p['id'], p['ans']['type'], render_gold(p), r))
        for script in ('ar', 'ja'):
            g_s = w.to_script(render_gold(p), script)
            if g_s != render_gold(p) and p['ans']['type'] != 'dossier' and not score(p['ans'], g_s)['ok']:
                bad.append((f'gold-{script}-script', p['id'], g_s))
        if p['ans']['type'] == 'dossier':
            if r['recall'] < 1:
                bad.append(('gold-dossier', p['id'], r))
            continue
        for cls, fs in p['ans'].get('distract', {}).items():
            if cls in ('holder', 'fmt'):
                continue
            for f in fs[:2]:
                if p['ans']['type'] in ('value', 'name') and any(norm(f) == norm(g) for g in p['ans']['accept']):
                    continue
                r = score(p['ans'], f'ANSWER: {f}')
                if r['ok']:
                    bad.append(('distractor-accepted', p['id'], cls, f))
                elif p['ans']['type'] not in ('label', 'set', 'list', 'source') and r['cls'] not in (cls, 'HEDGE', 'SWAP', 'STALE'):
                    bad.append(('distractor-misnamed', p['id'], cls, f, r['cls']))
        if p['ans']['type'] not in ('unknown', 'premise'):
            r = score(p['ans'], 'ANSWER: UNKNOWN')
            if r['ok'] and p['ans']['type'] != 'yesno':
                bad.append(('unknown-accepted', p['id']))
        r = score(p['ans'], 'I think it was probably something like that.')
        if r['ok']:
            bad.append(('no-answer-line-accepted', p['id']))
    # evidence values appear in the text of their witnesses
    for p in w.probes:
        a = p['ans']
        if a['type'] in ('value', 'name') and p['witness'] and p['dim'] not in ('I4', 'A2', 'M4'):
            text = ' '.join(w.events[e]['text'] for e in p['witness'])
            if not any(re.search(re.escape(norm(f)), norm(text)) for f in a['accept']):
                bad.append(('evidence-missing', p['id'], a['accept'][:2], text[:120]))
    # gap probes: no shared content word (nor a 5-letter stem, 4 in Arabic) with the evidence; morphology probes: no
    # identical content word, though the stems are shared
    frame = (content('Which of my friends Qual dos meus amigos أي من أصدقائي', 'ar') | content('Which of my friends Qual dos meus amigos', 'en')
             | content('友達の中で、のは誰？', 'ja'))
    k = 4 if lang == 'ar' else 2 if lang == 'ja' else 5
    for p in w.probes:
        if p.get('mode') not in ('gap', 'forms'):
            continue
        ev = w.events[p['witness'][0]]['text']
        qw, ew = content(p['q'], lang) - frame, content(ev, lang) - {JA.translit(n)[i:i + 2] for n in w.genders for i in range(8)}
        if lang == 'ja':
            phrase = re.sub(r'^友達の中で、|のは誰？$', '', p['q'])
            if p['mode'] == 'forms' and phrase in ev:
                bad.append(('forms-identical-word', p['id'], phrase))
            if p['mode'] == 'gap' and qw & ew:
                bad.append(('gap-overlap', p['id'], qw & ew))
            continue
        if p['mode'] == 'gap' and ({x[:k] for x in qw} & {x[:k] for x in ew}):
            bad.append(('gap-overlap', p['id'], qw & ew or ({x[:k] for x in qw} & {x[:k] for x in ew})))
        raw_q = {x for x in re.findall(r'\w+', norm(p['q'])) if x not in lex.STOP} - frame
        raw_e = set(re.findall(r'\w+', norm(ev)))
        if p['mode'] == 'forms' and raw_q & raw_e - {norm(x) for x in w.genders}:
            bad.append(('forms-identical-word', p['id'], raw_q & raw_e))
    # no gender mark left unresolved, no Latin name left in Arabic text
    for e in w.events:
        if '⟨' in e['text'] or '⟩' in e['text']:
            bad.append(('mark', e['id'], e['text'][:80]))
        if lang in ('ar', 'ja') and re.search(r'(?<![A-Za-z])(' + '|'.join(map(re.escape, w.genders)) + r')(?![A-Za-z])', e['text']):
            bad.append((f'latin-name-in-{lang}', e['id'], e['text'][:80]))
    for p in w.probes:
        if '⟨' in p['q']:
            bad.append(('mark', p['id'], p['q'][:80]))
    # unique names, in both scripts
    names = list(w.genders)
    keys = [AR.key(n) for n in names]
    kana = [JA.translit(n) for n in names]
    if (len(set(names)) != len(names) or any(AR.clash(a, b) for i, a in enumerate(keys) for b in keys[i + 1:])
            or any(JA.clash(a, b) for i, a in enumerate(kana) for b in kana[i + 1:])):
        bad.append(('names', names))
    return w, bad


def check_mixed(seed, lang, alt):
    """the builds of one seed in two languages are the same world (mixed() asserts it) and the mixed world has
    questions with evidence in the other language in every dimension that has evidence."""
    bad = []
    try:
        _, events, probes, alt_days = mixed(build(seed, lang), build(seed, alt))
    except AssertionError as e:
        return [('not-the-same-world', lang, alt, str(e)[:200])]
    if len(alt_days) != 6:
        bad.append(('alt-days', alt_days))
    xl = [p for p in probes if p.get('mode') == 'xlang']
    if not xl or any(p['lang'] == events[p['witness'][0]]['lang'] for p in xl):
        bad.append(('xlang', [p['id'] for p in xl]))
    cross = {p['dim'] for p in probes if p['cross']}
    for d in CROSS_DIMS:
        if d not in cross:
            bad.append(('no-cross-language-question', d))
    return bad


SCORER = [  # (text, form, found): the matching rules no world is sure to exercise
    ('タコスを頼んだ', 'タコ', False), ('タコのグリル', 'タコ', True), ('自転車で来た', '車', False), ('車の中', '車', True),
    ('ガレージ', 'カレージ', False), ('ブレリス・カリランです', 'ブレリス', True), ('Kalmar Pressで働いている', 'Kalmar Press', True),
    ('لبورتو', 'بورتو', True), ('للمطبخ', 'المطبخ', True), ('café', 'cafe', True), ('Porto', 'Port', False),
]


def scorer_checks():
    from .score import has, numbers, dates, yesno
    bad = [('has', t, f) for t, f, want in SCORER if has(t, f) != want]
    for got, want in ((numbers('三人'), [3]), (numbers('約8分'), [8]), (dates('２０２６年４月８日'), ['2026-04-08']),
                      (yesno('いいえ'), 'NO'), (yesno('لا أعرف'), 'UNKNOWN'), (yesno('no idea'), 'UNKNOWN')):
        if got != want:
            bad.append(('scorer', got, want))
    return bad


def report_checks():
    """The capped column: a question that hit the tool-call cap stays in the verdict and leaves the
    placar beside it. Without that separation a difference in spinning reads as a difference in memory."""
    from .report import compare, summarize
    bad = []

    def it(id, dim, group, ok, capped=False):
        return dict(id=id, base=id, dim=dim, group=group, at='end', secondary=False, mode=None, lang='en',
                    cross=False, ok=ok, cls='' if ok else 'FORMAT', capped=capped, extracted=None, type='value')

    items = [it('1', 'F1', 'g1', True), it('2', 'F1', 'g1', False, capped=True), it('5', 'F1', 'g3', True, capped=True),
             it('3', 'F2', 'g2', True), it('4', 'F2', 'g2', True)]
    s = summarize(items)
    if s['capped'] != 2:
        bad.append(('capped count', s['capped'], 2))
    if abs(float(s['overall']) - 0.75) > 1e-9:
        bad.append(('the verdict keeps the capped in', s['overall'], 0.75))
    if abs(float(s['overall_open']) - 1.0) > 1e-9:
        bad.append(('the placar beside it drops them', s['overall_open'], 1.0))
    clean = summarize([it('1', 'F1', 'g1', True), it('2', 'F2', 'g2', False)])
    if clean['capped'] or clean['overall_open'] != clean['overall']:
        bad.append(('nothing capped: the two placars are the same',
                    (clean['capped'], clean['overall_open'], clean['overall']), (0, 0.5, 0.5)))
    c = compare([(None, [it('1', 'F1', 'g1', True), it('2', 'F2', 'g2', False, capped=True)],
                       [it('1', 'F1', 'g1', True), it('2', 'F2', 'g2', True)])])
    if (c['capped_a'], c['capped_b']) != (1, 0):
        bad.append(('compare counts the cap per side', (c['capped_a'], c['capped_b']), (1, 0)))
    if not c['open_a'] or not c['open_b'] or abs(float(c['open_a']) - 1.0) > 1e-9 or abs(float(c['open_b']) - 1.0) > 1e-9:
        bad.append(('compare shows both sides without the cap', (c['open_a'], c['open_b']), (1.0, 1.0)))
    return bad


def run(seeds):
    total = 0
    sc = scorer_checks()
    total += len(sc)
    print(f'scorer: {len(SCORER) + 6} cases, {len(sc)} problems')
    for b in sc:
        print('   ', b)
    rc = report_checks()
    total += len(rc)
    print(f'report: the capped column, {len(rc)} problems')
    for b in rc:
        print('   ', b)
    for seed in seeds:
        for lang in LANGS:
            w, bad = check(seed, lang)
            bad += check_mixed(seed, lang, ALT[lang])
            total += len(bad)
            print(f'{seed}/{lang}: {len(w.probes)} probes, {len(w.events)} events, {len(bad)} problems')
            for b in bad[:12]:
                print('   ', b)
    return total


if __name__ == '__main__':
    sys.exit(1 if run(sys.argv[1:] or ['A', 'B', 'C']) else 0)
