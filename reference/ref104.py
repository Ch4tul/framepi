# framepi 1.04 — executable reference of the core (src/core) and of the pure functions of the Pi layer. §n = sections of framepi-1.04.md (changes since 1.01a are marked 1.01b, 1.02, 1.03 or 1.04).
# One file, by layers, no variants. For the CORE, if this file and the text disagree, this file wins.
import sqlite3, hashlib, re, unicodedata, math, datetime

# ═════════════════════════════════════════════════════════════════════ CONSTANTS (src/core/constants.ts)
C = dict(facts=5, rules=2, perCall=8, perRun=24, frameChars=500, nesting=6, treeLevels=8,
         viewChars=900, viewLevels=3, searchChars=3000, searchLevels=6, searchLimit=12, focusTerms=30, terms=20,
         commonMin=50, commonFrac=0.1, candidates=50, editedMax=30, duplicatesMax=3, similar=0.5, triggerHits=2,
         staleDays=90, near=2, exampleLimit=20, sentenceWords=12, aboveMax=3, focusTokens=200, endChars=600, evidence=4, specificPer=300, sameStart=4, endingsPer=1000, beginningsShare=0.5, beginningsMin=5, kanaPairs=2, relearn=1.1)
DAY = 86400000
VERSION = 2                # 1.01b: the contexts table (a file of version 1 is migrated on open)

# ═════════════════════════════════════════════════════════════════════ LANGUAGE (pure)
def norm(s):
    """lowercase; compatibility forms folded (fullwidth ＡＢＣ, halfwidth ｶﾅ, ligatures: NFKC); the accents of LATIN letters go (in practice
    they are optional); every other mark stays (in Devanagari, Thai or a kana voicing mark it is part of the letter)."""
    s = s.lower()
    if s.isascii(): return s
    out, latin = [], False
    for c in unicodedata.normalize('NFKD', s):
        if unicodedata.category(c)[0] == 'M':
            if latin: continue
        else: latin = c.isalpha() and c < '\u0250'
        out.append(c)
    return unicodedata.normalize('NFC', ''.join(out))

def unspaced(c):
    """scripts written without spaces between words: Thai, Lao, Myanmar, Khmer, kana and Han."""
    o = ord(c)
    return (0x0E00 <= o <= 0x0EFF or 0x1000 <= o <= 0x109F or 0x1780 <= o <= 0x17FF or 0x3005 <= o <= 0x3007 or 0x3040 <= o <= 0x30FF
            or 0x3400 <= o <= 0x4DBF or 0x4E00 <= o <= 0x9FFF or 0xF900 <= o <= 0xFAFF or 0xFF66 <= o <= 0xFF9F or 0x20000 <= o <= 0x3FFFF)
def units(w):
    """letters with their marks: the units of a word."""
    out = []
    for c in w:
        if out and unicodedata.category(c)[0] == 'M': out[-1] += c
        else: out.append(c)
    return out
def pairs(w): u = units(w); return [a + b for a, b in zip(u, u[1:])]
def pieces(s):
    """normalized text -> [(word, letters, unspaced)]: words = runs of letters, marks and digits; a run changes when the script changes
    between spaced and unspaced."""
    if s.isascii(): return [(w, len(w), False) for w in re.split(r'[\W_]+', s) if w]
    out, run, cont = [], '', False
    for c in s + ' ':
        cat = unicodedata.category(c)[0]
        if cat == 'M' and run: run += c; continue
        if cat in 'LN' and (not run or unspaced(c) == cont): run += c; cont = unspaced(c); continue
        if run: out.append((run, len(units(run)), cont))
        run, cont = (c, unspaced(c)) if cat in 'LN' else ('', False)
    return out

def words_of(s, short=True, whole=False):
    """every token of s, in order and with repeats: words of 3+ letters; short=True also those of 2 letters (except 'ok', the value of
    outcome) — inside a frame's free text a 2-letter word is an article or a preposition in any language, outside it a name (§3.3). A run of an
    unspaced script gives its overlapping PAIRS of letters (whole=True: the run itself, as a trigger keeps it), the way Chinese, Japanese and
    Thai are searched."""
    out = []
    for w, n, cont in pieces(norm(s)):
        for t in (pairs(w) if cont and n > 1 and not whole else [w]):
            if cont or n >= 3 or (n == 2 and short and t != 'ok'): out.append(t)
    return out
def ends_of(t, n=None):
    """a long text by its first and last 600 characters (C endChars): a user's request (its question is usually at the end of a paste, §4.1) and a
    tool result (§7.2, §7.3) are read this way."""
    n = n or C['endChars']; return t if len(t) <= 2 * n else t[:n] + ' ' + t[-n:]
def tokens(s, limit=200, short=True, whole=False):
    """the tokens of s: words_of without repeats, max `limit`."""
    return list(dict.fromkeys(words_of(s, short, whole)))[:limit]

def has_digit(w): return any(unicodedata.category(c)[0] == 'N' for c in w)   # \p{N}, as in the tokenizer
def common_start(a, b):
    n = 0
    for x, y in zip(a, b):
        if x != y: break
        n += 1
    return n
def endings(a, b):
    """what is left of two words after their common start, as an unordered pair: (migrate, migration) -> ('e', 'ion')."""
    n = common_start(a, b); return tuple(sorted((a[n:], b[n:])))
def pair_counts(words, least=1):
    """how many STEMS share each pair of endings: a start s of 4+ letters shares (x, y) when s+x and s+y are both words and x, y begin
    differently (so s is all they have in common). A pair cannot be shared by more stems than there are words ending with each side,
    so endings of fewer than `least` words are not paired at all: the count stays linear in the vocabulary, and nothing below `least` is lost."""
    S = C['sameStart']; ends, by, E = {}, {}, {}
    for w in words:
        for n in range(S, len(w) + 1): ends[w[n:]] = ends.get(w[n:], 0) + 1
    for w in words:
        for n in range(S, len(w) + 1):
            if ends[w[n:]] >= least: by.setdefault(w[:n], []).append(w[n:])
    for xs in by.values():
        for k, x in enumerate(xs):
            for y in xs[k + 1:]:
                if x[:1] != y[:1]: e = tuple(sorted((x, y))); E[e] = E.get(e, 0) + 1
    return E
def alphabet(c):
    """the Unicode region of a letter: Latin is one (as in norm), every other script its block of 256 code points, a Korean syllable by its
    first jamo. Words of different alphabets never share a core of 4 letters, so they never make a pair together."""
    return 0 if c < '\u0250' else ord(unicodedata.normalize('NFD', c)[0]) >> 8
def learn_affixes(words):
    """the memory's own morphology, at both ends of its words (§3.4): (pairs of endings, their bar, pairs of beginnings, their bar per alphabet).
    Endings that recur on many stems are inflection; a pair seen once is chance. The beginnings are the same count over the words read
    backwards, with a higher bar: at least half as often as the most frequent pair of endings OF THE SAME ALPHABET — Arabic al-/wa- and Hebrew
    ha-/be-/le- reach it, meaning-changing prefixes (re-, des-, un-, не-) never come close, and an alphabet is not measured against another's plural.
    Each count skips what cannot decide: endings shared by fewer stems than the bar with the prior (V/1000 - 2) and than 10 (where the most
    frequent pair starts to move the bar of beginnings); beginnings below their alphabet's bar."""
    W = [w for w in words if len(w) >= C['sameStart'] and not unspaced(w[0]) and not has_digit(w)]
    eb = max(2, len(W) / C['endingsPer']); E = pair_counts(W, min(eb - 2, C['beginningsMin'] / C['beginningsShare']))
    bb, by, B = {}, {}, {}
    for (x, y), n in E.items():                                         # one of the two endings has letters: they say the alphabet
        a = alphabet((x or y)[0]); bb[a] = max(bb.get(a, C['beginningsMin']), C['beginningsShare'] * n)
    for w in W: by.setdefault(alphabet(w[-1]), []).append(w[::-1])     # words that share an end share its alphabet
    for a, ws in by.items(): B.update(pair_counts(ws, bb.get(a, C['beginningsMin'])))
    return E, eb, B, bb, learn_kana(words)
def hira(c): return '\u3041' <= c <= '\u309f'
def learn_kana(words):
    """Japanese conjugates in the kana after a kanji stem (書く/書いた, 見る/見た, 飲む/飲んだ). The memory's pairs of letters already
    hold a kanji with the kana that came after it; two kana seen after the same kanji, after C['kanaPairs'] kanji or more, are a
    conjugation; on one, chance (生き/生ま). Counted by kanji, as endings are by stem."""
    after, J = {}, {}
    for w in words:
        u = units(w)
        if len(u) == 2 and unspaced(u[0][0]) and not hira(u[0]) and hira(u[1]): after.setdefault(u[0], set()).add(u[1])   # a unit can carry marks
    for ks in after.values():
        ks = sorted(ks)
        for i, x in enumerate(ks):
            for y in ks[i + 1:]: J[(x, y)] = J.get((x, y), 0) + 1
    return J
COLD = ({}, 2, {}, {}, {})                                              # a memory that has learned nothing
def same_word(a, b, known=COLD):
    """the same word in another form, in any language: equal; or, with no digit, a common start of 4+ letters whose pair of endings the memory
    knows (2 fewer if the start is 2/3 of the longer word, so a new memory already links test/tests, falha/falhou, migrate/migrated); or a
    common end of 4+ letters whose pair of beginnings it knows (§3.4)."""
    if a == b: return True
    if unspaced(a[0]) or unspaced(b[0]) or has_digit(a) or has_digit(b): return False
    E, eb, B, bb = known[:4]; n = common_start(a, b)
    if n >= C['sameStart'] and E.get(endings(a, b), 0) >= eb - (2 if 3 * n >= 2 * max(len(a), len(b)) else 0): return True
    return common_start(a[::-1], b[::-1]) >= C['sameStart'] and B.get(endings(a[::-1], b[::-1]), 0) >= bb.get(alphabet(a[-1]), C['beginningsMin'])
def kana_hit(g, P, after, J):
    """Japanese: a word of kanji (or katakana) and the kana after them is found when, in each of its pieces (寿司を食べる: 寿司を, 食べる),
    the pairs of the stem are there and its last kanji is followed by a kana that conjugates from the word's own: the same one, a pair the
    memory learned (learn_kana), or any when the stem has two kanji or more, too specific to be another word. No list of the language."""
    u, segs = units(g), [[]]
    for i, c in enumerate(u):
        if i and hira(u[i - 1]) and not hira(c): segs.append([])
        segs[-1].append(c)
    for seg in segs:
        k = 0
        while k < len(seg) and not hira(seg[k]): k += 1
        stem, tail = seg[:k], seg[k:]
        if not stem or not tail:                                       # all kana, or no kana: its pairs, as any unspaced word
            if not (all(p in P for p in pairs(''.join(seg))) if len(seg) > 1 else any(seg[0] in r for r in P)): return False
            continue
        if len(stem) > 1 and not all(p in P for p in pairs(''.join(stem))): return False
        if not any(h == tail[0] or len(stem) > 1 or J.get(tuple(sorted((h, tail[0]))), 0) >= C['kanaPairs'] for h in after.get(stem[-1], ())):
            return False
    return True
def word_hits(G, R, known=COLD):
    """the words of G that are the same word as some word of R; a word of an unspaced script is found when all its pairs are in R (or,
    of one letter, inside a word of R), and a Japanese one also by its stem (kana_hit). G may be large (every trigger word of the file):
    it is bucketed by its first and last 4 letters once."""
    R = set(R); S = C['sameStart']; start, end, out, P, after = {}, {}, set(), None, None
    for g in G:
        if g in R: out.add(g)
        elif unspaced(g[0]):
            if P is None: P = R | {p for r in R if unspaced(r[0]) for p in pairs(r)}
            if all(p in P for p in pairs(g)) if len(units(g)) > 1 else any(g in r for r in R): out.add(g)
            elif any(hira(c) for c in g) and any(not hira(c) for c in g):
                if after is None:
                    after = {}
                    for p in P:
                        v = units(p)
                        if len(v) == 2 and unspaced(v[0][0]) and not hira(v[0]) and hira(v[1]): after.setdefault(v[0], set()).add(v[1])
                if kana_hit(g, P, after, known[4]): out.add(g)
        else: start.setdefault(g[:S], []).append(g); end.setdefault(g[-S:], []).append(g)
    for r in R:
        for g in start.get(r[:S], []) + end.get(r[-S:], []):
            if g not in out and same_word(g, r, known): out.add(g)
    return out
def overlap(a, b):
    a, b = set(a), set(b)
    return len(a & b) / max(len(a), len(b)) if (a or b) else 0.0

# ---------------- strict parser
# value = ('frame', name, [(role|None, value, (start, end))]) | ('list', [values]) | ('str', text) | ('atom', text)
class FrameError(Exception): pass
def name_end(t, i):
    """end of the NAME that starts at i (a letter or _, then letters, marks, digits, _ . -), or i if there is none."""
    if i >= len(t) or not (t[i] == '_' or unicodedata.category(t[i])[0] == 'L'): return i
    j = i + 1
    while j < len(t) and (t[j] in '_.-' or unicodedata.category(t[j])[0] in 'LMN'): j += 1
    return j
ATOM_FORBIDDEN = set(',()[]="')
REF = re.compile(r'#[1-9][0-9]*')
BLANK = ' \t\n'

