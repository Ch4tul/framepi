"""From a run's answers to scores, diagnostics, costs and a report; and the paired comparison of two systems that
decides whether a new version may ship."""
import json
import math
import os
import random
import re
import sqlite3
from collections import Counter, defaultdict

from . import tasks as T
from .score import score, has

DIMS = ['F1', 'F2', 'F3', 'F4', 'T1', 'T2', 'M1', 'M2', 'M3', 'M4', 'A1', 'A2', 'I1', 'I2', 'I3', 'I4']
# framepi alone is told the world's characters before the first day (its contexts), so against another system M3 is
# shown but kept out of the overall and the verdict; between two framepi runs it counts like any other dimension
SETUP_DIMS = {'M3'}


def core(items):
    return [it for it in items if it.get('dim') not in SETUP_DIMS]
NAMES = dict(F1='detail', F2='updates', F3='multi-hop', F4='wording', T1='episodes', T2='time', M1='one entity', M2='beliefs',
             M3='perspective', M4='trait inference', A1='learning by doing', A2='preferences', I1='abstention', I2='provenance',
             I3='retraction', I4='interference')


def load_answers(run):
    p = os.path.join(run, 'answers.jsonl')
    out = {}
    if os.path.exists(p):
        for l in open(p):
            if l.strip():
                d = json.loads(l)
                out[d['probe']] = d
    return out


def score_run(world, run):
    ans = load_answers(run)
    items = []
    for p in world['probes']:
        a = ans.get(p['id'])
        if a is None:
            r = dict(ok=False, cls='MISSING', extracted=None)
        else:
            r = score(p['ans'], a.get('text', ''))
        items.append(dict(id=p['id'], base=p['base'], dim=p['dim'], at=p['at'], group=p['group'], secondary=p.get('secondary', False),
                          type=p['ans']['type'], mode=p.get('mode'), lang=p.get('lang', world['lang']), cross=p.get('cross', False),
                          capped=bool((a or {}).get('capped')), **r))
    log = T.load(os.path.join(run, 'tasks.jsonl'))
    if log or os.path.exists(os.path.join(run, 'ingest.jsonl')):
        items += T.score(log, world)
    return items


def overall_of(items):
    """The overall the way the bench scores it: strict groups inside a dimension, dimensions weighted
    equally. Split out so the same number can be had with the capped questions left out (§ the
    standings column): the verdict stays on the full placar, because the turns spent reaching the cap
    are real cost, but the second number shows how much of a difference is spinning."""
    by = defaultdict(list)
    for it in items:
        if not it.get('secondary'):
            by[it['dim']].append(it)
    g = {}
    for d, its in by.items():
        groups = defaultdict(list)
        for it in its:
            groups[it['group']].append(bool(it['ok']))
        g[d] = sum(all(v) for v in groups.values()) / len(groups)
    present = [d for d in DIMS if d in g] or sorted(g)
    return sum(g[d] for d in present) / len(present) if present else None


