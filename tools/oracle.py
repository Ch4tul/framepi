#!/usr/bin/env python3
"""Regenerate test/fixtures/language-golden.json from reference/ref104.py.

The fixtures are what lets the TypeScript tests run without Python installed: the
reference's exact outputs are frozen here, and `npm test` compares the port against them.

    python3 tools/oracle.py            # writes the fixture
    python3 tools/oracle.py --check    # print the diff, exit non-zero if any

Corpus rules, and why:
  * seeded, so the fixture is reproducible;
  * codepoints unassigned in this Python's Unicode (category Cn) are skipped: V8 and CPython
    ship different Unicode versions, and an unassigned codepoint is normalised differently by
    each. Real text has none of them; see test/language.test.ts "Unicode version drift".
"""
import json, os, random, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "reference"))
import ref104 as R  # noqa: E402

FIXTURE = os.path.join(ROOT, "test", "fixtures", "language-golden.json.gz")
FRAMES = os.path.join(ROOT, "test", "fixtures", "frames-golden.json.gz")

RANGES = [
    (0x61, 0x7A), (0x41, 0x5A), (0xE0, 0xFF), (0x300, 0x36F), (0x100, 0x17F),
    (0x900, 0x97F), (0xE00, 0xE7F), (0x3040, 0x309F), (0x30A0, 0x30FF),
    (0x4E00, 0x9FFF), (0x3400, 0x4DBF), (0xFF01, 0xFF5E), (0xFF66, 0xFF9F),
    (0x1780, 0x17FF), (0x5D0, 0x5EA), (0x660, 0x669), (0x20000, 0x200FF),
]
LIGATURES = "ﬁﬂﬃﬀĳﬅẛẇẖ"

WORDS = ["ana", "recife", "concert", "went", "lives_in", "rule", "trigger", "steps",
         "slow", "lag", "timeout", "导出", "テスト", "หมี", "Porto", "2026-03-07"]


def real_char(rng):
    while True:
        lo, hi = rng.choice(RANGES)
        c = chr(rng.randint(lo, hi))
        if unicodedata.category(c)[0] != "C":
            return c


def fuzz_corpus(rng, n=1500):
    out = []
    for _ in range(n):
        s = "".join(real_char(rng) if rng.random() < 0.85 else rng.choice(LIGATURES)
                    for _ in range(rng.randint(1, 40)))
        out.append(s)
    out += [
        "Ana viajou para Recife em 2026-03-07",
        "ẞ STRASSE ﬁle ﬀ ＡＢＣ ｶﾅ",
        "Straßeaşırı İstanbul",
        "หมีกินน้ำ",
        "汉字搜索テスト",
        "Ünïcödé",
        "ok",
        "#12: lives_in(who=Ana, where=Porto)",
        "rule(trigger=[slow, lag, timeout], steps=\"1) check the index 2) re-run\")",
        "result(action=restart, outcome=fail, signal=\"ECONNREFUSED\", parent=#7)",
    ]
    return out


def frames_corpus(rng, n=3000):
    verbs, who, where = (["went", "lives_in", "decided", "fixed", "built"],
                         ["ana", "bruno", "carla", "dani"],
                         ["recife", "porto", "lisboa", "osaka", "東京", "بانكوك"])
    return ["%s(who=%s, to=%s, where=%s, when=2026-%02d-%02x, note=%s)" % (
        rng.choice(verbs), rng.choice(who), rng.choice(verbs), rng.choice(where),
        1 + rng.randint(0, 11), rng.randint(1, 28),
        "sessão %d com %s" % (rng.randint(0, 999), rng.choice(who))) for _ in range(n)]



