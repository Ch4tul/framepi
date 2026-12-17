// There is no fixture generator to run. `npm run fixtures` ran the 1.04 Python over
// test/fixtures/ and rewrote 16 of them; 10 of the 120 tests then failed, because the fixtures are
// the only place where the port's answers are pinned by something other than the port, and the
// Python no longer agrees with the TypeScript on purpose (A7, A15 and A18 all moved since 1.04).
// The fixtures are frozen data and the TypeScript is the reference for behaviour (A12), so the
// script is out of `package.json` — and a document that still tells you to run it is a bug waiting
// to happen in someone else's checkout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const doc = (p: string): string => (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : "");

test("the tree has no fixture generator, and no document tells you to run one", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { scripts: Record<string, string> };
  assert.ok(!("fixtures" in pkg.scripts),
    `package.json must not offer to regenerate the fixtures: ${Object.keys(pkg.scripts).join(", ")}`);
  for (const f of ["README.md", "AGENTS.md", "docs/REFERENCE-FROZEN.md"])
    assert.ok(!/npm run fixtures/.test(doc(f)), `${f} still tells someone to run npm run fixtures`);
  assert.match(doc("AGENTS.md"), /TypeScript is the reference for behaviour/,
    "and the rule that replaces it is written where a contributor reads it");
});