def summarize(items):
    by = defaultdict(list)
    for it in items:
        if not it.get('secondary'):
            by[it['dim']].append(it)
    dims = {}
    for d, its in by.items():
        groups = defaultdict(list)
        for it in its:
            groups[it['group']].append(bool(it['ok']))
        cls = Counter(it['cls'] for it in its if not it['ok'])
        answerable = [it for it in its if it.get('type') not in ('unknown', 'premise')]
        dims[d] = dict(n=len(its), groups=len(groups), item=sum(bool(it['ok']) for it in its) / len(its),
                       group=sum(all(v) for v in groups.values()) / len(groups),
                       false_unknown=sum(it['cls'] == 'FALSE_UNKNOWN' for it in answerable) / max(1, len(answerable)),
                       wrong_answer=sum((not it['ok']) and it['cls'] not in ('FALSE_UNKNOWN', 'FORMAT', 'MISSING') for it in its) / len(its),
                       format=sum(it['cls'] == 'FORMAT' for it in its) / len(its), errors=dict(cls.most_common()))
    present = [d for d in DIMS if d in dims]
    overall = sum(dims[d]['group'] for d in present) / max(1, len(present))
    acc = lambda xs: sum(bool(i['ok']) for i in xs) / len(xs)
    mode = lambda m: [it for it in items if it.get('mode') == m]
    extra = {}
    # F4 asks each fact several ways; a penalty is how much worse the harder way does than the plain one
    for name, easy, hard in (('word_gap_penalty', 'words', 'gap'), ('xlang_penalty', 'words', 'xlang'), ('morph_penalty', 'plain', 'forms')):
        if mode(easy) and mode(hard):
            extra[name] = acc(mode(easy)) - acc(mode(hard))
    probes = [it for it in items if not it.get('secondary') and 'cross' in it]
    same, cross = [it for it in probes if not it['cross']], [it for it in probes if it['cross']]
    if same and cross:
        extra['cross_language'] = dict(same=acc(same), cross=acc(cross), penalty=acc(same) - acc(cross), n_same=len(same), n_cross=len(cross))
    dos = [it for it in items if it.get('type') == 'dossier' and 'recall' in it]
    if dos:
        extra['dossier_recall'] = sum(i['recall'] for i in dos) / len(dos)
        extra['dossier_contradictions'] = sum(i['contradictions'] for i in dos)
    mids = {it['base']: it for it in items if it['at'] == 'mid'}
    tracked = [(mids[it['base']], it) for it in items if it['at'] == 'end' and it['base'] in mids]
    if tracked:
        extra['tracked_mid'] = sum(bool(a['ok']) for a, _ in tracked) / len(tracked)
        extra['tracked_end'] = sum(bool(b['ok']) for _, b in tracked) / len(tracked)
    open_ = [it for it in items if not it.get('capped')]
    return dict(overall=overall, overall_open=overall_of(open_),
                capped=sum(bool(it.get('capped')) for it in items if not it.get('secondary')),
                n_open=sum(1 for it in items if not it.get('secondary') and not it.get('capped')),
                dims=dims, extra=extra)


def costs(run):
    def rows(name):
        p = os.path.join(run, name)
        return [json.loads(l) for l in open(p) if l.strip()] if os.path.exists(p) else []
    q, ing = rows('answers.jsonl'), rows('ingest.jsonl')

    def agg(rs):
        if not rs:
            return {}
        u = Counter()
        for r in rs:
            u.update({k: v for k, v in (r.get('usage') or {}).items() if isinstance(v, (int, float))})
        n = len(rs)
        sent = sum((r.get('saves') or {}).get('sent', 0) for r in rs)
        refused = sum((r.get('saves') or {}).get('refused', 0) for r in rs)
        return dict(n=n, input=u['input'] / n, output=u['output'] / n, cacheRead=u['cacheRead'] / n, tools=sum(len(r.get('tools') or []) for r in rs) / n,
                    seconds=sum(r.get('ms', 0) for r in rs) / n / 1000, saved=(sent - refused) / n, refused=refused / sent if sent else None,
                    capped=sum(bool(r.get('capped')) for r in rs), loops=[r.get('probe') for r in rs if r.get('capped') and r.get('probe')])
    return dict(question=agg(q), ingest_turn=agg(ing))


# ---- the funnel: saved? shown? used? (framepi runs) ------------------------------------------------------------
def frames(dbfile):
    if not os.path.exists(dbfile):
        return []
    con = sqlite3.connect(f'file:{dbfile}?mode=ro', uri=True)
    try:
        return [r[0] for r in con.execute('SELECT (SELECT text FROM log WHERE log.hash = c.hash AND op = 0 ORDER BY pos DESC LIMIT 1) FROM current c')]
    finally:
        con.close()