# ---------------------------------------------------------------- parser cases (§3.1, §3.2)
# Hand-written, not random: each one is a gesture the model can get wrong, and the exact
# reason is what teaches the fix (§2.2). Every case records the reference's verdict:
# either the exact error text, or target/body/canon/hash/content.
PARSE_CASES = [
    # the gestures
    "went(who=Ana, to=concert, where=Recife, when=2026-03-07)",
    "lives_in(who=Ana, where=Porto)",
    "#12: lives_in(who=Ana, where=Porto)",
    "#12 lives_in(who=Ana)",
    "\u21b3 lives_in(who=Ana)",
    "retire=[#12]",
    "rule(trigger=[slow, lag, timeout], steps=\"1) check the index 2) re-run\")",
    "branch(parent=#12, trigger=[windows], then=\"restart as admin\")",
    "result(action=restart, outcome=fail, signal=\"ECONNREFUSED\", parent=#7)",
    "suppose(that=the export is UTC)",
    "timezone(of=cdr_export, is=UTC, business=America/Sao_Paulo)",
    "alias(parent=#9, names=[maren, 'the ferryman'])",
    "task(owner=Ana, due=..2026-12)",
    # tolerated as written (§3.1)
    "went(who=Ana,)",
    "went(who: Ana, to: concert)",
    "```python\nlives_in(who=Ana)\n```",
    "```lives_in(who=Ana)```",
    "`lives_in(who=Ana)`",
    "\u201clives_in(who=Ana)\u201d",
    "went(who=Ana, note=\u201ca, b\u201d)",
    "lives_in(who=Ana).",
    "lives_in(who=Ana);",
    "\"lives_in(who=Ana)\"",
    "lives_in(who=Ana) \u00d73 [global]",
    "lives_in(who=Ana) \u00d73 [seen 2026-01] [ok 2 \u00b7 fail 1]",
    "went(who=Ana) (+4 below) (retired)",
    "went(who=Ana) [retired: #3]",
    "x(a=[1, [2, 3]], b=[])",
    "x(a=1,)",
    "a(b(c(d(e(f(x=1))))))",
    # names, values, references
    "x(who=Ana Bea)",
    "x(who='Ana, Bea')",
    "x(note=\"say \\\"hi\\\"\")",
    "x(a=#0)",
    "x(a=#12 #13)",
    "x(a=#12)",
    "x(a=#12, b=#7)",
    "went(who=Ana, WHO=Bea)",
    "went(WHO=Ana, who=Bea)",
    "_viajou(quem=Ana, para=Recife)",
    "v_2.x-y(a=1)",
    "went(note=\U00020000 ok)",
    "went()",
    "went(who=Ana, note=\u0e21\u0e35 \u6f22\u5b57 \u30c6\u30b9\u30c8)",
    "x(a=b\u00e9, b=C\u0301)",
    "ok(ok=ok)",
    # errors that must say exactly why
    "went(who=Ana",
    "went(note=\"abc)",
    "went(who=Ana) extra",
    "went(who=Ana) who=Bea",
    "went(who=[Ana)",
    "went(who=(Ana))",
    "went(who=Ana)=x",
    "a(b(c(d(e(f(g(x=1)))))))",
    "expected a relation name",
    "",
    "#12",
    "\u21b3#12 lives_in(who=Ana)",
    "went(who=Ana, who=Bea, who=Ceu)",
    "x(a=" + "x" * 260 + ")",
    # mixed shapes and the edges of the grammar
    "x(a)",
    "x(a, b=1)",
    "went(note=)",
    "x(=1)",
    "x(a=[b,])",
    "x(a=\"\")",
    "x(rel(other(a=1), b=2))",
    "x(a=[f(b=1), g(c=2)])",
    "#12: #13: x(a=1)",
    "x(a=1)\n\n",
    "x(a=b\tc)",
    "x(a=\u00e9\u0301)",
    "x(note=2026-03-07..2026-04)",
    "x(a=#12b)",
    "x(a=#012)",
    "rule(trigger=[a], trigger=[b])",
    "x(A_b.c-d=1)",
    "x(a=1);",
    "\u21b3 x(a=1)",
    "x(a=1, b=2, a=3)",
    "went(who=#)",
    "x(note=\\(parens\\))",
    "x(note=has a , comma)",
    "went(who=\u0e21\u0e35\u0e01\u0e34\u0e19\u0e33)",
    "went(who=\ub800 ok)",
    "x(a=1,)=)",
    "suppose(that=x(a=1))",
    "x(b=[[[1]]])",
]


def parse_cases():
    out = []
    for text in PARSE_CASES:
        try:
            target, body, fr = R.parse_item(text)
            out.append({"in": text, "target": target, "body": body,
                        "canon": R.canon(fr), "hash": R.hash_of("g", fr),
                        "content": R.content_of(fr)})
        except R.FrameError as e:
            out.append({"in": text, "error": str(e)})
    return out


def build():
    rng = random.Random(7)
    cases = fuzz_corpus(rng)
    golden = {
        "note": "generated by tools/oracle.py from reference/ref104.py; do not edit by hand",
        "unicode": unicodedata.unidata_version,
        "cases": [{"in": s, "norm": R.norm(s),
                   "pieces": [list(p) for p in R.pieces(s)],
                   "words": R.words_of(s)} for s in cases],
        "parse": parse_cases(),
        "frames_gz": (lambda f: {"inputs": f,
                              "count": len(f),
                              "tokens": sum(len(R.tokens(s)) for s in f),
                              "sha256": __import__("hashlib").sha256(
                                  "\n".join(t for s in f for t in R.tokens(s)).encode()).hexdigest(),
                              "ends_of": [R.ends_of(s) for s in f[:50]]})(frames_corpus(rng)),
    }
    return golden


if __name__ == "__main__":
    g = build()
    if "--check" in sys.argv:
        import gzip; old = json.loads(gzip.open(FIXTURE, "rb").read())
        same = old["cases"] == g["cases"] and old["frames"] == g["frames"]
        print("identical" if same else "DIFFERENT — the reference or the oracle changed")
        sys.exit(0 if same else 1)
    os.makedirs(os.path.dirname(FIXTURE), exist_ok=True)
    import gzip
    frames = g.pop("frames_gz")
    g["frames_sha256"] = frames["sha256"]
    g["frames_tokens"] = frames["tokens"]
    with gzip.open(FRAMES, "wb") as fh:  # the frame texts are the input; gz keeps them ~10x smaller
        fh.write(json.dumps(frames, ensure_ascii=False).encode())
    with gzip.open(FIXTURE, "wb") as fh:
        fh.write(json.dumps(g, ensure_ascii=False).encode())
    print("wrote %s (%d cases) + %s (%d frames, %d tokens), unicode %s"
          % (FIXTURE, len(g["cases"]), FRAMES, frames["count"], frames["tokens"], g["unicode"]))
