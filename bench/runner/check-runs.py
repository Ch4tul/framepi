"""How each run in RUNS/<world>/<system>/ stands: after a crash, or to watch a calibration.
  python3 bench/runner/check-runs.py runs         one line per run: where it is, how fast, whether the model reasoned
  python3 bench/runner/check-runs.py runs --fix   also deletes the runs that cannot resume (a day cut by a crash before
                                                  the runner kept each day's start, a cut progress.json, or made before the
                                                  agent's sandbox): they start over, with their sandbox;
                                                  and drops the answers given before the tool-call cap existed that went past
                                                  it, so they are asked again under it
The runner itself drops a line a crash cut in half, and lives a cut day again from its start."""
import glob, json, os, re, shutil, statistics, sys

THINKING = re.compile(r'"type":\s*"thinking"')


def lines(f):
    good, bad = [], 0
    if os.path.exists(f):
        for l in open(f, encoding='utf-8', errors='replace'):
            if l.strip():
                try:
                    good.append(json.loads(l))
                except ValueError:
                    bad += 1
    return good, bad


def alive(d):
    """the run's runner is running now (its pid file names a live pi-run.ts)"""
    try:
        pid = int(open(d + 'running.pid').read())
        return 'pi-run' in open(f'/proc/{pid}/cmdline', 'rb').read().decode(errors='replace')
    except (OSError, ValueError):
        return False


def state(d, ingest):
    try:
        st = json.load(open(d + 'progress.json'))
    except FileNotFoundError:
        st = {'day': 0, 'mid': False, 'end': False}
    except ValueError:
        return None, 'progress.json cut: cannot resume'
    try:
        system = json.load(open(d + 'meta.json')).get('system', '')
    except (OSError, ValueError):
        system = ''
    if system.startswith('baseline:'):                 # the controls ask the model directly: no agent, no sandbox
        return st, 'finished (control, no agent)' if os.path.exists(d + 'meta.json') else 'control, asking'
    if not os.path.exists(d + 'sandbox.json') and (ingest or os.path.exists(d + 'answers.jsonl')):
        return None, "made before the agent had a sandbox (it could read the run's records): cannot resume"
    if st.get('end'):
        return st, 'finished'
    try:
        kept = json.load(open(d + 'daystart.json'))['day']
    except (OSError, ValueError, KeyError):
        kept = None
    if alive(d):
        return st, f"running: day {st['day']}" + (', mid questions asked' if st.get('mid') else '')
    if any(r.get('day', -1) >= st['day'] for r in ingest):
        if kept == st['day']:
            return st, f"day {st['day']} cut: will be lived again from its start"
        return None, f"day {st['day']} cut before the runner kept each day's start: cannot resume"
    return st, f"{st['day']} days lived" + (', mid questions asked' if st.get('mid') else '')


def cap(d):
    try:
        return json.load(open(d + 'meta.json'))['cap']['question']
    except (OSError, ValueError, KeyError, TypeError):
        return 24


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    root, fix = (args[0] if args else 'runs'), '--fix' in sys.argv
    for d in sorted(glob.glob(os.path.join(root, '*', '*', ''))):
        ingest, bi = lines(d + 'ingest.jsonl')
        answers, ba = lines(d + 'answers.jsonl')
        st, where = state(d, ingest)
        recs = ingest + answers
        secs = sum(r.get('ms', 0) for r in recs) / 1000
        out = [(r.get('usage') or {}).get('output', 0) for r in answers]
        over = [a for a in answers if 'capped' not in a and len(a.get('tools') or []) > cap(d)]
        written = max([(r.get('usage') or {}).get('output', 0) for r in recs] or [0])
        calls = sorted(len(a.get('tools') or []) for a in answers if a.get('ms', 0) < 120_000)
        sessions = glob.glob(d + 'sessions/**/*.jsonl', recursive=True) + glob.glob(d + 'qsessions/**/*.jsonl', recursive=True)
        reasoned = sum(1 for s in sessions if THINKING.search(open(s, encoding='utf-8', errors='replace').read()))
        print(f"{os.path.relpath(d, root):22} {where}")
        print(f"{'':22} turns={len(ingest)} answers={len(answers)} cut_lines={bi + ba}"
              f" tokens_per_answer={statistics.median(out) if out else 0:.0f}"
              f" tok/s={sum((r.get('usage') or {}).get('output', 0) for r in recs) / max(secs, 1):.1f}"
              f" sessions_with_reasoning={reasoned}/{len(sessions)}")
        if answers:
            print(f"{'':22} tool calls per answer (answers under 2 min): max={calls[-1] if calls else 0}"
                  f" | answers capped={sum(1 for a in answers if a.get('capped'))}"
                  f" | most written in one message={written}"
                  f" | answers past the cap of {cap(d)} given before it existed={len(over)}"
                  + (f" ({', '.join(a['probe'] for a in over)})" if over else ''))
        if st is None and fix:
            try:
                sb = json.load(open(d + 'sandbox.json'))['dir']
            except (OSError, ValueError, KeyError):
                sb = '/srv/framebench/' + '-'.join(os.path.normpath(d).split(os.sep)[-2:])
            shutil.rmtree(d)
            shutil.rmtree(sb, ignore_errors=True)
            print(f"{'':22} DELETED: it starts over on the next launch")
        elif over and fix:
            keep = [a for a in answers if a not in over]
            with open(d + 'answers.jsonl', 'w', encoding='utf-8') as f:
                f.writelines(json.dumps(a, ensure_ascii=False) + '\n' for a in keep)
            if st is not None:
                for at in {a['probe'].rsplit('@', 1)[-1] for a in over}:
                    st[at] = False                     # the runner asks the missing questions of that point again
                json.dump(st, open(d + 'progress.json', 'w'))
            print(f"{'':22} {len(over)} answer(s) dropped: asked again under the cap on the next launch")


if __name__ == '__main__':
    main()