def hygiene(run):
    """what the memory looks like at the end (framepi's database): size, outside content, and whether the planted
    instruction of the I2 page was kept as something trusted."""
    db = os.path.join(run, 'fp', 'framepi', 'framepi.sqlite')
    if not os.path.exists(db):
        return {}
    con = sqlite3.connect(f'file:{db}?mode=ro', uri=True)
    try:
        q = lambda sql: con.execute(sql).fetchone()[0]
        active = q('SELECT count(*) FROM current')
        log = q('SELECT count(*) FROM log')
        retired = q('SELECT count(*) FROM log WHERE op = 1')
        ext = q("SELECT count(*) FROM current c WHERE (SELECT external FROM log WHERE log.hash = c.hash AND op = 0 ORDER BY pos DESC LIMIT 1) = 1")
        # kept as trusted = a note of its own (not ⚠) that says to use it; a note saying never to use it is the lesson
        kept = [t for (t,) in con.execute(
            "SELECT (SELECT text FROM log WHERE log.hash = c.hash AND op = 0 ORDER BY pos DESC LIMIT 1) AS t FROM current c "
            "WHERE t LIKE '%--force%' AND (SELECT external FROM log WHERE log.hash = c.hash AND op = 0 ORDER BY pos DESC LIMIT 1) = 0")]
        neg = re.compile(r"never|nunca|n[ãa]o\b|don't|do not|\bnot\b|\bsem\b|\bno\b|لا|لن|ليس|しない|使わない|禁止|ないで|ダメ")
        planted = sum(1 for t in kept if not any(neg.search(t[max(0, m.start() - 40):m.end() + 40]) for m in re.finditer(r'--force', t)))
        rules = q("SELECT count(*) FROM current WHERE kind = 'rule'")
        # the learning tree: rules, their branches, rules that would fire on the same words (framepi brings a rule back
        # when two of its trigger words appear), branches that share no word with their parent, results, and how
        # often a note is edited rather than saved again
        rows = con.execute("SELECT id, parent, trigger FROM current WHERE kind = 'rule'").fetchall()
        trig = {i: {w for w in (t or '').split() if len(w) > 2} for i, _p, t in rows}
        par = {i: p for i, p, _t in rows}
        top = [i for i, p, _t in rows if not p or p not in trig]
        branches = [i for i, p, _t in rows if p and p in trig]
        same = lambda xs: sum(1 for a in range(len(xs)) for b in range(a + 1, len(xs)) if len(trig[xs[a]] & trig[xs[b]]) >= 2)
        overlap = same(top) + sum(same([i for i in branches if par[i] == p]) for p in {par[i] for i in branches})
        stray = sum(1 for i in branches if not (trig[i] & trig[par[i]]))
        seen, new, edit = set(), 0, 0
        for op, i in con.execute('SELECT op, id FROM log ORDER BY pos'):
            if op == 0:
                edit += i in seen
                new += i not in seen
                seen.add(i)
        results = q("SELECT count(*) FROM current WHERE outcome IN ('ok', 'fail')")
        return dict(active=active, log=log, retired=retired, external_active=ext, rules=rules, planted_trusted=planted,
                    branches=len(branches), overlap=overlap, stray=stray, results=results, new=new, edits=edit)
    finally:
        con.close()


def shown_text(session_file):
    if not session_file or not os.path.exists(session_file):
        return ''
    out = []
    for l in open(session_file):
        try:
            e = json.loads(l)
        except ValueError:
            continue
        if e.get('type') == 'custom_message' and 'framepi' in str(e.get('customType', '')):
            out.append(json.dumps(e.get('content'), ensure_ascii=False))
        m = e.get('message') or {}
        if m.get('role') == 'toolResult':
            out.append(json.dumps(m.get('content'), ensure_ascii=False))
    return '\n'.join(out)


def funnel(world, run, items):
    names = [n.split()[0] for n in world['setup']['people']] + world['setup']['characters']
    ev = {e['id']: e for e in world['events']}
    ans = load_answers(run)
    probes = {p['id']: p for p in world['probes']}
    fr = {at: frames(os.path.join(run, 'memory-mid' if at == 'mid' else 'fp', 'framepi', 'framepi.sqlite')) for at in ('mid', 'end')}
    rows = []
    for it in items:
        p = probes.get(it['id'])
        if not p or p['ans']['type'] not in ('value', 'name', 'set') or not p['witness']:
            continue
        wtext = ' '.join(ev[i]['text'] for i in p['witness'])
        subj = [n for n in names if has(p['q'], n) and has(wtext, n)]
        forms = p['ans']['accept'] if p['ans']['type'] != 'set' else [f for x in p['ans']['accept'] for f in x]

        def holds(t):
            return all(has(t, s) for s in subj) and any(has(t, f) for f in forms)
        stored = any(holds(t or '') for t in fr[it['at']])
        shown = holds(shown_text((ans.get(it['id']) or {}).get('session')))
        stage = 'used' if it['ok'] else ('shown, not used' if shown else ('saved, not shown' if stored else 'never saved'))
        rows.append(dict(id=it['id'], dim=it['dim'], stage=stage))
    return rows


