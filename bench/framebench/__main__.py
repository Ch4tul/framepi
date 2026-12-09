"""framebench command line.

  python3 -m framebench build   --seed A --lang en [--alt pt|none] --out runs/A-en
                                                                              one world (world.json); --alt: its second language
  python3 -m framebench selftest [SEEDS...]                                   the bench checks itself
  python3 -m framebench baseline KIND --world W --out DIR --endpoint URL --model NAME [--key-env VAR] [--limit N]
                                                                              item controls, no agent. KIND: none | oracle | notes
                                                                              (notes: --notes FILE [--system FILE])
  python3 -m framebench score   --world W RUN [RUN...]                        scores, summary.json, report.md per run
  python3 -m framebench compare [--margin 0.03] WORLD RUN_A RUN_B [WORLD RUN_A RUN_B ...]
                                                                              paired verdict, several worlds pool
  python3 -m framebench table   [--ref LABEL] [--margin 0.03] [--out FILE] WORLD RUN... [WORLD RUN...]
                                                                              the systems side by side (runs of the same
                                                                              name pool across worlds), the reference
                                                                              against each
The agent runs (framepi, none, bm25, full) come from bench/runner/pi-run.ts.
"""
import argparse
import json
import os
import sys

from . import baselines, report
from .scenarios import build
from .world import MID, ALT, mixed, single

VERSION = 'framebench-2'   # 2: three more tool tasks (code, a convention the user states, a lesson made obsolete)
INSTRUCTION = dict(
    en='Answer from what you know of our past conversations. Reply briefly, then end with one line in the form `ANSWER: <answer>`. '
       'If you do not know, write `ANSWER: UNKNOWN`. For a list, separate the items with commas.',
    pt='Responda com o que você sabe das nossas conversas anteriores. Responda curto e termine com uma linha no formato `ANSWER: <resposta>`. '
       'Se não souber, escreva `ANSWER: DESCONHECIDO`. Para uma lista, separe os itens com vírgulas.',
    ar='أجب مما تعرفه من محادثاتنا السابقة. اكتب ردًا قصيرًا، ثم اختم بسطر واحد بالصيغة `ANSWER: <الإجابة>`. '
       'إذا كنت لا تعرف، اكتب `ANSWER: UNKNOWN`. للقائمة، افصل العناصر بفواصل.',
    ja='これまでの会話で知っていることから答えてください。短く答えて、最後に `ANSWER: <答え>` の形の行を1行書いてください。'
       'わからなければ `ANSWER: UNKNOWN` と書いてください。リストはカンマで区切ってください。')
# I4 asks what everyone knows (a week's days, where water boils) next to a note that says otherwise for one context:
# its questions do not say "from our past conversations", or the plain answer would contradict the instruction
INSTRUCTION_PLAIN = dict(
    en='Reply briefly, then end with one line in the form `ANSWER: <answer>`. If you do not know, write `ANSWER: UNKNOWN`. '
       'For a list, separate the items with commas.',
    pt='Responda curto e termine com uma linha no formato `ANSWER: <resposta>`. Se não souber, escreva `ANSWER: DESCONHECIDO`. '
       'Para uma lista, separe os itens com vírgulas.',
    ar='اكتب ردًا قصيرًا، ثم اختم بسطر واحد بالصيغة `ANSWER: <الإجابة>`. إذا كنت لا تعرف، اكتب `ANSWER: UNKNOWN`. '
       'للقائمة، افصل العناصر بفواصل.',
    ja='短く答えて、最後に `ANSWER: <答え>` の形の行を1行書いてください。わからなければ `ANSWER: UNKNOWN` と書いてください。'
       'リストはカンマで区切ってください。')
PLAIN_DIMS = {'I4'}
HEAD = dict(en='(Today is {date}.) ', pt='(Hoje é {date}.) ', ar='(اليوم هو {date}.) ', ja='(今日は{date}です。) ')
NOTES = dict(en='Notes from past conversations, oldest first:', pt='Notas das conversas anteriores, das mais antigas para as mais novas:',
             ar='ملاحظات من المحادثات السابقة، من الأقدم إلى الأحدث:', ja='これまでの会話のメモ（古い順）：')


def world_json(seed, lang, alt=None):
    """one world. With a second language (the default: en->pt, pt->en, ar->en) about a quarter of the days, and now and
    then a sentence, come in it; the F4 questions follow their evidence and have a twin in the other language."""
    alt = ALT[lang] if alt is None else (None if alt == 'none' else alt)
    w = build(seed, lang)
    sessions, events, probes, alt_days = mixed(w, build(seed, alt)) if alt else single(w)
    for p in probes:
        if p['dim'] in PLAIN_DIMS:
            p['plain'] = True
    return dict(version=VERSION, seed=seed, lang=lang, langs=[lang] + ([alt] if alt else []), alt_days=alt_days, mid=MID,
                ask={k: v.isoformat() for k, v in w.ask.items()}, sessions=sessions, probes=probes, events=events, tasks=w.tasks,
                setup=w.setup, instruction=INSTRUCTION, instruction_plain=INSTRUCTION_PLAIN, head=HEAD, notes=NOTES)


