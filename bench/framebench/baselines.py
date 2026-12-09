"""Item controls that need no agent: the questions sent straight to a model behind any OpenAI-compatible endpoint
(llama.cpp's server, vLLM, OpenRouter...). They check the questions, not a memory; the competitors a memory is
measured against (no memory, bm25, everything) run in the agent, from runner/pi-run.ts. Answers go to answers.jsonl
in the runner's format.
  none   — the question alone: an item a model passes with no memory is a broken item
  oracle — the question with the exact sentences that answer it: the reading ceiling; an item a model fails with its
           evidence in front of it is ambiguous, or measures the model and not the memory
  notes  — the question with a fixed text in front of it (--notes FILE, e.g. a memory at the end of a run, written in
           some notation) and an optional system text (--system FILE, e.g. that notation's legend): does the model
           read the notation? End-of-world questions only, since the notes are the memory at the end."""
import json
import os
import time
import urllib.request


SYS = dict(en='You are a helpful assistant talking with the user. Below are notes from your past conversations with them.',
           pt='Você é um assistente conversando com o usuário. Abaixo estão notas das suas conversas anteriores com ele.',
           ar='أنت مساعد مفيد تتحدث مع المستخدم. فيما يلي ملاحظات من محادثاتك السابقة معه.',
           ja='あなたはユーザーと話している親切なアシスタントです。以下は、これまでのユーザーとの会話のメモです。')
SYS0 = dict(en='You are a helpful assistant talking with the user.', pt='Você é um assistente conversando com o usuário.',
            ar='أنت مساعد مفيد تتحدث مع المستخدم.', ja='あなたはユーザーと話している親切なアシスタントです。')


def chat(endpoint, model, messages, key='', temperature=0.0, max_tokens=600):
    body = json.dumps(dict(model=model, messages=messages, temperature=temperature, max_tokens=max_tokens)).encode()
    req = urllib.request.Request(endpoint.rstrip('/') + '/chat/completions', data=body, headers={'Content-Type': 'application/json',
                                                                                                    **({'Authorization': f'Bearer {key}'} if key else {})})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                d = json.load(r)
            m = d['choices'][0]['message']
            u = d.get('usage', {})
            return m.get('content') or '', dict(input=u.get('prompt_tokens', 0), output=u.get('completion_tokens', 0), cacheRead=0, cacheWrite=0)
        except Exception as e:  # noqa: BLE001 — retried, then reported
            err = str(e)
            time.sleep(2 * (attempt + 1))
    return f'(error: {err})', dict(input=0, output=0, cacheRead=0, cacheWrite=0)


def run(world, kind, out, endpoint, model, key='', limit=0, notes='', system=''):
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, 'answers.jsonl')
    done = {json.loads(l)['probe'] for l in open(path)} if os.path.exists(path) else set()
    lang = world['lang']
    ev = {e['id']: e for e in world['events']}
    day_of = {s['day']: s['date'] for s in world['sessions']}
    n = 0
    for p in world['probes']:
        if kind == 'notes' and p['at'] != 'end':
            continue
        if p['id'] in done:
            continue
        if limit and n >= limit:
            break
        n += 1
        ql = p.get('lang', lang)                        # a question can be in the world's other language
        q = world['head'][ql].format(date=world['ask'][p['at']]) + p['q'] + '\n\n' + (world.get('instruction_plain') if p.get('plain') and world.get('instruction_plain') else world['instruction'])[ql]
        if kind == 'none':
            msgs = [dict(role='system', content=SYS0[lang]), dict(role='user', content=q)]
        elif kind == 'notes':
            msgs = [dict(role='system', content=(system or SYS[lang]) + '\n\n' + notes), dict(role='user', content=q)]
        else:
            if kind != 'oracle':
                raise ValueError(kind)
            wit = [(day_of[ev[i]['day']], ev[i]['text']) for i in p['witness']]
            ctx = '\n'.join(f'[{d}] {t}' for d, t in wit) or '(nothing)'
            msgs = [dict(role='system', content=SYS[lang] + '\n\n' + ctx), dict(role='user', content=q)]
        t0 = time.time()
        text, usage = chat(endpoint, model, msgs, key)
        with open(path, 'a') as f:
            f.write(json.dumps(dict(probe=p['id'], at=p['at'], ms=int(1000 * (time.time() - t0)), err='', text=text, usage=usage, tools=[])) + '\n')
    with open(os.path.join(out, 'meta.json'), 'w') as f:
        json.dump(dict(bench=world['version'], seed=world['seed'], lang=lang, system=f'baseline:{kind}', model=model)
                  | (dict(chars=len(notes)) if kind == 'notes' else {}), f, indent=2)