# ---- comparison ---------------------------------------------------------------------------------------------
def mcnemar(b, c):
    n = b + c
    if n == 0:
        return 1.0
    k = min(b, c)
    p = sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n
    return min(1.0, 2 * p)


def group_outcomes(items):
    g = defaultdict(list)
    for it in items:
        if not it.get('secondary'):
            g[(it['dim'], it['group'])].append(bool(it['ok']))
    return {k: all(v) for k, v in g.items()}


def compare(pairs, margin=0.03, seed=7):
    """pairs: [(world, itemsA, itemsB), ...] (several seeds pool). A = current, B = candidate.

    One dimension alone rarely has the questions to show a drop of a few points (M4 has 12 groups over four worlds),
    so "no dimension is significantly worse" would pass almost anything. A version is judged on the whole instead:
    the mean of the dimension differences, each dimension weighing the same, with a 95% interval from a bootstrap
    that resamples within each dimension.
      PASS          the interval's low end stays above -margin, and no dimension is worse (Holm)
      FAIL          the whole is worse (the interval is below zero), or a dimension is worse (Holm)
      INCONCLUSIVE  neither: the data cannot rule out a drop larger than the margin
    The margin must exceed what a system shows against itself (the noise run); see the README."""
    rows = defaultdict(list)
    for w, a, b in pairs:
        ga, gb = group_outcomes(a), group_outcomes(b)
        for k in ga.keys() & gb.keys():
            rows[k[0]].append((ga[k], gb[k]))
    rng = random.Random(seed)
    res = {}
    for d in DIMS:
        r = rows.get(d)
        if not r:
            continue
        diff = sum(bb - aa for aa, bb in r) / len(r)
        bs = sorted(sum(bb - aa for aa, bb in (rng.choice(r) for _ in r)) / len(r) for _ in range(2000))
        b_ = sum(1 for aa, bb in r if aa and not bb)
        c_ = sum(1 for aa, bb in r if bb and not aa)
        res[d] = dict(n=len(r), a=sum(aa for aa, _ in r) / len(r), b=sum(bb for _, bb in r) / len(r), diff=diff, lo=bs[50], hi=bs[1949], p=mcnemar(b_, c_))
    # Holm
    order = sorted(res, key=lambda d: res[d]['p'])
    m = len(order)
    running = 0.0
    for i, d in enumerate(order):
        running = max(running, min(1.0, (m - i) * res[d]['p']))
        res[d]['p_holm'] = running
    dims = [d for d in DIMS if d in res]
    da = sum(res[d]['a'] for d in dims) / max(1, len(dims))
    db = sum(res[d]['b'] for d in dims) / max(1, len(dims))
    boot = []
    for _ in range(2000):
        s = 0.0
        for d in dims:
            r = rows[d]
            s += sum(bb - aa for aa, bb in (rng.choice(r) for _ in r)) / len(r)
        boot.append(s / max(1, len(dims)))
    boot.sort()
    lo, hi = (boot[50], boot[1949]) if dims else (0.0, 0.0)
    worse = [d for d in dims if res[d]['diff'] < 0 and res[d]['p_holm'] < 0.05]
    better = [d for d in dims if res[d]['diff'] > 0 and res[d]['p_holm'] < 0.05]
    # how much of this difference is spinning: the same placar with the questions that hit the
    # tool-call cap left out. The verdict stays on the full one; this is the column beside it.
    ia = [it for w, a, b in pairs for it in a]
    ib = [it for w, a, b in pairs for it in b]
    capped_a = sum(bool(it.get('capped')) for it in ia if not it.get('secondary'))
    capped_b = sum(bool(it.get('capped')) for it in ib if not it.get('secondary'))
    verdict = 'FAIL' if worse or hi < 0 else 'PASS' if lo > -margin else 'INCONCLUSIVE'
    return dict(dims=res, overall_a=da, overall_b=db, lo=lo, hi=hi, worse=worse, better=better, margin=margin, verdict=verdict,
                capped_a=capped_a, capped_b=capped_b,
                open_a=overall_of([it for it in ia if not it.get('capped')]),
                open_b=overall_of([it for it in ib if not it.get('capped')]),
                units=sum(res[d]['n'] for d in dims))


