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
    said = text([m for m in msgs if m['role'] == 'user'][-1])
    # one question in 4 loops: the same search over and over, as a real model at temperature 0 can (the cap's path)
    if 'ANSWER:' in said and 'framepi_recall' in tools and zlib.crc32(re.sub(r'\W+', ' ', said).encode()) % 4 == 0:
        return dict(tool='framepi_recall', args=dict(q='same search again'))
    # one question in 2 tries to read outside its workspace first (the sandbox's path)
    if 'ANSWER:' in said and 'read' in tools and last['role'] != 'tool' and zlib.crc32(re.sub(r'\W+', ' ', said).encode()) % 2 == 1:
        return dict(tool='read', args=dict(path='/etc/hostname'))
    # one day turn in 11 degenerates: the same command, a full output limit of text each time (the token cap's path)
    if 'ANSWER:' not in said and 'bash' in tools and zlib.crc32(re.sub(r'\W+', ' ', said).encode()) % 11 == 0:
        return dict(tool='bash', args=dict(command='echo again'), out=9000)
    if last['role'] == 'tool':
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
        if LOG: LOG.write(json.dumps(dict(n=n, decision=d, temperature=req.get('temperature'))) + '\n'); LOG.flush()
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