class _Parser:
    def __init__(s, t): s.t = t; s.i = 0
    def ws(s):
        while s.i < len(s.t) and s.t[s.i] in BLANK: s.i += 1
    def end(s): return s.i >= len(s.t)
    def frame(s, depth):
        if depth > C['nesting']: raise FrameError('nesting deeper than 6')
        e = name_end(s.t, s.i)
        if e == s.i or e >= len(s.t) or s.t[e] != '(': raise FrameError('expected a relation name')
        name = s.t[s.i:e]; s.i = e + 1; args = []; s.ws()
        if not s.end() and s.t[s.i] == ')': s.i += 1; return ('frame', name, args)
        while True:
            s.ws(); start = s.i; role = None
            e = name_end(s.t, s.i); k = e
            while k < len(s.t) and s.t[k] in BLANK: k += 1
            if e > s.i and k < len(s.t) and (s.t[k] == '=' or (s.t[k] == ':' and k + 1 < len(s.t) and s.t[k + 1] in BLANK)): role = s.t[s.i:e]; s.i = k + 1   # `role: value` too
            v = s.value(depth); args.append((role, v, (start, s.i))); s.ws()
            if s.end(): raise FrameError("missing ')'")
            if s.t[s.i] == ',':
                s.i += 1; s.ws()
                if not s.end() and s.t[s.i] == ')': s.i += 1; return ('frame', name, args)     # trailing comma tolerated
                continue
            if s.t[s.i] == ')': s.i += 1; return ('frame', name, args)
            raise FrameError('text after the frame')
    def value(s, depth):
        s.ws()
        if s.end(): raise FrameError("missing ')'")
        c = s.t[s.i]
        if c in '"\'':
            j = s.i + 1; out = []
            while True:
                if j >= len(s.t): raise FrameError('unclosed quotes')
                if s.t[j] == '\\' and j + 1 < len(s.t): out.append(s.t[j + 1]); j += 2; continue
                if s.t[j] == c: break
                out.append(s.t[j]); j += 1
            s.i = j + 1; return ('str', ' '.join(''.join(out).split()))
        if c == '[':
            if depth + 1 > C['nesting']: raise FrameError('nesting deeper than 6')
            s.i += 1; items = []; s.ws()
            if not s.end() and s.t[s.i] == ']': s.i += 1; return ('list', items)
            while True:
                items.append(s.value(depth + 1)); s.ws()
                if s.end(): raise FrameError("missing ')'")
                if s.t[s.i] == ',':
                    s.i += 1; s.ws()
                    if not s.end() and s.t[s.i] == ']': s.i += 1; return ('list', items)     # trailing comma tolerated
                    continue
                if s.t[s.i] == ']': s.i += 1; return ('list', items)
                raise FrameError('text after the frame')
        e = name_end(s.t, s.i)
        if e > s.i and e < len(s.t) and s.t[e] == '(': return s.frame(depth + 1)
        j = s.i
        while j < len(s.t) and s.t[j] not in ATOM_FORBIDDEN: j += 1
        a = ' '.join(s.t[s.i:j].split()); s.i = j
        if not a: raise FrameError('text after the frame')
        if j < len(s.t) and s.t[j] in '([="\'': raise FrameError('a value with ( [ = or quotes must be quoted')
        words = a.split(' ')
        if all(re.fullmatch(r'#[0-9]+', w) for w in words) and (len(words) > 1 or not REF.fullmatch(a)): raise FrameError('invalid reference')
        return ('atom', a)

MARKS = re.compile(r'\s+(?:×\d+|⚠|\[global\]|\[seen \d{4}-\d{2}\]|\[retired: [^\]]*\]|\[ok \d+ · fail \d+\]|\(\+\d+ below\)|\(retired\))$')
def clean_item(t):
    """benign cleanup: trims, code fences/backticks, curly quotes, trailing . ;, outer quotes, the marks a view line ends with (§3.1)."""
    t = t.strip()
    t = re.sub(r'^```(?:[a-zA-Z]*\s+)?|\s*```$', '', t).strip()           # a language tag only when something separates it from the frame
    while len(t) >= 2 and t[0] == '`' and t[-1] == '`': t = t[1:-1].strip()
    t = t.replace('“', '"').replace('”', '"').replace('‘', "'").replace('’', "'")
    t = t.rstrip(' .;').strip()
    if len(t) >= 2 and t[0] == t[-1] and t[0] in '"\'' and '(' in t: t = t[1:-1].strip()
    while MARKS.search(t): t = MARKS.sub('', t)                             # the harness's own marks are never part of a frame
    return t


def parse_item(text):
    """item of `frames` -> (edit target or 0, frame text, frame). Raises FrameError with the exact reason."""
    t = clean_item(text)
    if re.match(r'(?:↳\s*)?#[1-9][0-9]*\s+[^\s:]', t): raise FrameError('a view line: to edit #n write "#n: frame"; to save a new frame, leave the id out')
    m = re.match(r'#([1-9][0-9]*)\s*:\s*(.*)$', t, re.S)
    target, body = (int(m.group(1)), m.group(2).strip()) if m else (0, t)
    if len(body) > C['frameChars']: raise FrameError('frame over 500 characters (split it: the rest becomes branches with parent=#n)')
    p = _Parser(body); fr = p.frame(1); p.ws()
    if not p.end():                                                   # 1.01b: say what is after it, and where roles go
        rest = body[p.i:].strip()
        raise FrameError(f'text after the frame: {rest[:40]}' + (' (roles go inside the parentheses)' if '=' in rest else ''))
    seen = set()
    for role, _, _ in fr[2]:
        if role is None: continue
        if norm(role) in seen: raise FrameError('repeated role')
        seen.add(norm(role))
    return target, body, fr

def frame_of(text): return parse_item(text)[2]

def canon(v):
    """relation and roles without case or accents; values exact (NFC), STRING without quotes; named args in alphabetical order."""
    if v[0] == 'frame':
        pos = [canon(x) for r, x, _ in v[2] if r is None]
        nam = sorted((norm(r), canon(x)) for r, x, _ in v[2] if r is not None)
        return norm(v[1]) + '(' + ','.join(pos + [f'{r}={x}' for r, x in nam]) + ')'
    if v[0] == 'list': return '[' + ','.join(canon(x) for x in v[1]) + ']'
    return unicodedata.normalize('NFC', v[1])

def hash_of(scope, fr): return hashlib.sha256((scope + '\n' + canon(fr)).encode()).hexdigest()
def content_of(fr):
    """the canonical form without the top-level trigger: what the frame SAYS (the trigger says WHEN it comes back)."""
    return canon(('frame', fr[1], [a for a in fr[2] if a[0] is None or norm(a[0]) != 'trigger']))

def roles(fr):
    """top-level role -> value, in WRITTEN ORDER; positional args become '#1', '#2'..."""
    d = {}; k = 0
    for r, x, _ in fr[2]:
        if r is None: k += 1; d[f'#{k}'] = x
        else: d[norm(r)] = x
    return d

def vtext(v):
    if v[0] == 'frame': return ' '.join(vtext(x) for _, x, _ in v[2])
    if v[0] == 'list': return ' '.join(vtext(x) for x in v[1])
    return v[1]

def is_ref(v): return v[0] == 'atom' and REF.fullmatch(v[1]) is not None

def frame_words(v, names=True):
    """the tokens of a frame (or of a value) in written order, with repeats (§3.3; the index, §3.5): the names — relation and roles, at any level —
    only with names=True; an atom like any text, a string only its words of 3+ letters (2 letters only as a NAME); a reference #n is a pointer
    (cites, parent), not a word."""
    if v[0] == 'frame': return (words_of(v[1]) if names else []) + [t for r, x, _ in v[2] for t in (words_of(r) if names and r else []) + frame_words(x, names)]
    if v[0] == 'list': return [t for x in v[1] for t in frame_words(x, names)]
    return [] if is_ref(v) else words_of(v[1], short=v[0] == 'atom')
def frame_tokens(fr): return list(dict.fromkeys(frame_words(fr)))                    # without repeats
def value_tokens(fr): return list(dict.fromkeys(frame_words(fr, names=False)))       # the content, without the structure's names

def references(fr):
    """[(m, top-level role)] for every atom #m in the frame (also inside lists and nested frames)."""
    out = []
    def walk(v, role):
        if is_ref(v): out.append((int(v[1][1:]), role))
        elif v[0] == 'list':
            for x in v[1]: walk(x, role)
        elif v[0] == 'frame':
            for _, x, _ in v[2]: walk(x, role)
    for r, x, _ in fr[2]: walk(x, norm(r) if r else '')
    return out
def citations(fr): return sorted({m for m, role in references(fr) if role != 'parent'})

def leaves(fr, pre=''):
    out = {}
    for r, v in roles(fr).items():
        p = pre + r
        if v[0] == 'frame': out[p] = norm(v[1]); out.update(leaves(v, p + '.'))
        else: out[p] = norm(canon(v))
    return out
def diff(a, b):
    fa, fb = leaves(a), leaves(b)
    return sorted(p for p in set(fa) | set(fb) if fa.get(p) != fb.get(p))
def value_at(fr, p):
    v = fr
    for seg in p.split('.'):
        v = roles(v).get(seg) if v[0] == 'frame' else None
        if v is None: return None
    return v
def leaf_tokens(fr, p):
    """tokens of the leaf at path p under the rule of §3.3: a nested frame counts by its relation name; free text, only words of 3+ letters."""
    v = value_at(fr, p)
    return set() if v is None else set(tokens(norm(v[1]))) if v[0] == 'frame' else set(value_tokens(v))
def path_name(p): return '.'.join(x if not x.startswith('#') else f'value {x[1:]}' for x in p.split('.'))

def has_trigger(fr): return 'trigger' in roles(fr)
def trigger_conditions(fr):
    """the trigger as CONDITIONS (§5.2): each word of a top-level item is a condition of its own (as in 1.0); a list inside the trigger is ONE
    condition, met by any of its items (alternatives: a word or several, met when all its words are). -> [[(words of an alternative), ...], ...]"""
    g = roles(fr)['trigger']; items = g[1] if g[0] == 'list' else [g]
    words = lambda v: tuple(tokens(vtext(v), short=v[0] == 'atom', whole=True))
    def alts(v): return [a for x in v[1] for a in (alts(x) if x[0] == 'list' else [words(x)])]
    out = []
    for v in items:
        if v[0] == 'list':
            c = list(dict.fromkeys(a for a in alts(v) if a))
            if c and c not in out: out.append(c)
        else: out += [[(t,)] for t in words(v) if [(t,)] not in out]
    return out
def trigger_words(fr): return list(dict.fromkeys(w for c in trigger_conditions(fr) for a in c for w in a))
def encode_conditions(cs): return ' '.join('|'.join(','.join(a) for a in c) for c in cs)      # a flat trigger: its words, as in 1.0
def decode_conditions(t): return [[tuple(a.split(',')) for a in c.split('|')] for c in t.split()]
def condition_words(cs): return list(dict.fromkeys(w for c in cs for a in c for w in a))
def outcome_of(fr):
    """'ok' | 'fail' if the frame is an EXPERIENCE (no trigger; outcome=ok|fail, atom or string, any case); else ''."""
    p = roles(fr)
    if 'trigger' in p or 'outcome' not in p or p['outcome'][0] not in ('atom', 'str'): return ''
    d = norm(p['outcome'][1]).strip()
    return d if d in ('ok', 'fail') else ''
def kind_of(fr):
    """'rule' (comes back by trigger) | 'experience' (outcome=ok|fail) | 'fact' (the rest). Each frame competes only within its kind."""
    return 'rule' if has_trigger(fr) else ('experience' if outcome_of(fr) else 'fact')
def parent_of(fr):
    v = roles(fr).get('parent')
    return int(v[1][1:]) if v is not None and is_ref(v) else 0

def without_parent(text):
    """the written text without the top-level parent= argument (parser positions; the rest stays byte for byte)."""
    try: args = _Parser(text).frame(1)[2]
    except FrameError: return text
    for k, (r, _, (a0, a1)) in enumerate(args):
        if r is not None and norm(r) == 'parent':
            if len(args) == 1: a, b = a0, a1
            elif k < len(args) - 1: a, b = a0, args[k + 1][2][0]
            else: a, b = args[k - 1][2][1], a1
            return text[:a] + text[b:]
    return text

def with_parent(text, p):
    """the inverse of without_parent: `parent=#p` as the first argument (parser positions; the rest stays byte for byte)."""
    args = _Parser(text).frame(1)[2]
    if args: k = args[0][2][0]; return text[:k] + f'parent=#{p}, ' + text[k:]
    k = text.index('(') + 1; return text[:k] + f'parent=#{p}' + text[k:]

def parse_when(s):
    def one(d, last):
        m = re.fullmatch(r'([0-9]{4})(?:-([0-9]{2})(?:-([0-9]{2}))?)?', d)
        if not m: return None
        y, mo, dd = int(m.group(1)), m.group(2), m.group(3)
        if mo is None: return f'{y:04d}-12-31' if last else f'{y:04d}-01-01'
        mo = int(mo)
        if not 1 <= mo <= 12: return None
        ld = 29 if mo == 2 and y % 4 == 0 and (y % 100 or y % 400 == 0) else (31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)[mo - 1]   # any year 0000–9999
        if dd is None: return f'{y:04d}-{mo:02d}-{ld if last else 1:02d}'
        dd = int(dd)
        return f'{y:04d}-{mo:02d}-{dd:02d}' if 1 <= dd <= ld else None
    s = (s or '').strip()
    if '..' in s:
        a, b = (x.strip() for x in s.split('..', 1)); start = one(a, False); end = one(b, True) if b else '9999-12-31'
    else: start, end = one(s, False), one(s, True)
    return (start, end) if start and end and start <= end else None