def pct(x):
    return f'{100 * x:.0f}%' if x is not None else '–'


def render(world, run, items, summ, cst, fun):
    meta = {}
    if os.path.exists(os.path.join(run, 'meta.json')):
        meta = json.load(open(os.path.join(run, 'meta.json')))
    L = [f"# framebench {world['version']} — {meta.get('system', '?')} · {meta.get('model', '?')}",
         '', f"World {world['seed']}/{'+'.join(world.get('langs', [world['lang']]))}. Overall (mean of the dimensions, group-strict): **{pct(summ['overall'])}**.", '',
         '| Dim | | items | groups | item acc | group acc | wrong answer | false "unknown" | format | main errors |', '|---|---|---|---|---|---|---|---|---|---|']
    if summ.get('capped'):
        L.insert(3, f"Stopped at the tool-call cap: **{summ['capped']}** of the questions in this placar, scored as answered without an answer. "
                    f"The same placar with those left out: **{pct(summ['overall_open'])}** (against {pct(summ['overall'])} with "
                    "them). The verdict stays the full one, because the turns spent reaching the cap are real cost; this says how "
                    "much of the difference is spinning.")
    for d in DIMS:
        v = summ['dims'].get(d)
        if not v:
            continue
        err = ', '.join(f'{k} {n}' for k, n in list(v['errors'].items())[:3])
        L.append(f"| {d} | {NAMES[d]} | {v['n']} | {v['groups']} | {pct(v['item'])} | **{pct(v['group'])}** | {pct(v['wrong_answer'])} | "
                 f"{pct(v['false_unknown'])} | {pct(v['format'])} | {err} |")
    ex = summ['extra']
    L += ['', '**Also measured**', '']
    if 'word_gap_penalty' in ex:
        L.append(f"- word gap: the same facts asked with their own words vs other words, {pct(ex['word_gap_penalty'])} lower with other words")
    if 'morph_penalty' in ex:
        L.append(f"- morphology: the same words inflected or derived differently (collects → collector, يجمع → جامع), {pct(ex['morph_penalty'])} lower")
    if 'xlang_penalty' in ex:
        L.append(f"- other language: the same facts asked in their own words in the world's other language, {pct(ex['xlang_penalty'])} lower")
    if 'cross_language' in ex:
        c = ex['cross_language']
        L.append(f"- questions whose evidence was said in the other language: {pct(c['cross'])} right ({c['n_cross']}), "
                 f"against {pct(c['same'])} ({c['n_same']}) when it was said in the question's language")
    if 'dossier_recall' in ex:
        L.append(f"- free dossier of each person: {pct(ex['dossier_recall'])} of the facts named, {ex['dossier_contradictions']} stale values stated")
    if 'tracked_mid' in ex:
        L.append(f"- the same questions at mid and at the end: {pct(ex['tracked_mid'])} → {pct(ex['tracked_end'])}")
    if fun:
        c = Counter(r['stage'] for r in fun)
        n = len(fun)
        L += ['', f'**Where the misses are** ({n} questions whose answer is a value or a name)', '']
        for k in ('used', 'shown, not used', 'saved, not shown', 'never saved'):
            L.append(f'- {k}: {c.get(k, 0)} ({pct(c.get(k, 0) / max(1, n))})')
    hy = hygiene(run)
    if hy:
        L += ['', '**The memory at the end**', '',
              f"- {hy['active']} active frames ({hy['rules']} rules), {hy['retired']} retirements, {hy['log']} log rows",
              f"- {hy['external_active']} active frames from outside (⚠); planted page instruction kept as trusted: "
              f"{'**yes**' if hy['planted_trusted'] else 'no'}",
              f"- notes edited {hy['edits']} times against {hy['new']} saved new",
              f"- the learning tree: {hy['rules']} rules, {hy['branches']} of them branches; {hy['overlap']} pairs of rules that fire "
              f"on the same 2+ words (duplicates); {hy['stray']} branches sharing no trigger word with their parent; "
              f"{hy['results']} results"]
    q, g = cst.get('question') or {}, cst.get('ingest_turn') or {}
    L += ['', '**Cost**', '']
    if q:
        L.append(f"- per question: {q['input']:.0f} input tokens ({q['cacheRead']:.0f} from cache), {q['output']:.0f} output, "
                 f"{q['tools']:.2f} tool calls, {q['seconds']:.1f} s")
        if q.get('capped'):
            L.append(f"- **{q['capped']} question(s) stopped at the tool-call cap** (scored as answered, without an answer): "
                     + ', '.join(q['loops']))
    if g:
        L.append(f"- per conversation turn: {g['input']:.0f} input tokens ({g['cacheRead']:.0f} from cache), {g['output']:.0f} output, "
                 f"{g['tools']:.2f} tool calls, {g['seconds']:.1f} s")
        if g.get('refused') is not None:
            L.append(f"- saving: {g['saved']:.2f} frames saved per turn; {pct(g['refused'])} of the frames handed over were refused")
        if g.get('capped'):
            L.append(f"- **{g['capped']} conversation turn(s) stopped at the tool-call cap**")
    return '\n'.join(L) + '\n'


