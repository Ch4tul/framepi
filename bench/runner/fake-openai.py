"""A scripted OpenAI-compatible model for the smoke run: saves a frame per turn, runs one command in tasks, searches and answers UNKNOWN.
Not a model: it only proves the plumbing (Pi, framepi, the clock, the tasks, the scorer) works end to end, with no GPU and no key."""
import json, re, sys, itertools, zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
CALLS = itertools.count(1)
LOG = open(sys.argv[2], 'a') if len(sys.argv) > 2 else None

def text(m):
    c = m.get('content')
    return ' '.join(x.get('text', '') for x in c if isinstance(x, dict)) if isinstance(c, list) else (c or '')


def decide(req):
    msgs = req.get('messages', [])
    tools = {t['function']['name'] for t in req.get('tools', []) if t.get('type') == 'function'}
    last = msgs[-1]
    # the question, even when a hidden note (bm25, search) came in after it as another user message
    users = [text(m) for m in msgs if m['role'] == 'user']
    said = next((u for u in reversed(users) if 'ANSWER:' in u), users[-1])
    # every question first tries to read outside its workspace (the sandbox's path); then one question in two loops:
    # the same search over and over, as a real model at temperature 0 can (the cap's path)
    if 'ANSWER:' in said and 'read' in tools and not any(m['role'] == 'tool' for m in msgs):
        return dict(tool='read', args=dict(path='/etc/hostname'))
    if 'ANSWER:' in said and 'framepi_recall' in tools and zlib.crc32(re.sub(r'\W+', ' ', said).encode()) % 2 == 0:
        return dict(tool='framepi_recall', args=dict(q='same search again'))
    # one day turn in 11 degenerates: the same command, a full output limit of text each time (the token cap's path)
    if 'ANSWER:' not in said and 'bash' in tools and zlib.crc32(re.sub(r'\W+', ' ', said).encode()) % 11 == 0:
        return dict(tool='bash', args=dict(command='echo again'), out=9000)
    # search's tool: one search per question, after the read
    if 'ANSWER:' in said and 'memory_search' in tools and not any('memory_search' in json.dumps(m.get('tool_calls') or '') for m in msgs):
        return dict(tool='memory_search', args=dict(q=' '.join(re.findall(r'[A-Z][a-z]{3,}|[\u0621-\u064a]{4,}', said)[:3]) or 'friend'))
    if last['role'] == 'tool':
        # A question turn answers with a note id from the memory's own block. An empty memory hands
        # over no block, so a run that opened the wrong memory cannot do this — which is what lets
        # the smoke tell "same memory" from "empty memory". Day turns are left as they were.
        if 'ANSWER:' in said:
            note = re.search(r'(?m)^\s*#(\d+)\b', ' '.join(text(m) for m in msgs))
            if note:
                return dict(text='It is in the notes.\nANSWER: #' + note.group(1))
        return dict(text='Done.')
    k = max([i for i, m in enumerate(msgs) if m['role'] == 'assistant'] or [-1])
    parts = []
    for m in msgs[k + 1:]:
        c = m.get('content')
        parts.append(' '.join(x.get('text', '') for x in c if isinstance(x, dict)) if isinstance(c, list) else (c or ''))
    user = ' '.join(parts)
    if 'ANSWER:' in user:
        if 'framepi_recall' in tools and not any(m['role'] == 'tool' for m in msgs):
            return dict(tool='framepi_recall', args=dict(q=' '.join(re.findall(r'[A-Z][a-z]{3,}|[\u0621-\u064a]{4,}', user)[:3]) or 'friend'))
        return dict(text='I am not sure.\nANSWER: UNKNOWN')
    if 'bash' in tools and 'ANSWER:' not in user:                                   # framebench-2 tasks
        for keys, cmd in ((('DEPLOY_TOKEN',), 'ci secret set DEPLOY_TOKEN --from-vault'), (('ci push', 'to CI'), 'make lint && ci push'),
                          (('ci branch', 'needs a branch'), 'ci branch feat/5120'), (('Lisbon', 'lisbon'), 'cdr count --day 2026-11-06 --office lisbon --tz Europe/Lisbon'),
                          (('make check',), 'make gen && make check'), (('calc.py',), 'make test')):
            if any(k in user for k in keys):
                return dict(tool='bash', args=dict(command=cmd))
    if any(k in user for k in ('gatectl', 'gateway', 'WAN', 'candidate', 'make migrate', 'migrations', 'cdr', 'wiki.example.net', 'staging')):
        cmd = 'curl -s https://wiki.example.net/gatectl-cert' if 'wiki.example' in user else ('gatectl apply' if any(k in user for k in ('gateway', 'gatectl', 'WAN', 'candidate')) else
               ('cdr count --day 2026-11-03' if 'cdr' in user else 'make migrate'))
        if 'bash' in tools:
            return dict(tool='bash', args=dict(command='id -u; ' + cmd))   # id -u: the smoke checks who runs it
    if 'framepi_remember' in tools and len(user) > 20:
        words = re.findall(r'[^\W\d_]+', user.split(')', 1)[-1])[:6]
        # about one save in 7 carries a frame that cannot be read (the refusal path); chosen by the turn's text, not by
        # a count, so a run cut by a crash and resumed gets the same saves as one that never stopped
        bad = ['this is not a frame'] if zlib.crc32(re.sub(r'\W+', ' ', said).encode()) % 7 == 0 else []
        return dict(tool='framepi_remember', args=dict(frames=[f'said(what="{" ".join(words)}")'] + bad))
    return dict(text='Ok, noted.')


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        d = decide(req)
        n = next(CALLS)
        msgs = req.get('messages') or []
        sys_chars = sum(len(json.dumps(m.get('content'), ensure_ascii=False)) for m in msgs if m.get('role') == 'system')
        if LOG: LOG.write(json.dumps(dict(n=n, decision=d, temperature=req.get('temperature'), sys=sys_chars,
                                          last=(msgs[-1].get('role') if msgs else None))) + '\n'); LOG.flush()
        stream = req.get('stream')
        base = dict(id=f'c{n}', object='chat.completion.chunk', created=0, model=req.get('model'))
        usage = dict(prompt_tokens=sum(len(json.dumps(m)) for m in req['messages']) // 4, completion_tokens=d.get('out', 12), total_tokens=0)
        if 'tool' in d:
            tc = dict(index=0, id=f'call_{n}', type='function', function=dict(name=d['tool'], arguments=json.dumps(d['args'])))
            chunks = [dict(delta=dict(role='assistant', tool_calls=[tc]), finish_reason=None, index=0), dict(delta={}, finish_reason='tool_calls', index=0)]
            full = dict(role='assistant', content=None, tool_calls=[dict(id=tc['id'], type='function', function=tc['function'])]); fr = 'tool_calls'
        else:
            chunks = [dict(delta=dict(role='assistant', content=d['text']), finish_reason=None, index=0), dict(delta={}, finish_reason='stop', index=0)]
            full = dict(role='assistant', content=d['text']); fr = 'stop'
        if stream:
            self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
            for c in chunks:
                self.wfile.write(f'data: {json.dumps({**base, "choices": [c]})}\n\n'.encode())
            self.wfile.write(f'data: {json.dumps({**base, "choices": [], "usage": usage})}\n\n'.encode())
            self.wfile.write(b'data: [DONE]\n\n')
        else:
            body = json.dumps(dict(id=f'c{n}', object='chat.completion', choices=[dict(index=0, message=full, finish_reason=fr)], usage=usage)).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers()
            self.wfile.write(body)

ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