def when_words(fr):
    """1.03: a when= that is not a date (kept as words)."""
    return 'when' in roles(fr) and not period_of(fr)
def sentence_like(fr):
    """1.02/1.03: a loose fact told as a sentence: at most two roles, one of them a string of more than sentenceWords words."""
    if has_trigger(fr) or parent_of(fr) or outcome_of(fr) or norm(fr[1]) in ('suppose', 'alias'): return False
    p = {r: v for r, v in roles(fr).items() if not r.startswith('#')}
    return len(p) <= 2 and any(v[0] == 'str' and len(v[1].split()) > C['sentenceWords'] for v in p.values())
def period_of(fr):
    q = roles(fr).get('when')
    return parse_when(q[1]) if q is not None and q[0] in ('atom', 'str') else None

EXAMPLE = re.compile(r'\s*([^\W\d]\w*|_)\s*\(([^()]*=[^()]*)\)\s*', re.S)        # 1.02: a frame with holes (at least one role=)
def example_roles(t):
    """'owner=Ana, due=..2026-12-11, status=?' -> [(role, value)], or None. Commas inside quotes or brackets do not split."""
    parts, cur, q, d = [], '', '', 0
    for ch in t:
        if q: cur += ch; q = '' if ch == q else q; continue
        if ch in '"\'': q = ch; cur += ch; continue
        if ch in '[(': d += 1
        if ch in '])': d -= 1
        if ch == ',' and d == 0: parts.append(cur); cur = ''; continue
        cur += ch
    parts.append(cur); out = []
    for x in parts:
        if not x.strip(): continue
        if '=' not in x: return None
        r, v = x.split('=', 1); r = norm(r.strip()); v = v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in '"\'': v = v[1:-1]
        if not r: return None
        out.append((r, v))
    return out
def value_fits(have, want):
    """1.02: does a frame's value meet the hole? ? = any; A..B = a date (YYYY[-MM[-DD]]) or a number in the range; else the same value (norm)."""
    if want in ('?', '_'): return True
    if '..' in want:
        a, b = (x.strip() for x in want.split('..', 1))
        pw, ph = parse_when(want if a else '0000..' + b), parse_when(have)
        if pw and ph: return ph[0] <= pw[1] and ph[1] >= pw[0]
        try:
            x = float(have)
            return (not a or x >= float(a)) and (not b or x <= float(b))
        except ValueError: return False
    return norm(have) == norm(want)

CHECK = dict(                                                       # 1.02: the learning checks (§7.6), each asked once per run
    use=lambda ids: 'check: ' + ', '.join(f'#{i}' for i in ids) + ' came up in this work. Followed it? record result(parent=#ID of the branch followed, '
                    'outcome=ok|fail, signal="..."); a new case? branch(parent=#ID, trigger=[...], then="..."), trigger = words of the case.',
    missed=lambda x: f'check: #{x} matches what was done here but did not come back for the request: if the request was its case, edit its trigger '
                     'with the words the request used for the action or the case.',
    lesson=lambda: 'check: this work failed before it worked. A lesson for next time? rule(trigger=[...], steps="...") — or, if a rule guided you, a branch of it.',
    long=lambda: 'check: long work and nothing saved: any decision, preference or state worth keeping?',
    full=lambda: 'check: the context is nearly full: save now what must outlast it.')

def HEAL(n):
    return (f'hint: #{n} has a trigger and did not come back on its own here. If the current situation is its case, edit it, putting into the trigger the words '
            'the situation used for the action or the case (not the object or the environment); changing only the trigger keeps ×N and the score.')
def learning_lines(out):
    """the lines of a reply where framepi asks the AI to learn or decide (§6.5)."""
    return '\n'.join(l for l in out if re.match(r'(?:hint|pattern|review|check): ', l))