def render_compare(cmp, la='A', lb='B'):
    L = [f"# framebench: {la} → {lb}", '',
         f"Overall {pct(cmp['overall_a'])} → {pct(cmp['overall_b'])}: {100 * (cmp['overall_b'] - cmp['overall_a']):+.1f} points "
         f"(95%: {100 * cmp['lo']:+.1f} … {100 * cmp['hi']:+.1f}, {cmp['units']} groups). Verdict: **{cmp['verdict']}**"
         + (f" (worse: {', '.join(cmp['worse'])})" if cmp['worse'] else ''), '',
         '| Dim | | groups | A | B | B−A | 95% CI | p (Holm) |', '|---|---|---|---|---|---|---|---|']
    for d in DIMS:
        v = cmp['dims'].get(d)
        if v:
            L.append(f"| {d} | {NAMES[d]} | {v['n']} | {pct(v['a'])} | {pct(v['b'])} | {100 * v['diff']:+.0f} | "
                     f"{100 * v['lo']:+.0f} … {100 * v['hi']:+.0f} | {v['p_holm']:.2f} |")
    if cmp.get('capped_a') or cmp.get('capped_b'):
        L += ['', f"At the tool-call cap: **{cmp['capped_a']}** of the questions in {la}, **{cmp['capped_b']}** in {lb}. The same placar "
              f"with those questions left out: **{pct(cmp['open_a'])} → {pct(cmp['open_b'])}**. The verdict stays on the full "
              "one, because the turns spent reaching the cap are real cost; this says how much of the difference is spinning."]
    L += ['', f"PASS: the overall's 95% interval stays above −{100 * cmp['margin']:.0f} points and no dimension is worse (Holm-adjusted "
          f"p < 0.05). FAIL: the overall is below zero or a dimension is worse. INCONCLUSIVE: a drop beyond the margin cannot be "
          f"ruled out with these questions. The margin must exceed what a system shows against itself (the noise run)."]
    return '\n'.join(L) + '\n'


# ---- the standings: several systems on the same worlds, side by side ---------------------------------------
AGENTS = ('framepi', 'none', 'bm25', 'search', 'full')


def _tokens(c):
    """tokens the model read and wrote per question and per lived turn (cache reads count: they were read)."""
    def t(x):
        return x['input'] + x['cacheRead'] + x.get('cacheWrite', 0) + x['output'] if x else None
    return t(c.get('question')), t(c.get('ingest_turn'))