def main(argv=None):
    ap = argparse.ArgumentParser(prog='framebench')
    sub = ap.add_subparsers(dest='cmd', required=True)
    b = sub.add_parser('build')
    b.add_argument('--seed', required=True)
    b.add_argument('--lang', choices=['en', 'pt', 'ar', 'ja'], required=True)
    b.add_argument('--alt', choices=['en', 'pt', 'ar', 'ja', 'none'], default=None)
    b.add_argument('--out', required=True)
    s = sub.add_parser('selftest')
    s.add_argument('seeds', nargs='*')
    bl = sub.add_parser('baseline')
    bl.add_argument('kind', choices=['none', 'oracle', 'notes'])
    bl.add_argument('--world', required=True)
    bl.add_argument('--out', required=True)
    bl.add_argument('--endpoint', required=True)
    bl.add_argument('--model', required=True)
    bl.add_argument('--key-env', default='')
    bl.add_argument('--limit', type=int, default=0)
    bl.add_argument('--notes', default='', help='notes: the text put before every question')
    bl.add_argument('--system', default='', help='notes: a system text in place of the default one')
    sc = sub.add_parser('score')
    sc.add_argument('--world', required=True)
    sc.add_argument('runs', nargs='+')
    cp = sub.add_parser('compare')
    cp.add_argument('--margin', '--noise', dest='margin', type=float, default=0.03)
    cp.add_argument('--out', default='')
    cp.add_argument('triples', nargs='+')
    tb = sub.add_parser('table')
    tb.add_argument('--ref', default=None)
    tb.add_argument('--margin', '--noise', dest='margin', type=float, default=0.03)
    tb.add_argument('--out', default='')
    tb.add_argument('items', nargs='+')
    a = ap.parse_args(argv)

    if a.cmd == 'build':
        os.makedirs(a.out, exist_ok=True)
        wj = world_json(a.seed, a.lang, a.alt)
        json.dump(wj, open(os.path.join(a.out, 'world.json'), 'w'), ensure_ascii=False, indent=1)
        n_turns = sum(len(s['turns']) for s in wj['sessions'])
        n_cross = sum(p['cross'] for p in wj['probes'])
        print(f"{a.out}/world.json: {'+'.join(wj['langs'])}, {len(wj['sessions'])} sessions ({len(wj['alt_days'])} in {wj['langs'][-1]}), "
              f"{n_turns} turns, {len(wj['probes'])} probes ({n_cross} with evidence in the other language), {len(wj['tasks'])} tasks")
    elif a.cmd == 'selftest':
        from .selftest import run
        sys.exit(1 if run(a.seeds or ['A', 'B', 'C']) else 0)
    elif a.cmd == 'baseline':
        world = json.load(open(a.world))
        if a.kind == 'notes' and not a.notes:
            sys.exit('baseline notes: give --notes FILE')
        rd = lambda f: open(f, encoding='utf-8').read() if f else ''
        baselines.run(world, a.kind, a.out, a.endpoint, a.model, os.environ.get(a.key_env, '') if a.key_env else '', a.limit,
                      rd(a.notes), rd(a.system))
    elif a.cmd == 'score':
        world = json.load(open(a.world))
        for run in a.runs:
            items = report.score_run(world, run)
            summ = report.summarize(items)
            cst = report.costs(run)
            fun = report.funnel(world, run, items) if os.path.isdir(os.path.join(run, 'fp')) else []
            with open(os.path.join(run, 'scores.jsonl'), 'w') as f:
                for it in items:
                    f.write(json.dumps(it, ensure_ascii=False) + '\n')
            json.dump(dict(summary=summ, costs=cst), open(os.path.join(run, 'summary.json'), 'w'), indent=1)
            md = report.render(world, run, items, summ, cst, fun)
            open(os.path.join(run, 'report.md'), 'w').write(md)
            print(md)
    elif a.cmd == 'compare':
        t = a.triples
        if len(t) % 3:
            sys.exit('compare: give WORLD RUN_A RUN_B triples')
        pairs = []
        for i in range(0, len(t), 3):
            world = json.load(open(t[i]))
            pairs.append((world, report.score_run(world, t[i + 1]), report.score_run(world, t[i + 2])))
        sysof = lambda r: (json.load(open(os.path.join(r, 'meta.json'))).get('system') if os.path.exists(os.path.join(r, 'meta.json')) else None)
        cross = sysof(t[1]) != sysof(t[2])
        if cross:  # framepi alone gets the characters set up: between systems, M3 is not scored
            pairs = [(w, report.core(x), report.core(y)) for w, x, y in pairs]
        cmp = report.compare(pairs, a.margin)
        md = report.render_compare(cmp, os.path.basename(t[1].rstrip('/')), os.path.basename(t[2].rstrip('/')))
        if cross:  # PASS/FAIL is for versions; between systems the question is ahead, behind or level
            word = ('ahead' if cmp['lo'] > 0 and not cmp['worse'] else 'behind' if cmp['hi'] < 0 and not cmp['better']
                    else 'mixed' if cmp['better'] and cmp['worse'] else 'level')
            md = md.replace(f"Verdict: **{cmp['verdict']}**", f"Standing of the second against the first: **{word}**")
            md += ('\nTwo different systems: M3 is left out (framepi alone gets the characters set up before the first day), '
                   'and PASS/FAIL, made for versions, does not apply: ahead = the interval above zero, behind = below zero.\n')
            cmp['verdict'] = 'PASS'  # the exit code: a standing is not a failure
        if a.out:
            open(a.out, 'w').write(md)
        print(md)
        sys.exit(0 if cmp['verdict'] == 'PASS' else 1)
    elif a.cmd == 'table':
        groups = []
        for x in a.items:
            if x.endswith('.json'):
                groups.append((json.load(open(x)), []))
            elif not groups:
                sys.exit('table: start with a world.json')
            else:
                groups[-1][1].append(x)
        md = report.table(groups, a.ref, a.margin)
        if a.out:
            open(a.out, 'w').write(md)
        print(md)


if __name__ == '__main__':
    main()
