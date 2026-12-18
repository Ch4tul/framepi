import unicodedata, re
SEP = set("./_:#@-")
LEAD = set("/~.#-")
def unspaced(c):
    n = unicodedata.name(c, "")
    return n.startswith(("CJK", "HIRAGANA", "KATAKANA", "HANGUL", "THAI", "LAO", "KHMER", "MYANMAR", "TIBETAN"))
def ok(c):
    return c.isalnum() and not unspaced(c)
def pieces(s):
    return [p for p in re.split(r"[^\w]|_", s) if p]
def atoms(text):
    out, run = [], ""
    def flush(r):
        r = r.rstrip("./_:#@~-")
        seps = sum(1 for ch in r if ch in SEP or ch == "/")
        if len(pieces(r)) >= 2 and (any(ch.isdigit() for ch in r) or seps >= 2):
            out.append(r)
    for c in unicodedata.normalize("NFKC", text).casefold() + " ":
        if ok(c) or ((c in SEP or c == "/" or c == "~") and (run != "" or c in LEAD)):
            run += c
        else:
            if run: flush(run)
            run = ""
    return list(dict.fromkeys(out))
if __name__ == "__main__":
    for s in ["publicamos a 1.1.1 e não a 1.1.0", "edit /srv/app/memory.py e/ou read/write", "branch fix/parse-quotes commit 5c05807",
              "set FB_PROJECT=abc, e.g. U.S.", "gateway 10.20.30.40:8443 em 10/12", "https://example.com/releases/v1.1.1.",
              "バージョン1.1.1を公開した", "نشرنا الإصدار 1.1.1 في src/calc.py", "A casa estava acabada; git push --force-with-lease"]:
        print(s, "→", atoms(s))