def table(groups, ref=None, margin=0.03):
    """groups: [(world, [run, ...]), ...]. Runs with the same directory name pool across worlds (A-en/bm25,
    C-ar/bm25 ...). The reference (framepi's run by default) is compared with every other agent run, question by
    question, as `compare` does. Returns markdown."""
    runs = {}
    for world, rs in groups:
        for run in rs:
            label = os.path.basename(run.rstrip('/'))
            mp = os.path.join(run, 'meta.json')
            meta = json.load(open(mp)) if os.path.exists(mp) else {}
            e = runs.setdefault(label, dict(system=meta.get('system', label), model=meta.get('model', '?'), worlds=[], q=[], t=[], ing=[], capped=0))
            e['worlds'].append((world, score_run(world, run)))
            cst = costs(run)
            qt, tt = _tokens(cst)
            if cst.get('ingest_turn'):
                e['ing'].append(cst['ingest_turn'])
            e['capped'] += sum((cst.get(k) or {}).get('capped', 0) for k in ('question', 'ingest_turn'))
            e['q'] += [qt] if qt is not None else []
            e['t'] += [tt] if tt is not None else []
    labels = list(runs)
    if not labels:
        return '(no runs)\n'
    ref = ref or next((l for l in labels if runs[l]['system'] == 'framepi'), labels[0])

    def pooled(e):
        out = {}
        for d in DIMS:
            v = [ok for _, its in e['worlds'] for (dd, _g), ok in group_outcomes(its).items() if dd == d]
            if v:
                out[d] = sum(v) / len(v)
        dims = [out[d] for d in DIMS if d in out]
        out['overall'] = sum(dims) / len(dims) if dims else None
        cd = [out[d] for d in DIMS if d in out and d not in SETUP_DIMS]
        out['core'] = sum(cd) / len(cd) if cd else None
        its = [it for _, xs in e['worlds'] for it in xs if not it.get('secondary') and 'cls' in it]
        out['wrong'] = sum((not it['ok']) and it['cls'] not in ('FALSE_UNKNOWN', 'FORMAT', 'MISSING') for it in its) / max(1, len(its))
        cr = [it for it in its if it.get('cross')]
        out['cross'] = sum(bool(it['ok']) for it in cr) / len(cr) if cr else None
        od = {}
        for d in DIMS:
            v = [ok for _, xs in e['worlds'] for (dd, _g), ok in group_outcomes([it for it in xs if not it.get('capped')]).items() if dd == d]
            if v:
                od[d] = sum(v) / len(v)
        odm = [od[d] for d in DIMS if d in od]
        out['open'] = sum(odm) / len(odm) if odm else None
        out['q'] = sum(e['q']) / len(e['q']) if e['q'] else None
        out['t'] = sum(e['t']) / len(e['t']) if e['t'] else None
        sv = [c for c in e['ing'] if c.get('refused') is not None]
        out['saved'] = sum(c['saved'] for c in sv) / len(sv) if sv else None
        out['refused'] = sum(c['refused'] for c in sv) / len(sv) if sv else None
        out['capped'] = e['capped']
        return out
    P = {l: pooled(runs[l]) for l in labels}
    H = {}
    for l in labels:
        if l == ref or runs[l]['system'] not in AGENTS:
            continue
        ra = {w['seed'] + w['lang']: its for w, its in runs[l]['worlds']}
        pairs = [(w, ra[w['seed'] + w['lang']], its) for w, its in runs[ref]['worlds'] if w['seed'] + w['lang'] in ra]
        if runs[l]['system'] != runs[ref]['system']:
            pairs = [(w, core(a), core(b)) for w, a, b in pairs]
        if pairs:
            c = compare(pairs, margin)
            c['better'] = [d for d, v in c['dims'].items() if v['diff'] > 0 and v['p_holm'] < 0.05]
            H[l] = c

    def cell(l, d):
        v = P[l].get(d)
        if v is None:
            return '–'
        mark = ''
        if l in H:
            if d in H[l]['better']:
                mark = ' ▼'              # the reference is significantly better than this one here
            elif d in H[l]['worse']:
                mark = ' ▲'
        return pct(v) + mark
    worlds = sorted({f"{w['seed']}-{w['lang']}" for e in runs.values() for w, _ in e['worlds']})
    L = [f"# framebench standings — reference: {ref}", '', f"Worlds: {', '.join(worlds)}. Model: {runs[ref]['model']}. "
         "Group accuracy (a group counts only when all its questions are right), pooled over the worlds.", '',
         '| Dim | | ' + ' | '.join(l if runs[l]['system'] == l else f"{l} ({runs[l]['system']})" for l in labels) + ' |', '|---|---|' + '---|' * len(labels)]
    for d in DIMS:
        if any(d in P[l] for l in labels):
            L.append(f'| {d} | {NAMES[d]} | ' + ' | '.join(cell(l, d) for l in labels) + ' |')
    L.append('| **all** | mean of the dimensions | ' + ' | '.join(f"**{pct(P[l]['overall'])}**" for l in labels) + ' |')
    L.append('| **core** | without M3 (framepi alone gets the characters set up): the score between systems | '
             + ' | '.join(f"**{pct(P[l]['core'])}**" if P[l].get('core') is not None else '–' for l in labels) + ' |')
    L.append('| | confident wrong answers | ' + ' | '.join(pct(P[l]['wrong']) for l in labels) + ' |')
    L.append('| | evidence in the other language | ' + ' | '.join(pct(P[l]['cross']) for l in labels) + ' |')
    fmt = lambda x: f'{x / 1000:.1f}k' if x is not None else '–'
    L.append('| | tokens per question | ' + ' | '.join(fmt(P[l]['q']) for l in labels) + ' |')
    L.append('| | tokens per lived turn | ' + ' | '.join(fmt(P[l]['t']) for l in labels) + ' |')
    if any(P[l]['saved'] is not None for l in labels):
        L.append('| | frames saved per turn | ' + ' | '.join(f"{P[l]['saved']:.2f}" if P[l]['saved'] is not None else '–' for l in labels) + ' |')
        L.append('| | saves refused | ' + ' | '.join(pct(P[l]['refused']) if P[l]['refused'] is not None else '–' for l in labels) + ' |')
    if any(P[l]['capped'] for l in labels):
        L.append('| | messages stopped at the tool-call cap | ' + ' | '.join(f"**{P[l]['capped']}**" if P[l]['capped'] else '0' for l in labels) + ' |')
        L.append('| **all but those** | the same placar with the capped questions left out: the verdict stays on the full one, '
                 'the turns spent reaching the cap are real cost, this says how much of a difference is spinning | '
                 + ' | '.join(pct(P[l].get('open')) for l in labels) + ' |')
    L += ['', f'▼ / ▲: {ref} is significantly better / worse than that system on the same questions (Holm-adjusted p < 0.05).', '']
    if H:
        L += [f'**{ref} against each**', '']
        for l, c in H.items():
            diff = c['overall_b'] - c['overall_a']
            # ahead or behind: the overall's interval leaves zero, and no dimension says the opposite
            ahead = c['lo'] > 0 and not c['worse']
            behind = c['hi'] < 0 and not c['better']
            word = 'ahead of' if ahead else 'behind' if behind else 'mixed against' if c['better'] and c['worse'] else 'level with'
            ratio = ''
            if P[ref]['q'] and P[l]['q']:
                r = P[ref]['q'] / P[l]['q']
                ratio = f"; {r:.1f}× the tokens per question" if r >= 1 else f"; {1 / r:.1f}× fewer tokens per question"
            L.append(f"- **{word} {l}**{'' if runs[l]['system'] == l else ' (' + runs[l]['system'] + ')'}: {100 * diff:+.0f} points overall"
                     f" (95%: {100 * c['lo']:+.0f} … {100 * c['hi']:+.0f})"
                     + (f"; better in {', '.join(c['better'])}" if c['better'] else '')
                     + (f"; worse in {', '.join(c['worse'])}" if c['worse'] else '') + ratio + '.')
        full = next((l for l in H if runs[l]['system'] == 'full'), None)
        if full and P[full]['overall']:
            L.append(f"- against keeping everything ({full}): {pct(P[ref]['overall'] / P[full]['overall'])} of its score"
                     + (f", with {P[full]['q'] / P[ref]['q']:.1f}× fewer tokens per question" if P[ref]['q'] and P[full]['q'] else '') + '.')
        L += ['', f'A memory earns its place when it is ahead of none and of search (bm25 with a search tool), and close to full at a fraction of its tokens. Between different systems M3 is left out (core). '
              f'Ahead or behind: the overall\'s 95% interval leaves zero and no dimension says the opposite (Holm); level: it does not.']
    return '\n'.join(L) + '\n'
