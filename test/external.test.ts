// Which part of a command is outside (§4.6) — against the reference, program by program.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bashExternal, isExternal, program, LOCAL_TOOLS } from "../src/core/gate.ts";

const here = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const g = JSON.parse(gunzipSync(readFileSync(join(here, "external-golden.json.gz"))).toString());

test("the program a simple command runs, past assignments and prefixes", () => {
  for (const [c, p] of g.program as [string, string][]) assert.equal(program(c), p, `program(${JSON.stringify(c)})`);
  assert.equal(program("  curl -s x"), "curl", "leading whitespace is not a word");
  assert.equal(program("MY_VAR=1 timeout 30s /usr/local/bin/WGET -q"), "wget", "assignment, prefix, duration, path and case");
});

test("external when the program talks to the network or the command carries a remote address", () => {
  for (const [c, v] of g.bash as [string, boolean][]) assert.equal(bashExternal(c), v, `bashExternal(${JSON.stringify(c)})`);
});

test("loopback stays local, and a host that only looks like loopback does not", () => {
  assert.equal(bashExternal("curl http://localhost:8080/api"), false);
  assert.equal(bashExternal("curl http://[::1]:3000/x"), false);
  assert.equal(bashExternal("curl http://localhost.evil.com/x"), true, "localhost.evil.com is not localhost");
  assert.equal(bashExternal("curl http://localhost/x http://real.host/y"), true, "loopback plus a real host");
});

test("a word in an argument is not a program", () => {
  assert.equal(bashExternal("systemctl restart ssh"), false, "ssh is an argument here");
  assert.equal(bashExternal("/srv/ftp/data"), false);
  assert.equal(bashExternal("ssh-keygen"), false, "ssh-keygen is not ssh");
  assert.equal(bashExternal("echo https://example.com"), false, "a URL echo writes is text, not a fetch");
  assert.equal(bashExternal("--service HTTPS"), true, "this one really does run a program called https");
});

test("is_external: bash by its command, every other tool by its name", () => {
  for (const [t, c, v] of g.isExternal as [string, string, boolean][]) assert.equal(isExternal(t, c), v, `isExternal(${t}, ${JSON.stringify(c)})`);
  assert.deepEqual(LOCAL_TOOLS, g.localTools);
  assert.equal(isExternal("read", "curl http://x"), false, "a local tool stays local whatever it read");
});