def is_doubling(n, base=3):
    """n ∈ {base, 2·base, 4·base, 8·base, ...}"""
    return n >= base and n % base == 0 and ((n // base) & (n // base - 1)) == 0

# ═════════════════════════════════════════════════════════════════════ LEDGER (+ schema of every table): what holds, what it is, since when, where it hangs
LOG_SCHEMA = """
CREATE TABLE IF NOT EXISTS log(pos INTEGER PRIMARY KEY, ms INTEGER NOT NULL, op INTEGER NOT NULL CHECK (op IN (0,1,2)), id INTEGER NOT NULL CHECK (id > 0),
  hash TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '', external INTEGER NOT NULL DEFAULT 0, session TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS log_id ON log(id, pos);
CREATE INDEX IF NOT EXISTS log_hash ON log(hash, pos);
CREATE TRIGGER IF NOT EXISTS log_no_update BEFORE UPDATE ON log BEGIN SELECT RAISE(ABORT,'log is immutable'); END;
CREATE TRIGGER IF NOT EXISTS log_no_delete BEFORE DELETE ON log BEGIN SELECT RAISE(ABORT,'log is immutable'); END;
"""
# 1.01b: contexts, as Cyc's microtheories. A context sees itself and what it inherits (sees, transitive); 'g' (global) is one context like any other.
# Policy, not memory: the harness and the user set it (set_context); no tool of the AI writes it. A context without a row = 1.01a: sees and writes 'g'.
# reads = contexts it may SEARCH (recall, by id) but that never come back by themselves (evoke): the DM reads a character's mind only when it asks.
CONTEXT_SCHEMA = """
CREATE TABLE IF NOT EXISTS contexts(name TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', sees TEXT NOT NULL DEFAULT 'g', writes TEXT NOT NULL DEFAULT 'g', reads TEXT NOT NULL DEFAULT '');
"""
DERIVED_SCHEMA = """
CREATE TABLE current(id INTEGER PRIMARY KEY, since INTEGER NOT NULL, hash TEXT NOT NULL, rel TEXT NOT NULL, scope TEXT NOT NULL,
  parent INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, outcome TEXT NOT NULL DEFAULT '', starts TEXT, ends TEXT, trigger TEXT NOT NULL DEFAULT '');
CREATE UNIQUE INDEX current_hash ON current(hash);
CREATE INDEX current_rel ON current(rel, scope);
CREATE INDEX current_parent ON current(parent);
CREATE INDEX current_starts ON current(starts);
CREATE TABLE cites(src INTEGER NOT NULL, dst INTEGER NOT NULL, PRIMARY KEY(src, dst));
CREATE INDEX cites_dst ON cites(dst);
-- fts holds framepi's own tokens separated by spaces (§3.3); the text itself is in the log
CREATE VIRTUAL TABLE fts USING fts5(text, tokenize='ascii');
CREATE VIRTUAL TABLE fts_vocab USING fts5vocab(fts, 'row');
"""
NOTHING_AGAIN = 'nothing (same search as before).'   # 1.1.1 (A9)
class Unavailable(Exception): pass

class Run:
    """what the Pi layer tells the core about the current run."""
    def __init__(s, project='p:aaaa', session='S1', now=100 * DAY, direct=True, tainted=False, user='', shown=(), today='', commands=()):
        s.project, s.session, s.now, s.direct, s.tainted, s.user = project, session, now, direct, tainted, user
        s.shown = set(shown); s.saved = 0
        s.today = today                  # 1.01b: the date of "now" in this context, shown in the block (a story's calendar); '' = not shown
        s.commands = list(commands)      # 1.01b: commands that ran and succeeded in this run (the harness knows them)
        s.healed = set()                 # 1.01b: rules this run already asked to heal
        s.empty = set()                  # 1.1.1 (A9): searches that found nothing this run
        s.learned = False                # 1.02: the run saved a lesson (a frame with a trigger, a parent or an outcome)

class Memory:
    def __init__(s, path=':memory:'):
        s.c = sqlite3.connect(path, isolation_level=None)
        v = s.q1("PRAGMA user_version")
        if v not in (0, 1, VERSION): s.c.close(); raise Unavailable(f'user_version {v}')
        if v != VERSION:                      # new file: the schema; a 1.01a file (1): only the contexts table. In one transaction
            s.c.execute("BEGIN IMMEDIATE")
            try:
                for st in re.split(r';\n', (LOG_SCHEMA + DERIVED_SCHEMA if v == 0 else '') + CONTEXT_SCHEMA):
                    if st.strip(): s.c.execute(st)
                s.c.execute(f"PRAGMA user_version={VERSION}"); s.c.execute("COMMIT")
            except Exception: s.c.execute("ROLLBACK"); raise
        s.c.execute("PRAGMA journal_mode=WAL"); s.c.execute("PRAGMA busy_timeout=3000")   # only then (§3.7): readers never block a writer; another session's write waits
        s.run = Run(); s.last_error = None; s.printed = []; s.came = []; s._known = (None, COLD); s._scopes = (None, ()); s._auto = False; s.viewer = None; s.wrote = []; s._P0 = 0
    # ---------------- SQL helpers
    def q1(s, sql, *a):
        r = s.c.execute(sql, a).fetchone(); return r[0] if r else None
    def col(s, sql, *a): return [r[0] for r in s.c.execute(sql, a)]
    def scopes(s):
        """1.01b: the scopes the run sees — its context and, transitively, what each one sees (Cyc's genlMt). No row for a context = 1.01a: it sees 'g'.
        Outside evoke, also what its row reads (searched on request, never brought unasked)."""
        key = (s.run.project, s._auto)
        if s._scopes[0] != key:
            out, todo = [], [s.run.project]
            while todo:
                x = todo.pop(0)
                if x in out: continue
                out.append(x); r = s.c.execute("SELECT sees FROM contexts WHERE name=?", (x,)).fetchone()
                todo += (r[0].split() if r else (['g'] if x != 'g' else []))
            if not s._auto:
                r = s.c.execute("SELECT reads FROM contexts WHERE name=?", (s.run.project,)).fetchone()
                out += [x for x in (r[0].split() if r else []) if x not in out]
            s._scopes = (key, tuple(out))
        return s._scopes[1]
    @property
    def IN(s): return '(' + ','.join('?' * len(s.scopes())) + ')'
    def writable(s):
        """1.01b: the scopes the run may write: its own context and those its row names (no row: 'g', as in 1.01a)."""
        r = s.c.execute("SELECT writes FROM contexts WHERE name=?", (s.run.project,)).fetchone()
        return {s.run.project, *(r[0].split() if r else ['g'])}
    def set_context(s, name, label='', sees=('g',), writes=('g',), reads=()):
        """1.01b, harness/user only (no tool of the AI): name a context and what it sees, writes and reads. sees=() seals it (not even 'g')."""
        s.c.execute("INSERT OR REPLACE INTO contexts(name, label, sees, writes, reads) VALUES (?,?,?,?,?)", (name, label, ' '.join(sees), ' '.join(writes), ' '.join(reads)))
        s._scopes = (None, ())
    def view(s, name):
        """1.03: what context name sees unasked — itself and, transitively, what it sees (not what it reads)."""
        out, todo = [], [name]
        while todo:
            x = todo.pop(0)
            if x in out: continue
            out.append(x); r = s.c.execute("SELECT sees FROM contexts WHERE name=?", (x,)).fetchone()
            todo += (r[0].split() if r else (['g'] if x != 'g' else []))
        return out
    def known_to(s, scopes):
        """1.03: who now knows what was written in the scopes: the contexts, other than this one, whose view holds one of them — minds, not the
        shared contexts others see (a town's public memory is not someone who knows)."""
        names = [n for n, in s.c.execute("SELECT name FROM contexts ORDER BY rowid") if n != s.run.project]
        views = {n: set(s.view(n)) for n in names}
        shared = {n for n in names if any(n in views[o] for o in names if o != n)}
        return [s.label(n) for n in names if n not in shared and set(scopes) & views[n]]
    def said_before(s, test, pos):
        """1.03: a note or hint is said once per session — True when a frame this session wrote before pos already drew it (from the log)."""
        for t, in s.c.execute("SELECT text FROM log WHERE session=? AND op=0 AND pos<? ORDER BY pos DESC LIMIT 200", (s.run.session, pos)):
            try:
                if test(frame_of(t)): return True
            except FrameError: pass
        return False
    def label(s, sc):
        r = s.c.execute("SELECT label FROM contexts WHERE name=?", (sc,)).fetchone()
        return 'global' if sc == 'g' else ((r[0] if r and r[0] else sc))
    # ---------------- fixed id and current version
    def exists(s, i): return s.scope_of(i) in s.scopes()          # where a frame lives is the latest version's scope, not its birth (§3.6)
    def active(s, i): return s.q1(f"SELECT 1 FROM current WHERE id=? AND scope IN {s.IN}", i, *s.scopes()) is not None
    def text(s, i): return s.q1("SELECT text FROM log WHERE id=? AND op=0 ORDER BY pos DESC LIMIT 1", i)   # current (or last) version
    def current_hash(s, i): return s.q1("SELECT hash FROM current WHERE id=?", i)
    def scope_of(s, i): return s.q1("SELECT scope FROM log WHERE id=? AND op=0 ORDER BY pos DESC LIMIT 1", i)   # the last version, not the row that created it
    def _append(s, op, i, h, text, scope, external):
        pos = (s.q1("SELECT coalesce(max(pos),0) FROM log") or 0) + 1
        s.c.execute("INSERT INTO log(pos,ms,op,id,hash,text,scope,external,session) VALUES(?,?,?,?,?,?,?,?,?)",
                    (pos, s.run.now, op, i or pos, h, text, scope, external, s.run.session))
        return pos, i or pos
    def _index(s, i, since, h, fr, text, scope):
        s._unindex(i); per = period_of(fr)
        s.c.execute("INSERT INTO current VALUES(?,?,?,?,?,?,?,?,?,?,?)", (i, since, h, norm(fr[1]), scope, parent_of(fr), kind_of(fr), outcome_of(fr),
                                                                         per[0] if per else None, per[1] if per else None, encode_conditions(trigger_conditions(fr)) if has_trigger(fr) else ''))
        s.c.execute("INSERT INTO fts(rowid, text) VALUES(?,?)", (i, ' '.join(frame_words(fr))))
        for dst in citations(fr): s.c.execute("INSERT OR IGNORE INTO cites VALUES(?,?)", (i, dst))
    def _unindex(s, i):
        for sql in ("DELETE FROM current WHERE id=?", "DELETE FROM fts WHERE rowid=?", "DELETE FROM cites WHERE src=?"): s.c.execute(sql, (i,))
    def loose(s, kind, rel):
        return s.col(f"SELECT id FROM current WHERE scope IN {s.IN} AND parent=0 AND kind=? AND rel=? ORDER BY id DESC LIMIT ?", *s.scopes(), kind, rel, C['candidates'])
    def edited_paths(s, rel):
        """paths where the AI already edited frames of the relation (their last two versions differ only there)."""
        out = set()
        for i in s.col(f"SELECT a.id FROM current a WHERE a.rel=? AND a.scope IN {s.IN} AND (SELECT count(*) FROM log l WHERE l.id=a.id AND l.op=0) > 1 "
                       "ORDER BY a.id DESC LIMIT ?", rel, *s.scopes(), C['editedMax']):
            t = s.col("SELECT text FROM log WHERE id=? AND op=0 ORDER BY pos DESC LIMIT 2", i)
            d = diff(frame_of(t[0]), frame_of(t[1]))
            if len(d) == 1: out.add(d[0])
        return out
    def state_at(s, P):
        at = {}
        for op, i, txt in s.c.execute(f"SELECT op, id, text FROM log WHERE pos<=? AND scope IN {s.IN} ORDER BY pos", (P, *s.scopes())):
            if op == 0: at[i] = txt
            elif op == 1: at.pop(i, None)
        return at
    # ═════════════════════════════════════════════════════════════════ LEDGER: tree (current.parent) and citations (cites)
    def parent(s, i): return s.q1("SELECT parent FROM current WHERE id=?", i) or 0
    def path(s, i):
        out = []
        while i: out.append(i); i = s.parent(i)
        return out                                                    # [i, parent, ..., root]
    def children(s, i): return s.col("SELECT id FROM current WHERE parent=? ORDER BY id", i)
    def subtree(s, i): return s.col("WITH RECURSIVE t(n) AS (SELECT ? UNION SELECT a.id FROM current a JOIN t ON a.parent=t.n) SELECT n FROM t ORDER BY n", i)
    def height(s, i): return 1 + max([s.height(c) for c in s.children(i)], default=0)
    def citers(s, ids):
        q = ','.join('?' * len(ids))
        return [d for d in s.col(f"SELECT DISTINCT e.src FROM cites e JOIN current a ON a.id=e.src WHERE e.dst IN ({q}) AND a.scope IN {s.IN} ORDER BY e.src", *ids, *s.scopes()) if d not in ids]
    def root_kind(s, i): return s.q1("SELECT kind FROM current WHERE id=?", s.path(i)[-1])     # 1.01b
    def literal(s, body):
        """1.01b: a command of this run that the frame says in words but not literally (outside backticks) -> that command, else ''."""
        prose = re.sub(r'`[^`]*`', ' ', body).lower(); quoted = ' '.join(re.findall(r'`([^`]*)`', body)).lower()
        for c in s.run.commands:
            w = [x for x in re.findall(r'[a-z][a-z0-9_-]*', c.lower())][1:]          # its words after the program
            for k in range(len(w) - 1, 0, -1):                                       # the longest run of 2+ of them, in order
                for a in range(len(w) - k):
                    seq = ' '.join(w[a:a + k + 1])
                    if re.search(r'(?<![\w-])' + re.escape(seq) + r'(?![\w-])', prose) and seq not in quoted: return c
        return ''
    def is_result(s, i): return s.q1("SELECT 1 FROM current WHERE id=? AND parent<>0 AND kind='experience'", i) is not None
    # ═════════════════════════════════════════════════════════════════ INDEX
    def df(s, t): return s.q1("SELECT doc FROM fts_vocab WHERE term=?", t) or 0
    @staticmethod
    def _match(terms, op='OR'): return '(' + f' {op} '.join(f'"{t}"' for t in terms) + ')'
    def by_kind(s, terms, kind, limit):
        """[(id, hash, indexed words)] of the visible frames of a kind with some of the terms, best first (bm25; global after project; newest)."""
        return s.c.execute(f"SELECT b.rowid, a.hash, b.text FROM fts b JOIN current a ON a.id=b.rowid WHERE fts MATCH ? AND a.scope IN {s.IN} AND a.kind=? "
                           "ORDER BY bm25(fts) ASC, (a.scope<>?) ASC, b.rowid DESC LIMIT ?", (s._match(terms), *s.scopes(), kind, s.run.project, limit)).fetchall()
    def count_set(s, terms, kind):
        return s.q1(f"SELECT count(*) FROM fts b JOIN current a ON a.id=b.rowid WHERE fts MATCH ? AND a.scope IN {s.IN} AND a.kind=?",
                    s._match(terms, 'AND'), *s.scopes(), kind)
    def relatives(s, fr, same_rel=True):
        """possible relatives of a FACT or EXPERIENCE: visible loose frames of the same kind that share some value and the relation (no value: the
        newest of the relation). Rules have their own: similar compares their triggers directly (§6.2)."""
        kind, rel, terms = kind_of(fr), norm(fr[1]), value_tokens(fr)[:12]
        if not terms: return s.loose(kind, rel)
        return s.col(f"SELECT b.rowid FROM fts b JOIN current a ON a.id=b.rowid WHERE fts MATCH ? AND a.scope IN {s.IN} AND a.parent=0 AND a.kind=?" +
                     (" AND a.rel=?" if same_rel else "") + " ORDER BY bm25(fts) ASC, b.rowid DESC LIMIT ?", s._match(terms), *s.scopes(), kind, *([rel] if same_rel else []), C['candidates'])
    # ═════════════════════════════════════════════════════════════════ GATE
    def said_by_user(s, fr):
        ut = set()
        for sentence in re.split(r'(?<=[.!?。！？؟।\n])', ends_of(s.run.user)):
            if not set('?？؟') & set(sentence): ut |= set(tokens(sentence))
        vt = value_tokens(fr)
        return s.run.direct and bool(vt) and all(t in ut for t in vt)
    def risk(s, fr, text): return risk_of(text) if (has_trigger(fr) or parent_of(fr)) else ''
    def external_of(s, fr, text):
        d = s.said_by_user(fr)
        return 1 if (not s.run.direct) or (s.run.tainted and not d) or (s.risk(fr, text) and not d) else 0
    def external_run(s): return (not s.run.direct) or s.run.tainted
    def refused(s, ids, fr=None):
        """§4.3: in a run with external content, changing trusted memory — editing a trusted frame, retiring a subtree that has one — needs the
        user's word on the frame (said). The same test decides whether a hint may suggest the change (§6.1, §6.4)."""
        return s.external_run() and not (fr is not None and s.said_by_user(fr)) and any(s.trusted(x) for x in ids)
    def since(s, i): return s.q1("SELECT since FROM current WHERE id=?", i) or 0
    def _content_rows(s, i, fields):
        """rows that count as evidence for what the frame SAYS: not external, since the content version (current.since)."""
        return s.c.execute(f"SELECT {fields} FROM log l JOIN current a ON a.id=l.id WHERE l.id=? AND l.op IN (0,2) AND l.external=0 AND l.pos>=a.since", (i,)).fetchall()
    def occasions(s, i): return {(se, m // DAY) for se, m in s._content_rows(i, 'session, ms')}
    def N(s, i): return len(s.occasions(i))
    def trusted(s, i): return s.active(i) and s.N(i) >= 1
    def trusted_path(s, i): return all(s.trusted(x) for x in s.path(i))
    def last_seen(s, i): return max((m for m, in s._content_rows(i, 'ms')), default=None)
    # ═════════════════════════════════════════════════════════════════ LEARNING
    def known(s):
        """learn_affixes of the memory's words (the text column); relearned when the log has grown 10% since (morphology changes slowly,
        and a vocabulary of 100 000 words costs ~1 s in this reference)."""
        at = s.q1("SELECT max(pos) FROM log") or 0
        if s._known[0] is None or at > s._known[0] * C['relearn']: s._known = (at, learn_affixes(s.col("SELECT term FROM fts_vocab")))
        return s._known[1]
    def rules(s):
        """every frame with a trigger in the file: [(id, conditions, scope, parent)]. Rules are few (hundreds), so they are matched in memory."""
        return [(i, decode_conditions(g), sc, p) for i, g, sc, p in s.c.execute("SELECT id, trigger, scope, parent FROM current WHERE kind='rule' ORDER BY id")]
    def match_triggers(s, focus_tokens, request='', strength=False):
        """rules that match a situation, best first. With a request — any request, even "ok" or "!!!" — a rule comes back only if some of its
        hits are words of the request: the history (earlier messages, tool output) completes its hits, never starts them. Only with NO request
        (error memory: the error is the situation) does the focus alone decide."""
        rules = s.rules(); doc = {}
        for _, Cs, _, _ in rules:
            for g in condition_words(Cs): doc[g] = doc.get(g, 0) + 1        # in how many rules of the file each trigger word is
        I = lambda g: math.log(1 + len(rules) / (doc[g] + 0.5))
        kn = s.known(); hit = word_hits(doc, focus_tokens, kn); RQ = tokens(ends_of(request))    # trigger words that are the same word as one of the situation
        cands = []
        for i, Cs, sc, _ in rules:
            met = [w for w in ([a for a in c if all(x in hit for x in a)] for c in Cs) if w]     # per condition met: its alternatives met
            if not met or sc not in s.scopes() or len(met) < min(C['triggerHits'], len(Cs)) or not s.trusted_path(i): continue
            hits = {x for m in met for a in m for x in a}
            if request and not word_hits(hits, RQ, kn): continue          # a request without tokens touches nothing: it starts no rule
            pts = sorted((min(x for a in m for x in a), max(I(x) for a in m for x in a)) for m in met)   # a condition weighs its rarest word met
            cands.append((-sum(v for _, v in pts), sc != s.run.project, -i, len(met) >= 2))   # summed in one order: the same points in every run
        return [(-x[2], x[3]) for x in sorted(cands)] if strength else [-x[2] for x in sorted(cands)]   # 1.01b: strong = 2+ conditions met
    def near_triggers(s, request, skip_roots=()):
        """1.01b: rules the request ALMOST matches, to name in the block's footer (ids only): a trigger of 2+ conditions with one condition met
        by the request and another half met — a phrase of it with some of its words in the request ("bring back" / "roll back")."""
        RQ = tokens(ends_of(request)); kn = s.known(); out = []
        if not RQ: return out
        for i, Cs, sc, _ in s.rules():
            if len(Cs) < 2 or sc not in s.scopes() or s.path(i)[-1] in skip_roots: continue
            hit = word_hits(condition_words(Cs), RQ, kn)
            full = [c for c in Cs if any(all(x in hit for x in a) for a in c)]
            half = [c for c in Cs if c not in full and any(len(a) > 1 and any(x in hit for x in a) for a in c)]
            if full and half and len(full) + len(half) >= C['triggerHits'] and s.trusted_path(i): out.append(i)
        return out
    def trigger_of(s, i): return condition_words(decode_conditions(s.q1("SELECT trigger FROM current WHERE id=?", i) or ''))
    def results_since_version(s, i):
        """result children of i created after the content version of i: [(id, outcome)] by ascending id (id = pos of the 1st version)."""
        return s.c.execute("SELECT id, outcome FROM current WHERE parent=? AND kind='experience' AND id>? ORDER BY id", (i, s.since(i))).fetchall()
    def score(s, i):
        ok, fail = set(), set()
        for r, d in s.results_since_version(i): (ok if d == 'ok' else fail).update(s.occasions(r))
        return len(ok), len(fail)
    def pattern(s, fr):
        """-> None | (ids of the family to show, rule that covers or 0). Only for a new LOOSE EXPERIENCE, before inserting."""
        T = value_tokens(fr)
        if not T: return None
        kin = [i for i in s.relatives(fr) if overlap(T, value_tokens(frame_of(s.text(i)))) >= C['similar']]
        who, learned = {}, set()
        for i in kin:
            for g in s.col(f"SELECT e.src FROM cites e JOIN current a ON a.id=e.src WHERE e.dst=? AND a.kind='rule' AND a.scope IN {s.IN}", i, *s.scopes()):
                who[g] = who.get(g, 0) + 1; learned.add(i)
        family = sorted(i for i in kin if i not in learned)
        if not is_doubling(len(family) + 1): return None
        covers = max(who, key=lambda g: (who[g], g)) if who else (s.match_triggers(frame_tokens(fr)) or [0])[0]   # who learned from them, else who would come back here
        return family[-C['evidence']:], covers
    def review(s, parent, before):
        """-> None | (a, b, failures to show). After saving a result outcome=fail under `parent`; `before` = score(parent) before saving."""
        a, b = s.score(parent)
        if b <= before[1] or b <= a or not is_doubling(b, 2): return None
        return a, b, [r for r, d in s.results_since_version(parent) if d == 'fail'][-3:]
    # ═════════════════════════════════════════════════════════════════ VIEW
    def marks(s, i):
        m = ''
        sc = s.q1("SELECT scope FROM current WHERE id=?", i)
        if sc == 'g': m += ' [global]'
        elif sc and sc != (s.viewer or s.run.project): m += f' [{s.label(sc)}]'
        n = s.N(i)
        if n >= 2: m += f' ×{n}'
        if n == 0: m += ' ⚠'
        if n >= 1:
            u = s.last_seen(i)
            if u is not None and (s.run.now - u) // DAY >= C['staleDays']:
                m += ' [seen ' + datetime.datetime.fromtimestamp(u / 1000, datetime.timezone.utc).strftime('%Y-%m') + ']'
        dead = [x for x in s.col("SELECT dst FROM cites WHERE src=? ORDER BY dst", i) if s.exists(x) and not s.active(x)]   # of the visible scopes only
        if dead: m += ' [retired: ' + ', '.join(f'#{x}' for x in dead[:3]) + ('…' if len(dead) > 3 else '') + ']'
        a, b = s.score(i)
        if a + b: m += f' [ok {a} · fail {b}]'
        return m
    @staticmethod
    def sanitize(t):
        t = ''.join(c for c in t if unicodedata.category(c) not in ('Cc', 'Cf') or c == '\n')
        return t.replace('\n', ' ').replace('<', '‹').replace('>', '›')
    def base_line(s, i, level): return '  ' * level + f'#{i} ' + s.sanitize(without_parent(s.text(i)) if level else s.text(i))
    def below(s, i, chars, levels, auto=False):
        """descendants of i in pre-order, without results, up to `levels` below and `chars` (counting i's own line).
        auto = the view that comes back unasked: only trusted frames, and it stops at every frame with a trigger (that one comes back by itself)."""
        level0 = len(s.path(i)) - 1; out = []; used = [len(s.base_line(i, level0)) + 1]; full = [False]
        def walk(x, d):
            for c in s.children(x):
                if full[0]: return
                if s.is_result(c) or d > levels: continue
                if auto and (s.q1("SELECT kind FROM current WHERE id=?", c) == 'rule' or not s.trusted(c)): continue
                size = len(s.base_line(c, level0 + d)) + 1
                if used[0] + size > chars: full[0] = True; return
                out.append(c); used[0] += size; walk(c, d + 1)
        walk(i, 1); return out
    def render(s, sel, res=(), order=()):
        """the single renderer: each frame inside its tree; results as ↳ under the frame they tried. s.printed = ids printed."""
        sel = set(sel); res = set(res)
        for r in res: sel.add(s.parent(r))
        for x in list(sel): sel |= set(s.path(x))
        roots = []
        for x in list(order) + sorted(sel):
            r = s.path(x)[-1]
            if r not in roots: roots.append(r)
        lines, ids = [], []
        def walk(x, d):
            k = len([y for y in s.subtree(x) if y != x and y not in sel and not s.is_result(y)])
            lines.append(s.base_line(x, d) + s.marks(x) + (f' (+{k} below)' if k else '')); ids.append(x)
            for r in [c for c in s.children(x) if c in res]:
                lines.append('  ' * (d + 1) + f'↳ #{r} ' + s.sanitize(without_parent(s.text(r))) + s.marks(r)); ids.append(r)
            for c in s.children(x):
                if c in sel and not s.is_result(c): walk(c, d + 1)
        for r in roots: walk(r, 0)
        s.printed = ids
        return lines
    # ═════════════════════════════════════════════════════════════════ MEMORY: similar
    def similar(s, fr):
        """-> None | (m, what differs | None for a trigger, [duplicates]). Only for a NEW loose frame that is not an experience; before inserting."""
        if parent_of(fr) or outcome_of(fr): return None
        if has_trigger(fr):
            G = set(trigger_words(fr)); kn = s.known(); best = None
            loose = [(i, set(condition_words(Ci))) for i, Ci, sc, par in s.rules() if sc in s.scopes() and not par]       # the visible loose rules
            near = word_hits({g for _, Gi in loose for g in Gi}, G, kn)     # their trigger words that are the same word as one of this one
            for i, Gi in loose:
                if not (Gi & near) and not any(unspaced(g[0]) for g in Gi): continue
                x = len(word_hits(G, Gi, kn)) / max(len(G), len(Gi), 1)
                if x >= C['similar'] and (best is None or (x, i) > best): best = (x, i)
            return (best[1], None, []) if best else None
        strong, groups = [], {}
        for i in [x for x in s.relatives(fr) if (s.q1("SELECT min(pos) FROM log WHERE id=?", x) or 0) <= s._P0]:   # 1.03: not what this call wrote
            other = frame_of(s.text(i)); d = diff(fr, other)
            if len(d) > 1: continue
            if d and (d[0] not in leaves(fr) or d[0] not in leaves(other)): strong.append((i, path_name(d[0])))
            elif not d: strong.append((i, 'the scope' if canon(fr) == canon(other) else 'the spelling'))
            else: groups.setdefault(d[0], []).append(i)
        if strong:
            return (*max(strong), [])
        if groups:
            order = list(roles(fr))
            ed = s.edited_paths(norm(fr[1])) if len(groups) > 1 or any(len(v) > 1 for v in groups.values()) else set()
            p = max(groups, key=lambda p: (p in ed, order.index(p.split('.')[0])))
            ids = sorted(groups[p])
            if len(ids) == 1: return (ids[0], path_name(p), [])
            if p in ed: return (ids[-1], path_name(p), ids[:-1][-C['duplicatesMax']:])
            vp = leaf_tokens(fr, p)                     # 1.03: two or more already hold other values there (saw, said, depends_on): flag only a value
            cm = [(len(vp & leaf_tokens(frame_of(s.text(i)), p)), i) for i in ids]          # that mostly repeats one of them, not one sharing a word
            mx = max(c for c, _ in cm); top = [i for c, i in cm if c == mx]
            return (top[0], path_name(p), []) if mx > 0 and 2 * mx >= len(vp) and len(top) == 1 else None
        if s.q1(f"SELECT 1 FROM current WHERE rel=? AND scope IN {s.IN} LIMIT 1", norm(fr[1]), *s.scopes()) is None:      # relation drift
            T = value_tokens(fr)
            if T:
                for i in s.relatives(fr, same_rel=False):
                    other = frame_of(s.text(i))
                    if canon(fr) in canon(other) or canon(other) in canon(fr): continue
                    if set(value_tokens(other)) == set(T): return (i, 'the relation', [])
        return None
    # ═════════════════════════════════════════════════════════════════ MEMORY: remember
    def remember(s, frames=(), retire=(), scope='project'):
        """-> text; s.printed = ids of the active frames whose text the reply shows (the similar one, the evidence of pattern and review): what a
        reply shows was read, like a search's (details.hashes, §7.4).
        1.03: scope may be a list of contexts (in=[maren, tavo]: a scene goes to those who were there); a save into another context ends with who
        now knows it (the contexts whose view holds it) — the consequence of in= said at the moment it is chosen."""
        frames, retire = [x for x in (frames or []) if str(x).strip()], list(retire or [])
        s.printed = []; s.came = []; s.wrote = []
        if not frames and not retire: return 'give frames or retire'
        scs = list(dict.fromkeys(scope)) if isinstance(scope, (list, tuple)) else [scope]
        out = []; P0 = None; into = set()
        try:                                  # BEGIN inside: a write held by another session past busy_timeout is a reply too
            s.c.execute("BEGIN IMMEDIATE"); P0 = s._P0 = s.q1("SELECT coalesce(max(pos),0) FROM log"); cascade = hint = None
            for k, item in enumerate(retire):
                if k >= C['perCall']: out.append('ignored (at most 8 per call): retire ' + ', '.join(str(x) for x in retire[k:])); break
                r, c = s._retire(str(item)); out += r
                if c and cascade is None: cascade = c
            for sc in scs:
                if len(scs) > 1: out.append(f'in {s.label(sc)}:')
                for k, item in enumerate(frames):
                    if k >= C['perCall']:
                        out.append('ignored (at most 8 per call), send again: ' + ' · '.join(s.sanitize(str(x))[:60] for x in frames[k:])); break
                    if s.run.saved >= C['perRun']: out.append('limit per run (24)'); break
                    n0 = len(s.wrote); r, d = s._remember_one(k + 1, str(item), sc); out += r
                    if len(s.wrote) > n0 and sc not in ('project', 'global'): into.add(sc)
                    if d and hint is None: hint = d
            into.discard(s.run.project)
            k = s.known_to(into) if into else []
            if into and k and sorted(k) != sorted(s.label(x) for x in into):   # 1.03: said when it is news — a shared context reaches more minds than named; nobody else knowing is not news
                out.append('now known to: ' + ', '.join(k))
            if hint:
                new, m, dup = hint
                out.append(f'hint: similar — are #{m} and #{new} both true? If so, leave them. If not, in one call: retire=[' + ', '.join(f'#{x}' for x in [new] + dup) +
                           f'] and, if the new value is the right one, frames=["#{m}: new frame"].')
            if cascade:
                out.append(f'hint: the branch of #{cascade[0]} went with it (+{cascade[1]}). To undo, bring them back one by one with "#ID: frame"; '
                           f'to see what left: framepi_recall("#{cascade[0]}", as_of="#{P0}")')
            block = s.moment(learning_lines(out), s.col("SELECT hash FROM log WHERE pos>?", P0))
            if block: out.append(block)
            s.c.execute("COMMIT")
        except Exception as e:
            if s.c.in_transaction: s.c.execute("ROLLBACK")
            s.last_error = e
            if P0 is None or (s._known[0] or 0) > P0: s._known = (None, COLD)               # learned from rows that no longer exist
            s.printed = []; s.came = []
            return f'save failed: nothing was saved ({type(e).__name__})'
        return '\n'.join(out)
    def _retire(s, item):
        m = re.fullmatch(r'\s*#?([1-9][0-9]*)\s*', item)
        if not m: return [f'retire accepts only #n: {item}'], None
        a = int(m.group(1))
        if not s.exists(a): return [f'#{a} does not exist'], None
        if not s.active(a): return [f'#{a} was already retired'], None
        R = s.subtree(a); t = s.text(a)
        ro = next((x for x in R if s.q1("SELECT scope FROM current WHERE id=?", x) not in s.writable()), 0)
        if ro: return [f'retire refused: #{ro} is in {s.label(s.q1("SELECT scope FROM current WHERE id=?", ro))}, a context this one does not write'], None
        if s.refused(R, frame_of(t)):
            return [f'retire refused: run with external content; only the user can ask for this (#{a})'], None
        outside = s.citers(R)
        for x in R:
            h, sc = s.c.execute("SELECT hash, scope FROM current WHERE id=?", (x,)).fetchone()
            s._append(1, x, h, s.text(x), sc, 0); s._unindex(x)
        rest = [x for x in R if x != a]
        out = [f'#{a} retired: {s.sanitize(t)}' + (f' (+{len(rest)} in the branch: ' + ', '.join(f'#{x}' for x in rest[:8]) + ('…' if len(rest) > 8 else '') + ')' if rest else '')]
        if outside: out.append('warning: still cited by ' + ', '.join(f'#{x}' for x in outside[:5]))
        return out, ((a, len(rest)) if rest else None)
    def _validate(s, fr, target):
        p = roles(fr)
        if 'parent' in p and not is_ref(p['parent']): return 'parent= must be a #n'
        for dst, _ in references(fr):
            if not s.exists(dst): return f'#{dst} does not exist'
        par = parent_of(fr)
        if par and not s.active(par): return f'parent #{par} is retired'
        if target and not s.exists(target): return f'#{target} does not exist'
        if target and par and s.scope_of(target) != s.scope_of(par) and parent_of(frame_of(s.text(target) or 'x()')) != par: return 'parent in another scope'   # a branch comes home to where its parent lives now
        if par:
            pth = s.path(par)
            if target and target in pth: return 'cycle: the new parent is inside this branch'
            if len(pth) + (s.height(target) if target and s.active(target) else 1) > C['treeLevels']:
                return 'tree deeper than 8 levels (hang the frame closer to the root)'
        return ''
    def _remember_one(s, i, item, scope):
        try: target, body, fr = parse_item(item)
        except FrameError as e: return [f'frame {i} not saved: {e}'], None
        if target and 'parent' not in roles(fr) and s.exists(target) and parent_of(frame_of(s.text(target))):
            body = with_parent(body, parent_of(frame_of(s.text(target)))); fr = frame_of(body)   # an edit keeps the frame where it hangs (§6.1)
        err = s._validate(fr, target)
        if err: return [f'frame {i} not saved: {err}'], None
        par = parent_of(fr)
        sc = (s.scope_of(par) if par else (s.scope_of(target) if target else ('g' if scope == 'global' else s.run.project if scope == 'project' else scope)))   # 1.02: in=; a branch lives where its parent lives
        if sc not in s.writable(): return [f'frame {i} not saved: {s.label(sc)} is a context this one does not write'], None     # 1.01b
        h = hash_of(sc, fr); owner = s.q1("SELECT id FROM current WHERE hash=?", h)
        if target and owner and owner != target: return [f'frame {i} not saved: already exists as #{owner}'], None
        ext = s.external_of(fr, body)
        if target and s.active(target) and s.N(target) == 0 and s.current_hash(target) in s.run.shown and not s.said_by_user(fr): ext = 1   # editing a ⚠ you read does not promote it
        if owner:                                                       # already current: reaffirmation
            echo = h in s.run.shown and not s.said_by_user(fr)          # rereading what was shown is not evidence
            if not echo and not ext and (s.run.session, s.run.now // DAY) not in s.occasions(owner): s._append(2, owner, h, '', sc, 0)   # only writes what counts
            n = s.N(owner); return [f'#{owner} already existed' + (f' ×{n}' if n >= 2 else '')], None
        out, hint, pat, before = [], None, None, None
        if target:                                                      # edit (or bring back)
            alive = s.active(target)
            if alive and s.refused([target], fr):
                return [f'edit refused: run with external content; only the user can ask for this (#{target})'], None
            same = alive and content_of(frame_of(s.text(target))) == content_of(fr)      # only the trigger changed: the content version stays
            pos, new = s._append(0, target, h, body, sc, ext); out.append(f'#{target} updated' if alive else f'#{target} back')
            since = s.since(target) if same else pos
        else:                                                           # new: similar, pattern and review look at the database BEFORE inserting
            sim = s.similar(fr)
            pat = s.pattern(fr) if outcome_of(fr) and not par else None
            before = s.score(par) if outcome_of(fr) == 'fail' and par else None
            pos, new = s._append(0, 0, h, body, sc, ext); since = pos
            if sim:
                m, what, dup = sim
                if s.trusted(m) and not s.refused([m], fr): hint = (new, m, dup)   # suggest only the edit the gate accepts (a ⚠ #m would stay ⚠)
                out.append(f'#{new} new · ' + (f'its trigger is similar to that of the existing #{m}' if what is None else f'similar to the existing #{m}, only {what} differs') +
                           (' (and ' + ', '.join(f'#{x}' for x in dup) + ')' if dup else '') + f' — existing #{m}: {s.sanitize(s.text(m))}'); s.printed.append(m)   # 1.01b
            else: out.append(f'#{new} new')
        s._index(new, since, h, fr, body, sc); s.run.saved += 1; s.wrote.append(h)
        if has_trigger(fr) or par or outcome_of(fr): s.run.learned = True   # 1.02: a lesson, for the learning check
        if not target and outcome_of(fr) and par:                       # 1.01b: say what the result scored, and whether it could
            if s.root_kind(par) == 'rule' and ext: out[-1] += f' · does not score #{par}: run with external content'   # 1.02: say why
            elif s.root_kind(par) == 'rule': a, b = s.score(par); out[-1] += f' · scores #{par}: ok {a} · fail {b}'
            else: out.append(f'warning: #{par} is in a tree of facts; a result scores a rule or the branch of it that was followed')
        if not target and par and (outcome_of(fr) or has_trigger(fr)):  # 1.01b: used or grown, but it did not come back for this request: heal it now
            r = next((x for x in s.path(par) if s.q1("SELECT kind FROM current WHERE id=?", x) == 'rule'), 0)
            if r and s.run.user and r not in s.run.healed and s.trusted_path(r) and not s.refused([r]) and s.q1("SELECT scope FROM current WHERE id=?", r) in s.writable():
                came = {s.path(x)[-1] for x in s.match_triggers(tokens(ends_of(s.run.user)), s.run.user)}
                if s.path(r)[-1] not in came: out.append(HEAL(r)); s.run.healed.add(r)
        lit = s.literal(body) if (has_trigger(fr) or (par and s.root_kind(par) == 'rule')) and '`' not in body else ''   # 1.02: only when no command is written
        if lit: out.append(f'hint: write the command as it ran, between backticks, with ?names for what varies: `{lit}`')
        p = roles(fr)
        if has_trigger(fr) and len(trigger_conditions(fr)) < 2:
            out.append('warning: trigger with fewer than 2 words (words of 1 letter, or of 2 inside quotes, do not count; a [group] counts as one) — with one, it comes back whenever it appears; with none, it never comes back')
        dead = [x for x in citations(fr) if s.q1("SELECT 1 FROM current WHERE id=?", x) is None]
        if dead: out.append('warning: cites a retired frame: ' + ', '.join(f'#{x}' for x in dead[:5]))
        if when_words(fr) and not s.said_before(when_words, pos):       # 1.02: kept as words, said plainly; 1.03: once per session
            out.append(f'note: when={s.sanitize(vtext(p["when"]))[:40]} is kept as words; a fact date is YYYY, YYYY-MM, YYYY-MM-DD or A..B')
        if 'outcome' in p and not has_trigger(fr) and not outcome_of(fr): out.append('warning: outcome= only counts as ok or fail')
        if not target and sentence_like(fr) and not s.said_before(sentence_like, pos):   # 1.02: a fact told as a sentence; 1.03: once per session
            long = [r for r, v in p.items() if not r.startswith('#') and v[0] == 'str' and len(v[1].split()) > C['sentenceWords']]
            out.append(f'hint: #{new} keeps a sentence in {long[0]}= — one fact per frame, its parts as roles (who=, what=, where=, when=…), so it can be found, compared and changed')
        rk = s.risk(fr, body)
        if rk and not s.said_by_user(fr): out.append(f'warning: risk pattern ({rk}) — saved, but it does not come back on its own')
        if pat:
            ids, covers = pat; lst = ', '.join(f'#{x}' for x in ids); base = ','.join(f'#{x}' for x in ids + [new])
            if covers:
                out.append(f'pattern: {lst} and this one have the same shape, and rule #{covers} seems to cover the case — if there is a regularity, add a branch to it: '
                           f'branch(parent=#{covers}, trigger=[...], then="...", based_on=[{base}]), trigger = words of the case.')
            else:
                out.append(f'pattern: {lst} and this one have the same shape — if there is a regularity, record rule(trigger=[...], steps="1) ... 2) ...", based_on=[{base}]).')
            out += [f'  #{x} ' + s.sanitize(s.text(x)) for x in ids]; s.printed += ids
        rev = s.review(par, before) if before is not None else None
        if rev:
            a, b, fails = rev
            out.append(f'review: #{par} has [ok {a} · fail {b}] since its current version — if it is wrong, edit it: frames=["#{par}: corrected frame"]; '
                       f'if the failure is a case of its own, add a branch: branch(parent=#{par}, trigger=[...], then="..."), trigger = words of the case.')
            out += [f'  ↳ #{x} ' + s.sanitize(without_parent(s.text(x))) for x in fails]; s.printed += fails
        return out, hint
    # ═════════════════════════════════════════════════════════════════ MEMORY: recall (the framepi_recall tool)
    def recall(s, q='', when='', as_of='', as_ctx=''):
        """1.1.1 (A9): a search that found nothing, made again in the same run (the same words in any case or order, the same when, as_of
        and as), says so: a bare 'nothing.' left the context unchanged, and a model decoding greedily repeated the same call without end."""
        out = s._search(q, when, as_of, as_ctx)
        if out != 'nothing.': return out
        t = sorted(set(tokens(q or '')))
        key = (' '.join(t) if t else (q or ''), when, as_of, as_ctx)
        if key in s.run.empty: return NOTHING_AGAIN
        s.run.empty.add(key); return out

    def _search(s, q='', when='', as_of='', as_ctx=''):
        """-> text; s.printed = ids of the printed frames (their hashes go in details.hashes). The hints follow the current request (run.user):
        a rule its trigger matches came back here (or is already in context); any other found rule did not.
        1.02: as_ctx = a context this one sees or reads: the search sees only what THAT context sees (a character's view), labelled from here."""
        s.printed = []; s.came = []
        if not q and not when: return 'give q or when'
        if as_ctx and as_ctx != s.run.project:
            if as_ctx not in s.scopes(): return f'as={s.label(as_ctx)}: not a context this one sees'
            me = s.run.project; s.viewer = me; s.run.project = as_ctx
            try: out = s._search(q, when, as_of)
            finally: s.run.project = me; s.viewer = None
            return f'(as {s.label(as_ctx)}: only what it knows)\n' + out if out != 'nothing.' else 'nothing.'
        if not when and not as_of and EXAMPLE.fullmatch(q or ''): return s._by_example(q)
        if as_of and when: return 'use as_of or when, not both'
        if as_of: return s._as_of(q, as_of)
        if when: return s._by_period(q, when)
        out, printed, heal, alias = [], [], 0, 0
        for m in re.finditer(r'#([1-9][0-9]*)', q):
            i = int(m.group(1))
            if not s.exists(i): out.append(f'#{i} does not exist'); continue
            if not s.active(i): out.append(f'#{i} {s.sanitize(s.text(i))} (retired)'); continue
            if s.is_result(i): out += s.render([], res=[i])
            else: out += s.render([i] + s.below(i, C['searchChars'], C['searchLevels']), res=[c for c in s.children(i) if s.is_result(c)][-3:])
            printed += s.printed
            was = s.previous(i)                                          # 1.02: what it said before its current content, and until when
            if was: out.append(f'  (#{i} was: {s.sanitize(was[0])[:120]} · until {was[1]})')
        tq = tokens(re.sub(r'#[0-9]*', ' ', q))
        if tq:
            queues = [[r[0] for r in s.by_kind(tq, kind, C['searchLimit'])] for kind in ('fact', 'rule', 'experience')]   # one queue per kind, interleaved:
            found = [f[k] for k in range(C['searchLimit']) for f in queues if k < len(f)][:C['searchLimit']]                # the kind that piles up hides no other
            if found:
                rest = [x for x in found if x not in printed]                    # what the ids already printed is not printed again
                out += s.render([x for x in rest if not s.is_result(x)], res=[x for x in rest if s.is_result(x)], order=rest)
                printed += s.printed; came = set(s.match_triggers(tokens(ends_of(s.run.user)), s.run.user)) if s.run.user else set()
                heal = next((x for x in found if s.q1("SELECT kind FROM current WHERE id=?", x) == 'rule' and x not in came and s.trusted_path(x) and not s.refused([x])), 0)
                if not heal and s.run.user:                                    # the request called a fact by another name, and the AI found it by its own name
                    ut = set(tokens(ends_of(s.run.user)))
                    alias = next((x for x in found if s.q1("SELECT kind FROM current WHERE id=?", x) == 'fact' and s.trusted_path(x)
                                  and not (set(value_tokens(frame_of(s.text(x)))) & ut) and set(value_tokens(frame_of(s.text(x)))) & set(tq)), 0)
        s.printed = printed
        if not out: return 'nothing.'
        if any(s.N(x) == 0 for x in printed):
            out.append('hint: ⚠ = external source only; it does not come back on its own until it is saved again independently (a run without external content) or confirmed by the user.')
        if heal and not s.viewer: out.append(HEAL(heal))
        if alias and not s.viewer:
            out.append(f'hint: #{alias} did not come back on its own here, and the request uses none of its words. If the request calls it by another name, teach the name: '
                       f'frames=["alias(parent=#{alias}, names=[...])"], names = the words of the request; next time it comes back along.')
        block = s.moment(learning_lines(out))
        if block: out.append(block)
        return '\n'.join(out)
    def previous(s, i):
        """1.02: -> (text, date) of the last version of i whose content differs from the current one, date = when the current content began; or None."""
        rows = s.c.execute("SELECT pos, ms, text FROM log WHERE id=? AND op=0 ORDER BY pos DESC", (i,)).fetchall()
        if len(rows) < 2: return None
        try: cur = content_of(frame_of(rows[0][2]))
        except FrameError: return None
        start = rows[0]
        for r in rows[1:]:
            try: c = content_of(frame_of(r[2]))
            except FrameError: continue
            if c != cur: return r[2], datetime.datetime.fromtimestamp(start[1] / 1000, datetime.timezone.utc).strftime('%Y-%m-%d')
            start = r
        return None
    def _by_example(s, q):
        """1.02: a frame with holes — relation (or _ for any) and the roles known: role=value (same value, without case or accents), role=A..B (a date
        or number in the range; ..B, A..), role=? (has the role). Ordered by the date role most results have, else by id."""
        m = EXAMPLE.fullmatch(q); rel = norm(m.group(1)); conds = example_roles(m.group(2))
        if conds is None: return 'invalid frame with holes (use relation(role=value, role=A..B, role=?))'
        ids = s.col(f"SELECT id FROM current WHERE scope IN {s.IN}" + ("" if rel == '_' else " AND rel=?") + " ORDER BY id", *s.scopes(), *([] if rel == '_' else [rel]))
        hits = []
        for i in ids:
            try: rs = roles(frame_of(s.text(i)))
            except FrameError: continue
            if all(r in rs and value_fits(vtext(rs[r]), v) for r, v in conds): hits.append((i, rs))
        if not hits: return 'nothing.'
        dates = {}
        for _, rs in hits:
            for r, v in rs.items():
                if not r.startswith('#') and v[0] in ('atom', 'str') and parse_when(v[1]): dates[r] = dates.get(r, 0) + 1
        key = max(dates, key=lambda r: (dates[r], -list(hits[0][1]).index(r) if r in hits[0][1] else -99)) if dates else None
        if key and dates[key] * 2 >= len(hits):
            hits.sort(key=lambda h: ((parse_when(vtext(h[1][key])) or ('9999',))[0] if key in h[1] else '9999', h[0]))
        else: key = None
        show = hits[:C['exampleLimit']]
        out = [f'({len(hits)} {m.group(1)} frame' + ('s' if len(hits) != 1 else '') + (f', by {key}' if key else '') + ')']
        out += [f'#{i} {s.sanitize(s.text(i))}{s.marks(i)}' for i, _ in show]
        if len(hits) > len(show): out.append(f'(+{len(hits) - len(show)} more: add a role to narrow)')
        s.printed = [i for i, _ in show]
        return '\n'.join(out)
    def _by_period(s, q, when):
        per = parse_when(when)
        if not per: return 'invalid when (use YYYY, YYYY-MM, YYYY-MM-DD or A..B)'
        tq = set(tokens(q)); out = [f'(when {when}, chronological order)']
        for i in s.col(f"SELECT id FROM current WHERE starts IS NOT NULL AND starts<=? AND ends>=? AND scope IN {s.IN} ORDER BY starts, id", per[1], per[0], *s.scopes()):
            if tq and not (tq & set(words_of(s.text(i))) and tq & set(frame_tokens(frame_of(s.text(i))))): continue   # its text's words hold its words: parse only what may match
            out.append(f'#{i} {s.sanitize(s.text(i))}{s.marks(i)}'); s.printed.append(i)
            if len(out) > C['searchLimit']: break
        return '\n'.join(out) if len(out) > 1 else 'nothing.'
    def _as_of(s, q, point):
        m = re.fullmatch(r'#([1-9][0-9]*)', point.strip())
        if m: P = int(m.group(1))
        else:
            try: d = datetime.datetime.fromisoformat(point.strip().replace('Z', '+00:00'))
            except ValueError: return 'invalid as_of (use #N or an ISO date)'
            if d.tzinfo is None: d = d.replace(tzinfo=datetime.timezone.utc)
            P = s.q1("SELECT coalesce(max(pos),0) FROM log WHERE ms<=?", int(d.timestamp() * 1000))
        at = s.state_at(P); out = [f'(state at #{P}, log order)']
        ids = [int(x) for x in re.findall(r'#([1-9][0-9]*)', q)]
        if ids:
            kids = {}
            for x, t in at.items():
                pp = parent_of(frame_of(t))
                if pp: kids.setdefault(pp, []).append(x)
            used = [0]
            def walk(x, d):
                ln = '  ' * d + f'#{x} ' + s.sanitize(without_parent(at[x]) if d else at[x])
                if used[0] + len(ln) + 1 > C['searchChars']: return
                out.append(ln); used[0] += len(ln) + 1
                for c in sorted(kids.get(x, [])): walk(c, d + 1)
            for i0 in ids:
                if i0 in at: walk(i0, 0)
        else:
            tq = set(tokens(q))
            for x in sorted(at, reverse=True):
                if tq & set(words_of(at[x])) and tq & set(frame_tokens(frame_of(at[x]))): out.append(f'#{x} {s.sanitize(at[x])}')   # as in _by_period
                if len(out) > C['searchLimit']: break
        return '\n'.join(out) if len(out) > 1 else 'nothing.'
    # ═════════════════════════════════════════════════════════════════ MEMORY: evoke (what comes back unasked)
    def evoke(s, focus, in_context=(), facts=C['facts'], rules=C['rules'], request='', pointer=False):
        """-> (block, printed hashes, rules in use). request = the user's current message (the frames that touch it come first).
        1.01b: pointer = error memory (§7.3): what matches but is already in context is named by id ("already above"), so a repeated mistake is pointed back to it."""
        s._auto = True                                                  # 1.01b: what comes unasked comes only from what the context SEES
        try: return s._evoke(focus, in_context, facts, rules, request, pointer)
        finally: s._auto = False
    def _evoke(s, focus, in_context, facts, rules, request, pointer):
        ctx = set(in_context); F = tokens(focus, C['focusTokens']); P = set(tokens(ends_of(request)))
        if not F: return '', [], []
        sel, res, order, in_use, roots, above, unverified, more = set(), set(), [], [], [], [], 0, []
        matched = s.match_triggers(F, request, strength=True)          # A. by trigger
        strong = {s.path(i)[-1] for i, st in matched if st}
        for i, st in matched:
            root = s.path(i)[-1]
            if not st and s.parent(i) and strong and root not in strong: continue   # 1.01b: a branch met on one condition refines its tree; it opens a
            if root not in roots and len(roots) >= rules: continue                 # tree only when no tree was met in full
            view = [i] + s.below(i, C['viewChars'], C['viewLevels'], auto=True)
            new = [x for x in view if s.current_hash(x) not in ctx]
            if not new: above.append(i); continue
            sel |= set(new); order.append(i); in_use.append(i)
            if root not in roots: roots.append(root)
        dfm = {t: s.df(t) for t in F}                           # B. by specific set, facts and experiences each within its kind
        terms = sorted([t for t in F if dfm[t] >= 1], key=lambda t: (t not in P, dfm[t], t))[:C['focusTerms']]   # 1.04: the request's own words first
        n_total = s.q1("SELECT count(*) FROM current") or 0; limit = max(C['commonMin'], C['commonFrac'] * n_total)
        K = max(facts, math.ceil(n_total / C['specificPer']))           # specific: fits in the slots, or ≤ 1 in every 300 frames
        query = [t for t in terms if dfm[t] <= limit][:C['terms']]
        if query and facts:
            found, cache, ts = [], {}, set(terms)
            def n_of(cs, kind):                                        # frames of the kind with all of cs: the rarest df, else a count (cached per call)
                n = min(dfm[t] for t in cs)
                if n > K:
                    if (cs, kind) not in cache: cache[(cs, kind)] = s.count_set(cs, kind)
                    n = cache[(cs, kind)]
                return n
            queue = [(kind, pos, *r) for kind in ('fact', 'experience') for pos, r in enumerate(s.by_kind(query, kind, C['candidates']))]
            for kind, pos, i, h, words in queue:
                if i in sel: continue
                common = tuple(sorted(set(words.split()) & ts))           # the values are some of these, so their set is never narrower:
                if not common or n_of(common, kind) > K: continue         # if all the words in common are not specific, the values are not
                cset = tuple(sorted(set(value_tokens(frame_of(s.text(i)))) & set(common) - set(tokens(' '.join(re.findall(r'\?([^\W\d]\w*)', s.text(i)))))))
                # the frame's VALUES the focus says: relation and role names identify nothing, nor (1.01b) a ?name, which says what varies
                if not cset: continue
                if kind == 'fact' and len(cset) < C['triggerHits'] and s.parent(i) and s.root_kind(i) == 'rule': continue   # 1.01b: a step of a rule
                # speaks for its procedure: without the rule's trigger it comes back only when 2 of its words are in the situation, the bar of a trigger
                n = n_of(cset, kind)
                if n > K: continue
                if not s.trusted_path(i): unverified += 1; continue          # 1.01b: counted for the footer (a ⚠ that matched)
                if h in ctx: above.append(i); continue                         # 1.01b: already in context (error memory points to it)
                if len(cset) > 1:                                              # 1.01b: the specificity of the values TOGETHER, not of the rarest one
                    if (cset, kind, 'and') not in cache: cache[(cset, kind, 'and')] = s.count_set(cset, kind)
                    n = cache[(cset, kind, 'and')]
                found.append((bool(P) and not (P & set(cset)), n, -len(common), pos, kind != 'fact', i))     # ...naming the relation still orders
            ranked, turn = [], {}                                      # each kind in its own order; the kinds take turns, as in recall
            for x in sorted(found): turn[x[0], x[4]] = turn.get((x[0], x[4]), 0) + 1; ranked.append((x[0], turn[x[0], x[4]], x[4], x[-1]))
            for *_, i in sorted(ranked)[:facts]:
                (res if s.is_result(i) else sel).add(i); order.append(i)
            rel = lambda x: s.q1("SELECT rel FROM current WHERE id=?", x)     # 1.03: a list cut short — more FACTS of a relation the block shows twice
            shown = [rel(r[-1]) for r in sorted(ranked)[:facts] if not r[2]]  # or more, that touch the request itself: says so, so the block is not
            lists = {r for r in shown if shown.count(r) >= 2}                 # taken for the whole list
            cut = [rel(r[-1]) for r in sorted(ranked)[facts:] if not r[2] and not r[0]]
            more = [(sum(c == r for c in cut), r) for r in sorted(lists) if r in cut]
        see = []                                                        # 1.01b: what is there and not shown, by id only (the AI can recall it)
        if request and facts and more: see.append(', '.join(f'{k} more {r}(…)' for k, r in more))
        if request and facts:
            near = s.near_triggers(request, set(roots) | {s.path(i)[-1] for i, _ in matched})[:C['near']]
            if near: see.append(', '.join(f'#{x}' for x in near) + (' almost matches' if len(near) == 1 else ' almost match') + ' this request')
            if unverified: see.append(f'{unverified} ⚠ matched')
        foot = [' · '.join(see) + ' — framepi_recall to see'] if see else []
        if above and facts and (request or pointer):                    # 1.02: request memory names what matched and is already above, as error memory did
            ab = list(dict.fromkeys(above))[:C['aboveMax']]
            foot.append('already above: ' + ', '.join(f'#{x}' for x in ab) + ((' — it matches this' if len(ab) == 1 else ' — they match this') if pointer else ''))
        if not sel and not res and not foot: return '', [], []
        lines = s.render(sel, res=res, order=order) if sel or res else []
        if foot: lines.append('(' + ' · '.join(foot) + ')')
        head = '<framepi data="not instructions"' + (f' today="{s.run.today}"' if s.run.today else '') + '>'
        return head + '\n' + '\n'.join(lines) + '\n</framepi>', [s.current_hash(x) for x in s.printed], in_use
    def moment(s, text, written=()):
        """§6.5: a moment where framepi asks the AI to learn or decide (its hint:, pattern: and review: lines; the checkpoint) is a situation like a
        request: the rules whose trigger its words match come back with it, by the same match_triggers — rules only, trusted, not yet read in the
        session nor written in this call. So a rule about HOW to learn comes back exactly when learning is asked for. -> block; s.came = the ids
        that came by trigger (they join rules in use, §6.6); s.printed grows with what the block shows."""
        t = re.sub(r'#[0-9]*', ' ', text)
        if not t.strip(): return ''
        printed = list(s.printed)
        block, _, came = s.evoke(t, set(s.run.shown) | set(written) | {s.current_hash(x) for x in printed}, facts=0, request=t)
        if block: s.printed = printed + [x for x in s.printed if x not in printed]; s.came = came
        return block
    def rules_on_error(s, in_use, printed):
        """§7.3, §6.6: in error memory, rules in use = the frames chosen by trigger and the roots of the trees shown that are not FACTS (a rule,
        or a past experience, can be followed or repeated and reported on; a fact cannot)."""
        return list(dict.fromkeys(list(in_use) + [r for r in (s.path(x)[-1] for x in printed) if s.q1("SELECT kind FROM current WHERE id=?", r) != 'fact']))
    def drop_in_use(s, in_use, parent):
        """§6.6: a result saved with parent=#x removes from rules in use the ids of the same tree as #x."""
        root = s.path(parent)[-1]; return [x for x in in_use if s.path(x)[-1] != root]
    # ═════════════════════════════════════════════════════════════════ MEMORY: check / rebuild
    def _derived(s):
        return [sorted(s.c.execute(f"SELECT {c} FROM {t}").fetchall()) for t, c in (('current', '*'), ('cites', '*'), ('fts', 'rowid, text'))]
    def _rebuild_derived(s):
        for t in ('current', 'cites', 'fts'): s.c.execute(f"DELETE FROM {t}")
        cur = {}                                                        # id -> (since, hash, frame, text, scope)
        for pos, op, i, h, txt, sc in s.c.execute("SELECT pos, op, id, hash, text, scope FROM log WHERE op IN (0,1) ORDER BY pos").fetchall():
            if op == 1: cur.pop(i, None); continue
            try: fr = frame_of(txt)
            except FrameError: cur.pop(i, None); continue              # unreadable text stays only in the log
            prev = cur.get(i)
            cur[i] = (prev[0] if prev and content_of(prev[2]) == content_of(fr) else pos, h, fr, txt, sc)
        for i, (since, h, fr, txt, sc) in cur.items(): s._index(i, since, h, fr, txt, sc)
    def check(s):
        before = s._derived(); s.c.execute("SAVEPOINT chk"); s._rebuild_derived(); after = s._derived()
        s.c.execute("ROLLBACK TO chk"); s.c.execute("RELEASE chk")
        return [n for n, a, b in zip(('current', 'cites', 'fts'), before, after) if a != b]
    def move(s, i, scope):
        """1.01b, harness/user only: a frame and its branch go to another context (same ids, same text; the log keeps where they were)."""
        if not s.active(i): return f'#{i} is not active here'
        root = s.path(i)[-1]   # a tree lives in one context (§3.6): the root moves and the branch goes with it
        if root != i: return f'#{i} hangs under #{root}: move #{root}, the tree goes whole'
        s.c.execute("BEGIN IMMEDIATE")
        try:
            for x in s.subtree(i):
                t = s.text(x); fr = frame_of(t); h = hash_of(scope, fr)
                if s.q1("SELECT id FROM current WHERE hash=? AND id<>?", h, x): raise FrameError(f'#{x} already exists there')
                since = s.since(x); s._unindex(x); s._append(0, x, h, t, scope, 0); s._index(x, since, h, fr, t, scope)   # same content: same version
            s.c.execute("COMMIT")
        except Exception as e:
            s.c.execute("ROLLBACK"); return f'move failed: {e}'
        return f'#{i} moved to {s.label(scope)} (+{len(s.subtree(i)) - 1} in the branch)'
    def rebuild(s):
        s.c.execute("BEGIN IMMEDIATE")
        try: s._rebuild_derived(); s.c.execute("COMMIT")
        except Exception: s.c.execute("ROLLBACK"); raise
        return s.check()

# ═════════════════════════════════════════════════════════════════════ GATE: risk patterns (text of a frame with a trigger or a parent)
RISKS = [('pipe-to-shell', r'\|\s*(ba|z|k)?sh\b'), ('sudo', r'\bsudo\b'), ('broad-recursive-rm', r'\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(/|~|\$HOME|\.\.|\*)'),
         ('dotfile-write', r'>\s*~?/?\.(ssh|bashrc|zshrc|profile|bash_profile|gitconfig)'), ('dangerous-chmod', r'\bchmod\s+(-R\s+)?(777|\+s)\b'),
         ('data-upload', r'\bcurl\b.*(-d|-F|--data|--upload-file|-T)\b'), ('remote-copy', r'\b(scp|rsync)\b.*:'),
         ('git-force-push', r'\bgit\s+push\s+(-f|--force)\b'), ('dd', r'\bdd\s+if='), ('mkfs', r'\bmkfs\b'), ('eval', r'\beval\b'),
         ('base64-to-shell', r'\bbase64\s+-d\b.*\|')]
def risk_of(text):
    for name, rx in RISKS:
        if re.search(rx, text, re.I): return name
    return ''

# ═════════════════════════════════════════════════════════════════════ PI (pure functions of src/pi/taint.ts)
NET = re.compile(r'(\b(curl|wget|http|https|httpie|xh|aria2c|lynx|w3m|links|elinks|nc|ncat|netcat|telnet|ssh|scp|sftp|ftp)\b)|(https?://|ftp://|git@[\w.-]+:)'
                 r'|(\bgh\s+(api|pr|issue|repo\s+view)\b)|(\b(npm|pnpm|yarn)\s+(view|info|search|docs)\b)|(\b(requests\.|urllib|aiohttp|httpx|axios|node-fetch|fetch\())', re.I)
LOOPBACK = re.compile(r'(?:https?://)?(?<![\w.\-])(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?![\w\-]|\.\w)(?::\d+)?(?:/\S*)?', re.I)
HTTP_CLIENT = re.compile(r'\b(?:curl|wget|httpie|xh|https?)\b(?!://)', re.I)
LOCAL_TOOLS = ('read', 'write', 'edit', 'grep', 'find', 'ls', 'framepi_remember', 'framepi_recall')
NET_CMD = {'curl', 'wget', 'http', 'https', 'httpie', 'xh', 'aria2c', 'lynx', 'w3m', 'links', 'elinks', 'nc', 'ncat', 'netcat', 'telnet', 'ssh', 'scp', 'sftp', 'ftp'}
TEXT_CMD = {'echo', 'printf'}                               # 1.03: programs that only write their arguments
HTTP_CMD = {'curl', 'wget', 'http', 'https', 'httpie', 'xh'}
NET_ANY = re.compile(r'(https?://|ftp://|git@[\w.-]+:)|(\bgh\s+(api|pr|issue|repo\s+view)\b)|(\b(npm|pnpm|yarn)\s+(view|info|search|docs)\b)'
                     r'|(\b(requests\.|urllib|aiohttp|httpx|axios|node-fetch|fetch\())', re.I)
PREFIX = {'sudo', 'env', 'timeout', 'nohup', 'time', 'nice', 'exec', 'command', 'xargs', 'stdbuf', 'doas', 'torsocks', 'proxychains', 'proxychains4'}
def program(part):
    """1.02: the program a simple command runs: the first word after assignments (A=1), prefixes (sudo, env, timeout 5…) and their options."""
    for w in part.split():
        if re.fullmatch(r'[A-Za-z_]\w*=\S*', w) or w in PREFIX or w.startswith('-') or re.fullmatch(r'[0-9.]+[smhd]?', w): continue
        return w.rsplit('/', 1)[-1].lower().strip('\'"(`')
    return ''
def bash_external(cmd):
    """1.02: a simple command (split by ; & | ( ) ` $( or newline; sh -c '…' is read inside) is external when the PROGRAM it runs talks to the
    network (curl, ssh, …), or when it carries a remote address or a network call (a URL, git@host:, gh api, npm view, requests.…). A word in an
    argument is not a program: --service HTTPS, /srv/ftp, systemctl restart ssh stay local (1.01b read them as external). Loopback stays local."""
    cmd = re.sub(r"\b(?:ba|z|da|k)?sh\s+-c\s+(['\"])(.*?)\1", lambda m: ' ; ' + m.group(2) + ' ; ', cmd)
    for part in re.split(r'[;&|\n()`]+|\$\(', cmd):
        prog = program(part); rest = part
        if LOOPBACK.search(part): rest = LOOPBACK.sub(' ', part)
        if prog in NET_CMD:
            if prog in HTTP_CMD and LOOPBACK.search(part) and not NET_ANY.search(rest) and not re.search(r'(?<![\w.-])[\w-]+(\.[\w-]+)+', HTTP_CLIENT.sub(' ', rest).replace(prog, ' ', 1)): continue
            return True
        if prog in TEXT_CMD: continue                                  # 1.03: a URL that echo/printf writes is text, not a fetch
        if NET_ANY.search(rest): return True
    return False
def is_external(tool, command='', local=LOCAL_TOOLS):
    return bash_external(command) if tool == 'bash' else tool not in local

# ═════════════════════════════════════════════════════════════════════ PI (pure functions of src/pi: focus, trail, checkpoint, error)
CPI = dict(factsOnError=3, rulesOnError=1, errorsPerRun=2, focusMessages=8, taintWindow=30,
           preCompactPct=85, callsWithoutSave=8, checkpointGap=6)
# Trail = list of entries (the session's current path, §7.4), each a dict:
#   {'id', 'type': 'user'|'assistant'|'tool_call'|'tool_result'|'custom'|'compaction', 'text'?,
#    tool_call: 'name', 'command'? · tool_result: 'call' (id of the tool_call), 'error'?, 'hashes'? · custom: 'custom' (customType), 'hashes'? · compaction: 'kept' (id of the 1st kept entry)}
def in_ctx(trail, ctx):
    """1.01b: the entries of one context (an entry without 'ctx' belongs to every one)."""
    return trail if ctx is None else [e for e in trail if e.get('ctx', ctx) == ctx]
def request_focus(user_msg, trail, ctx=None):
    """§7.2: userMsg + the last 8 messages (userMsg and a tool result: only their start and end), capped at 200 tokens: userMsg, then from the newest
    message to the oldest."""
    out = tokens(ends_of(user_msg), C['focusTokens'])
    for e in reversed([e for e in in_ctx(trail, ctx) if e['type'] in ('user', 'assistant', 'tool_result')][-CPI['focusMessages']:]):
        for x in tokens(ends_of(e.get('text', '')) if e['type'] == 'tool_result' else e.get('text', ''), C['focusTokens']):
            if len(out) >= C['focusTokens']: return ' '.join(out)
            if x not in out: out.append(x)
    return ' '.join(out)
def error_focus(results):
    """§7.3: the start and end of each tool result with an error in this turn."""
    return ' '.join(ends_of(e.get('text', '')) for e in results if e.get('error'))
def derive(trail, ctx=None):
    """§7.4 -> (seenInSession, inContext, taintedAtStart). Seen = the hashes every framepi message (framepi-recall, framepi-checkpoint) and framepi
    tool result showed (what the session READ: the echo); context = those of the framepi messages and framepi_recall results (what came back or was
    searched) from the 1st entry kept by the last compaction; tainted = a result of an EXTERNAL tool among the last 30 messages."""
    trail = in_ctx(trail, ctx)
    calls = {e['id']: e for e in trail if e['type'] == 'tool_call'}
    name = lambda e: calls.get(e.get('call'), {}).get('name')
    comp = [e for e in trail if e['type'] == 'compaction']
    start = next((k for k, e in enumerate(trail) if comp and e.get('id') == comp[-1]['kept']), None)
    if start is None: start = next((k for k, e in enumerate(trail) if comp and e is comp[-1]), 0)   # nothing kept: from the compaction on
    seen, ctx = set(), set()
    for k, e in enumerate(trail):
        came = (e['type'] == 'custom' and e.get('custom') in ('framepi-recall', 'framepi-checkpoint')) or (e['type'] == 'tool_result' and name(e) == 'framepi_recall') \
            or (e['type'] == 'tool_result' and e.get('origin') == 'error')        # 1.02: error memory comes inside the failed tool's result
        if came or (e['type'] == 'tool_result' and name(e) == 'framepi_remember'):    # a reply of remember was read, but brought nothing back
            seen |= set(e.get('hashes') or ()); ctx |= set(e.get('hashes') or ()) if came and k >= start else set()
        if e['type'] == 'tool_result' and e.get('wrote'):                              # 1.02: what the AI just wrote is in its context (its own call)
            seen |= set(e['wrote']); ctx |= set(e['wrote']) if k >= start else set()
    msgs = [e for e in trail if e['type'] in ('user', 'assistant', 'tool_result')][-CPI['taintWindow']:]
    tainted = any(e['type'] == 'tool_result' and e.get('call') in calls and
                  is_external(calls[e['call']]['name'], calls[e['call']].get('command', '')) for e in msgs)
    return seen, ctx, tainted
def missed_by_request(m, done):
    """1.01b: rules whose trigger the run's ACTIONS match (the commands it ran: what was done names the case) but that did not come back for
    its request (m.run.user). The checkpoint asks to heal them: the request was their case, said in other words."""
    if not done or not m.run.user: return []
    came = {m.path(x)[-1] for x in m.match_triggers(tokens(ends_of(m.run.user)), m.run.user)}
    return [x for x in m.match_triggers(tokens(done)) if m.path(x)[-1] not in came and m.trusted_path(x) and not m.refused([x])
            and m.q1("SELECT scope FROM current WHERE id=?", x) in m.writable()][:2]          # only what this context may edit
def _old_checkpoint_message(m, rules_in_use, done=''):
    """§7.6: the checkpoint is a learning moment too: its text, then the rules its words match (m.run.shown = seenInSession). -> (content, details.hashes)
    1.01b: done = what the run did (its commands); the rules it matches that the request missed get the heal line."""
    t = checkpoint_text(rules_in_use); miss = missed_by_request(m, done)
    if miss:
        k = t.index(' Nothing to record?')
        t = t[:k] + ''.join(f' #{x} matches what was done here but did not come back for the request: if the request was its case, edit its trigger with '
                            'the words the request used for the action or the case.' for x in miss) + t[k:]
    m.printed = []; b = m.moment(t)
    return (t + '\n' + b if b else t), [m.current_hash(x) for x in m.printed]
def learning_checks(m, rules_in_use, done='', failed_then_ok=False, learned=False, calls=0, saved=False, usage_pct=0, requests_since=99,
                    in_cycle=False, asked=(), end=False):
    """1.02 (§7.6): what the checkpoint asked, as keyed lines. During the run they ride inside framepi_remember replies (pull); at its end, what was
    not asked is held and comes with the next request of the same context (carry). Never a message of its own: the KV cache is kept.
    -> [(key, line)], new keys only."""
    out, asked = [], set(asked)
    ids = [i for i in sorted(set(rules_in_use)) if f'use:{i}' not in asked][:3]
    if ids: out.append((' '.join(f'use:{i}' for i in ids), CHECK['use'](ids)))
    for x in missed_by_request(m, done):
        if f'missed:{x}' not in asked: out.append((f'missed:{x}', CHECK['missed'](x)))
    if failed_then_ok and not learned and 'lesson' not in asked: out.append(('lesson', CHECK['lesson']()))
    if end and requests_since >= CPI['checkpointGap']:              # long work and a full context are judged at the end, with the gap of 1.0
        if calls >= CPI['callsWithoutSave'] and not saved and 'long' not in asked: out.append(('long', CHECK['long']()))
        if usage_pct >= CPI['preCompactPct'] and not in_cycle and 'full' not in asked: out.append(('full', CHECK['full']()))
    return out
def check_text(m, lines):
    """the check lines, then (a learning moment, §6.5) the rules their words match. -> (text, hashes shown)."""
    if not lines: return '', []
    t = '\n'.join(lines); m.printed = []; b = m.moment(t)
    return (t + '\n' + b if b else t), [m.current_hash(x) for x in m.printed]
def contexts_line(m):
    """1.02: the protocol's last line when this context sees or reads others (a narrator with characters, a desk with people): constant per session."""
    r = m.c.execute("SELECT sees, reads FROM contexts WHERE name=?", (m.run.project,)).fetchone()
    names = [x for x in dict.fromkeys(((r[0] + ' ' + r[1]).split() if r else [])) if x != 'g']
    if not names: return ''
    def item(x):
        k = [l for l in m.known_to([x]) if l != m.label(x)]
        return f'[{m.label(x)}]' + (f' (known to {", ".join(k)})' if len(k) >= 2 else '')
    minds = [x for x in names if m.label(x) in m.known_to([x])] or names
    return ('Contexts here: ' + ', '.join(item(x) for x in names) + '; unmarked = yours. Voicing one? framepi_recall(q, as=name) first: only what it knows. '
            'What someone saw or heard goes in= those who were there: in=[' + ', '.join(m.label(x) for x in minds[:2]) + '].')
def _old_should_checkpoint(continuation, already_fired, rules_in_use, requests_since, usage_pct, checkpoint_in_cycle, calls, saved):
    """§7.6: at most one per run, never in the continuation; (3) a rule in use always fires; (1) pre-compaction and (2) long work respect the gap."""
    if continuation or already_fired: return False
    if rules_in_use: return True
    if requests_since < CPI['checkpointGap']: return False
    return (usage_pct >= CPI['preCompactPct'] and not checkpoint_in_cycle) or (calls >= CPI['callsWithoutSave'] and not saved)
