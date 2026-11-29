# framepi — implementation checklist

> This is our working draft. It is not text for the extension's user: whoever installs
> reads `docs/protocol-1.04.txt` and `docs/note-1.04.md`.

## State (updated at each step)

| # | File | State |
|---|---|---|
| 1 | `docs/framepi-104.md` (the protocol port) | **done** — renamed: `note-1.04.md` (the one-page note), `protocol-1.04.txt` (what the LLM reads), `spec-1.04.md` (the purchased spec: 9 principles + topology + config + §8 expanded) |
| 2 | `docs/PI-API-CHECK.md` | **done** — 18 questions, all of them measured, with the pi version (1.6.1), the node version (24.22.3) and the SQLite version (3.54.1) they were measured on. Q10 measured in this harness (`pi -e`); §5 carries the limitation that the session `.jsonl` is per process |
| 3 | `src/core/language.ts` | **done** — 1403 tokens + 378 norm cases + 10 frames + 8 hash cases, all of them matched against `reference/ref104.py` |
| 4 | `src/core/frames.ts`, `terms.ts`, `ledger.ts` | **done** (step 4a+4b) — grammar/canonical form/hash (88 cases), the frame's terms (20 frames + the conditions' round-trip), ledger (10 steps, `current`/`cites`/`fts`/`fts_vocab`, `as_of`, immutability, `check`/`rebuild`) |
| 5a | `src/core/learn.ts`, `src/core/index.ts`, `src/core/config.ts` | **done** — learned morphology (`learn_affixes`/`same_word`/`word_hits`), triggers (`match_triggers`, `near_triggers`), `score`, `by_kind`/`count_set`/`relatives`, `df`, `_match` — 8 new cases matched against ref104 (32/32) |
| 5b | `src/core/view.ts` | **done** — `marks`, `sanitize`, `base_line`, `below` (character budget + `auto`), `render` (one renderer, `printed`), `viewer`; 5 new cases (37/37). **There is no `expand` in ref104**: §5.6 is `path`/`children`/`subtree`/`below`/`render` |
| 8 | `src/core/recall.ts` (`recall`, `previous`, `by_example`, `by_period`, `as_of`, `evoke`/`_evoke`, `moment`, `rules_on_error`, `drop_in_use`) | **done** — 41 `recall` calls (id, word, frame with holes, period, `as_of` by #N and by date, `as_ctx` allowed and refused, the two `invalid`, `give q or when`), 13 of `evoke` (full/half trigger, values specific by kind, the almost footer, ⚠, `already above`, `N more rel(…)`) and 4 of `moment` matching ref104; `moment` went into `remember` (the `momentText` hook); **58/58** |
| 6a | `src/core/gate.ts` | **done** — `RISKS`/`risk_of` (11 patterns, first wins, `i`), `said_by_user` (a sentence that is a question does not count), `risk` (only with a trigger or a parent), `external_of`, `refused`; 5 cases × (25 risks, 42 said, 24 external, 8 refused) = 42/42 |
| 6b | `src/core/gate.ts` (`program`/`bash_external`/`is_external`) | **done** — 18 `program`, 33 `bash_external`, 11 `is_external` matched; loopback local, `localhost.evil.com` **external**, `systemctl restart ssh`/`/srv/ftp`/`ssh-keygen` local, `--service HTTPS` external (the program is `https`) — 47/47 |
| 6c | `index.ts`: `similar`, `pattern`, `review`; `ledger.ts`: `editedPaths`, `p0` | **done** — 310 `similar` probes (4 branches: `the scope`, `the spelling`, path, `the relation`, trigger), 220 of `pattern`, `review` with the failures folded in, `editedPaths`, `p0` — **52/52** |
| 6d | `ledger.ts`: `move` (§3.6) + `currentScope` | **done** — a root whose branch and result change context together, `already exists there` cancelling the whole move, a retired one refused, `since` and text surviving the round trip, `check()` clean afterwards; **63/63** |
| 6b | `src/core/trail.ts` (`in_ctx`, `request_focus`, `error_focus`, `derive`, `missed_by_request`, `learning_checks`, `check_text`, `contexts_line`, `CHECK`, `CPI`) | **done** — a synthetic trail (user/tool_call/tool_result/custom/compaction, `ctx`, `wrote`, `origin:'error'`) matching ref104: seen/context/tainted per context, the focus (the request's words + the last 8 messages, a tool result only by its beginning and its end), what the checkpoint asks (`use:`/`missed:`/`lesson`/`long`/`full`, once per run, only at the end with the interval), `check_text` with the §6.5 block, the line of the other contexts; **62/62**. `_old_should_checkpoint`/`_old_checkpoint_message` stayed dead in ref104 and stayed out of here |
| 7 | `src/core/learn.ts` | A — `known`/`learn_affixes`, `affix`, `is_doubling`, `words_of` with incremental learning (10% of the log) |
| 8 | `src/core/view.ts` | A — `format_lines`/`format_result`/`sanitize`/`cite_lines`/`seen_lines` (§5.7) |
| 9 | `src/core/memory.ts` (`remember`, `_retire`, `_validate`, `_remember_one`, `known_to`, `said_before`, `literal`) | **done** — 43 calls matching ref104: `new`, `already existed ×N`, `updated`, `back`, the similar hint, `pattern:`, `review:`, HEAL, `literal` (a command said in prose), the retirement cascade with the undo hint, `now known to`, `edit refused`, `does not score`, context refusal, the limits per call and per run, the warnings (short trigger, retired citation, risk, sentence, when in words) — **54/54**. Only the learning block (§7.3) is missing, and that one belongs to the harness |
| 10 | `src/pi/` (`protocol.ts`, `scope.ts`, `entries.ts`, `extension.ts`) | **done** — the two tools with the exact description and `details {hashes, rules, wrote}`; `session_start`/`session_shutdown`/`input`/`before_agent_start`/`tool_result`/`agent_settled` (no `context` hook, no message of its own); the protocol as a constant system-prompt section (Q4); the request block as a `custom_message` with `details.hashes`; error memory inside the result (2 per run); checks pulled inside the `remember` reply and held at the end of the run; `/framepi` and `/framepi rebuild`. **Measured in pi 1.6.1 in `--print`** (see PI-API-CHECK §The port measured in Pi) |
| 11 | `test/fuzz.test.ts` (TP29) | **done** — the guarantees fuzz over the core: random operations with a seed, invariants checked at every step (the log only grows, `check()` stays empty, `stateAt` reproduces the state at any position, the hash of (scope, canonical text) does not change, a retired frame does not come back active, nothing returns from a scope the context cannot see) |
| 12 | TL2 (`sim104` adapted to the port) and `docs/hf-dataset/` | A (phase B) — a year of use in 5 worlds against the reference; the corpus of 1500 frames with the list of anti-examples |

## What step 5b already knows (measured on the 5a fixture)

- **`near_triggers` only fires with a multi-word alternative.** `trigger=[a, b]` becomes a
  condition with ONE-word alternatives each; `half` requires `len(alt) > 1`. What produces a
  two-word alternative is the **string** inside the nested list:
  `trigger=[["alpha beta"], ["gamma delta"], echo]`. That is how the fixture got the "almost"
  case: `alpha delta echo` does not match (#11 has 3 conditions, 1 full < `triggerHits`) but it
  shows up in `near`. That is the block's footer (§5.4), not a match.
- **Learning has to buy something:** `closed/closing` is `False` for cold memory and `True`
  after learning. `test/tests` is already `True` cold (the 2/3 rule of the common beginning).
  `falha/falhou` is `True` by the **beginnings** (`bb` of the Latin alphabet = 5). So the test
  requires a pair that only what was learned links.
- **Script split:** `unspaced` is Thai/Lao/Myanmar/Khmer/kana/Han. **Arabic and Hebrew are
  spaced** — case quotes with `مكتب`/`כתב` do not exercise the pairs branch; with `ราคา` and
  `市場` they do (`market` found inside `一個市場価格の` by the pairs branch).
- **`loose` uses `C.candidates`** — `src/core/config.ts` was born there, the whole §8 table is
  in it.

## What step 5 answers before writing a line

- **§5.4** — `match_triggers` runs in memory (rules are in the hundreds). With a request, a
  rule only comes back if some hit comes from the request; history completes hits, it never
  starts one. Without a request (error memory), the focus decides. `score` has the locks:
  `min_evidence`, `min_specificity`, the ceiling of a retired rule, the ceiling of an
  untrusted rule.
- **§5.5** — `plan` is *template-free*: only the role's name and a literal from the text. If
  the rule has no literal and `task_plan` is on, `ask` returns the question that blocks the
  write (once).
- **§5.6** — `expand`: root → one skipped by depth + the direct children of each level; leaf →
  everything; otherwise the path from the root to the deepest.
- **§5.8** — `build_query` and the three searches: `search` (and the 2-tokens-per-word
  `search_similar`), `related` (OR + the `based_on`/`parent` boost + `expand`), `fallback`.
- **What FTS5 does and what it does not** (P0 §2): `bm25` with per-column weights exists, but
  the spec's order is by **field** (trusted > retired, seen > not seen) and that is our own
  post-sort. `fts5vocab` has `term`/`doc`/`cnt` and the prefix search is `vocab.term LIKE ?`
  (the `fts.trigram` of §5.8 is a separate vocabulary, not a search table).

## Method the small hours taught

- **A text fixture carries its input along.** One `sanitize` case compared differently because
  of a `\u2028` that turned into a raw byte in the oracle's file — it looked like a divergence
  of the port and it was an encoding artifact. Now the oracle dumps a `[input, output]` pair;
  the test does not retype a string, it receives it.
- **An id that does not exist is not defined behaviour.** `render` with the id of a
  reaffirmation row (op 2) breaks ref104's `sanitize(None)`. The port throws its own error
  instead of printing `#N undefined`; one does not test against a crash.
- **`marks` depends on `score`**, so `View` holds an `Index` inside (imports only go down:
  config ← language ← frames ← terms ← ledger ← learn ← index ← view).

## Handoff — what is missing and where it is in ref104 (approximate line)

> `similar`/`pattern`/`review` went in. The `similar-golden` fixture carries `inserts` (the
> sequence of writes, with scope/text/target/day) — the replay in TS does not reimplement the
> order, it obeys it. Lesson: when a fixture has an order, dumping the order > rebuilding it in
> the test.

None of this needs a human decision; it is only work. To pick it back up: `cd /root/framepi`,
`npm test` (95/95), `npx tsc --noEmit`, `python3 tools/oracle.py` (regenerates the 5 fixtures).

| step | function in ref104 | line | what already exists for it |
|---|---|---|---|
| 6c | `similar`, `pattern` | 790, 715 | `relatives`, `overlap`, `value_tokens`, `known`, `content_of` |
| 6c | `same_path` (the path of *content*, §4.7) | ~800-830 | `leaves`, `diff`, `value_at` |
| 5c | `evoke` / `_evoke` (the block that comes without a request) | ~1010 | `match_triggers`, `near_triggers`, `loose`, `relatives`, `below`, `render`, `marks` |
| 5c | `recall`, `_by_example`, `_by_period`, `_as_of` | ~950 | `state_at`, `example_roles`, `value_fits`, `by_kind`, `count_set` |
| 5c | `plan` / `ask` / `program` (template-free) | ~830-880 | `roles`, `literal`, `when_words` |
| 9 | `remember` entire (gate + replies + resolve + forget + cascade) | ~900-950 | nearly everything of gate/ledger/index is already ready |
| 10 | `src/pi/` — the tools, 5 hooks, the checkpoint | §7 of the protocol | P0 measured (`docs/PI-API-CHECK.md`), Q10/Q18 confirmed here |

Traps I already know (do not repeat them):

1. `re.fullmatch` ≠ `.test()` — always anchor (`^...$`). It bit twice already.
2. Python's `str.strip()` eats `\x1c-\x1f` and `\x85`; JS `trim()` does not. The whitespace
   class has to hold SPACE explicitly (it bit in `frames.ts` and again in `terms.ts`).
3. A JS regex literal does not take a bare `/` in an alternative; a global `re.sub` needs `g`,
   and `/g` in `.test()` leaves `lastIndex` — use two regexes.
4. `trigger=[a, b]` does not produce a two-word alternative (`near_triggers` stays dead); only
   `trigger=[["a b"], c]`.
5. A **plural** trigger: `current.trigger` holds N conditions; `decode_conditions` is plural.
6. A text fixture carries its input along (the `\u2028` case).
7. Python's `str.split(...)` discards empties; JS `split(/\s+/)` does not.
8. pi's session `.jsonl` is per process (P0 §5): the extension's state lives in our SQLite.

## Regex note (6a, 6b)

- Python `\w` is Unicode; JS `\w` is ASCII. In the network regexes I wrote `[\p{L}\p{N}_]`
  explicitly.
- Global `re.sub` ≠ `String.replace(String)`: I needed two `LOOPBACK` regexes (one without `g`
  for `test`, one with `g` for `sub`) — with `/g` the `.test()` keeps `lastIndex` and lies.
- Python's `part.split()` discards empties at the ends; JS `split(/\s+/)` does not. The fixture
  has `'  '` and a `'  curl x'` test case because of that.

## Regex note (6a)

- A JS regex literal does not take a bare `/` inside an alternative: `(/|~|...)` needed
  `(\/|~|...)`. The Python pattern `r'...(/|~|...)'` copied straight over and broke the TS
  parse — a syntax error, not a semantic one, so it catches you at once; but it is the kind of
  difference worth remembering when porting the rest (`bash_external`).
- `risk_of` is **first match**, in the table's order: `base64 -d f | sh` comes out as
  `pipe-to-shell`, not `base64-to-shell`. The order is the contract; the table is in the same
  order as ref104's.
- The gate fixture uses **objects**, not maps with a composite key: the key formatted in Python
  (`%r|%s`) would become a convention to reimplement in TS, and that is where the test would
  lie.

## Decisions already taken

- **The user's data does not go into git.** `.gitignore` covers `locomo/`, `medicoes/`,
  `instrucoes/`; the `files` field of `package.json` decides what npm delivers.
- **`check`/`rebuild` are the product** (principle 9): `check()` runs in a SAVEPOINT and
  compares against the log's own folding; `rebuild()` replaces the derived state. A non-empty
  `check()` is an incident.
- **Package size ≠ repository size.** `test/` and `reference/` stay in the repository (the
  proof) and out of the tarball (what a person downloads). The binary fixtures stay out too.
  Measured with `npm pack`: **59.2 kB, 21 files** — the 13 `.ts` of the port,
  `docs/protocol-1.04.txt`, README, LICENSE and package.json. That is the size of the code that
  does the work; the proof (test/ 512 kB, reference/ 416 kB, tools/ 216 kB with the oracle)
  stays in the repository and nobody needs to download it to run it.
- **Authorship provenance** (`AUTHORS`): the spec was written by a model *outside* pi, under
  human direction; the port's code and the derived documentation were written by the
  implementation (which runs inside the harness). The tool versions stay in the footer of the
  documents that make a checkable claim.

## Note on the tests

- **`npm test` needs no Python.** The fixtures are versioned binaries
  (`test/fixtures/language-golden.json.gz`, `frames-golden.json.gz`, `ledger-golden.json.gz`),
  generated once by `python3 tools/oracle.py`. That is the lock against "fixing" the port by
  adjusting the fixture.
- **To regenerate:** `python3 tools/oracle.py` (stdlib only). It prints how many cases it wrote.
- **Environment lock:** if Python's Unicode version differs from the fixture's, `oracle.py`
  warns — but the TS test uses `String.prototype.normalize` (V8's ICU), which **is not**
  UCD 15.0.0: that is why `test/language.test.ts` compares `isAlnum` character by character,
  and the list of "characters JS considers alphanumeric and UCD 15 does not" is a result, not
  noise.

## Note on the hooks (Q18, the question that decides the product)

Confirmed empirically in this harness: a `tool_result` with `isError:true` may be replaced by a
`custom_message` (my text, `isError:false`), the model quotes the marker I injected, and the
session stores the **replaced** result. That is to say: error memory is possible. But
`getBranch()` shows the `customType` — a later read knows what it saw. And there is a new
limitation in P0 §5: the session `.jsonl` is per process, so the extension's state has to live
in our SQLite, not in the transcript.

## What the harness gives, and where that was measured

Two probes, both reproducible without a network:

- `tools/p0-probe.ts` — loaded with `pi -e`, answers the P0 §7.9 questions in the real
  extension.
- `tools/probe-compaction.ts` — the SDK in process (`createAgentSession` +
  `DefaultResourceLoader` + `SessionManager`) with framepi's extension and a fake Anthropic
  model over SSE. That is what closes Q6 and Q13 (see `docs/PI-API-CHECK.md`).

Things that only get found this way and that are in the code today:

- **`agent_end` is not the end of a turn.** The documentation is explicit: after it may come a
  retry, a recovery, a compaction retry or a message put in the queue. The boundary is
  `agent_settled`. Whoever saved the turn at `agent_end` would save a turn that later changes
  shape.
- **`PI_CODING_AGENT_DIR` moves the `agentDir`; framepi was ignoring it.** The memory went on
  living at `~/.pi/agent/framepi`, so relocated profiles shared one database — the contexts
  §3.6 separates went into the same log. Now `scope.ts` asks `getAgentDir()`;
  `FRAMEPI_AGENT_DIR` still wins for tests. It is in `test/scope.test.ts`.
- **Compacting inside a turn is possible**, and the cut can land exactly on a framepi
  `custom_message`. That is why the trail is read from `getBranch()`, never from
  `session.messages`.

What stays open, and cannot be measured here: the summary a real model makes of a frame that
fell out of the kept tail belongs to the person's provider, not to this harness. The §7.6 carry
(a check not asked at the end of a run arriving with the next request of the same context) is
measured by `tools/probe-carry.ts`, which is what closed it.

## The context cost, measured (`npm run context`)

§8 gives a budget for the block (how many frames, how many rules, how many characters of
view), but it does not write the other side of the bill: the protocol that goes into every
request and the two tools the model has in front of it. `tools/context-probe.ts` measures with
**pi's own estimator** (`estimateTokens`, chars ÷ 4) — the same number compaction decides
against. On this machine, with the fixtures:

| | |
|---|---|
| the protocol | 407 tok, paid on every request |
| the two tools | 473 tok (name + description + schema) |
| **fixed per request** | **880 tok** |
| one request's block | 58–132 tok when it says something (6 of 8 requests) |
| a session of 13 turns | ~12 200 tok |

That is the number that explains why the protocol is a constant section of the system prompt
(Q4) and not a message per turn. What the table holds is what is **sent** on every request, not
what is re-evaluated: the stable prefix goes into the provider's cache, and §9.2 measured
10 729 → 62 tokens re-evaluated in a session of 13 turns when the template renders the past
turns as the current one. So the fixed part costs what the cache costs — which is why it has to
stay byte for byte the same through the run (Q4). The block, that one is paid in full every time
it says something; and if the protocol grows, it grows 13 times in a session of 13 turns.
Measuring is the only way for growth to be visible; that is why it lives in `npm run context`
and not in a note.

## The fuzz that compares, not only the one that watches

Two fuzz, one of each kind:

- `test/fuzz.test.ts` — random calls on the port and the hard guarantees checked after each one
  (TP29): the log only grows, `check()` stays empty, the state at any position reproduces, a
  retired frame does not come back active. Guarantees can pass with the product *wrong*.
- `test/difffuzz.test.ts` — the same random script run on ref104 and replayed here, comparing
  **every reply, every search block and every row of the database**. Eight fixed seeds
  committed. Swept another 420 seeds beyond these: zero divergence.

Each seed goes through `remember`/`retire` with `in=` from several contexts (including a sealed
one), `#n:` edits, a tainted run, `shown` taken from the current hashes (the echo path),
`saved` pre-loaded (the per-run limit) and external commands; at the end, `recall` with
`as_of`, `as=` from another context, a `when` filter, a frame with holes, `moment` (§6.5),
`evoke` in pointer form (what the error handler uses), **`move` with a branch, a clash
cancelling the whole move and a retired one refused**, and the `log`/`current`/`cites` tables
with `check()` and hash/×N/trust of every visible frame.

To sweep more: `python3 tools/oracle.py difffuzz 1 421 /tmp/df` and
`node --experimental-strip-types tools/difffuzz-sweep.ts /tmp/df`. Whatever diverges here
becomes a committed seed, not a test that goes quiet.

## The extension layer has a test now

`test/extension.test.ts` runs `framepi(pi)` with a fake `ExtensionAPI` that records what was
registered and a context whose session trail is written by hand. It is the first time §7 is
checked without pi: before, only the probes (`p0-probe`, `probe-compaction`, `probe-carry`)
looked at this layer, and that does not hold a regression — an event renamed upstream, a `ctx`
field the installed version does not have, an early `return` in the wrong place.

What is pinned: the two tools and `/framepi` and six hooks (no `context` hook); the protocol
going in as a constant section of the system prompt; a write saying what its reply showed; the
frame coming back on its own in the next request as a `custom_message` with `display:false`;
the error block **inside** the result that failed, with the error text preserved and
`details.origin = "error"`; a check not asked at the end of the run arriving with the next
request, once; the `/framepi` screen; `input` passing through without transforming; and memory
that will not open → the hooks return nothing and both tools answer the unavailable text
(§7.8).

Counter-mutation done: replacing the replaced content with a message holding only the block
makes one test stick; making it return early and write another section makes three stick.

## Installing with `pi install` (directory/git/tarball measured 2026-11-27, the registry on 2026-11-29)

- **It works from the registry**: `pi install npm:framepi` runs `npm install` under
  `<agentDir>/npm`, the package lands in `<agentDir>/npm/node_modules/framepi` (21 files) and
  `packages: ["npm:framepi"]` is written to `settings.json`. The tarball the registry serves
  has the sha1 the publish printed (`d7c4fe56b65547a8982b23647c0b9c674f1f4f35`), and its `src/`,
  `README.md` and `CHANGELOG.md` are byte for byte the repository's — checked with `diff -r`
  against the checkout, not by trusting the publish.
- **Publishing**: the account has 2FA in strict mode, so a direct `npm publish` answers `EOTP`.
  npm retries that through a browser (`lib/utils/auth.js`, `otplease`), but only when stdin and
  stdout are a TTY; from a non-interactive shell it has to be run inside a pty —
  `script -qfc "npm publish --access public"` — which prints `https://www.npmjs.com/auth/cli/<id>`,
  waits for the approval and publishes on its own, with no long-lived token anywhere. For a new
  name the registry serves `0.0.0-stage` for about a minute before the version appears, and the
  tarball URL keeps a CDN 404 longer than the packument does: query it with a cache-buster.
  `npm stage publish` / `npm stage approve <uuid>` are the flow that defers the 2FA to later;
  `npm publish --dry-run` never touches it.
- **The release path is `.github/workflows/publish.yml`** — trusted publishing (OIDC), so no npm
  token exists anywhere. A tag `v*.*.*` runs `npm ci --ignore-scripts`, `npx tsc --noEmit`,
  `npm test`, refuses a tag that does not match `package.json`'s `version`, shows the dry-run and
  publishes; provenance is written automatically from GitHub Actions, so `npm publish` needs no
  `--provenance`. Trusted publishing wants npm CLI ≥ 11.5.1 and node ≥ 22.14. The publisher on
  npmjs.com is keyed by the workflow **filename** (not the path), a publisher made recently may
  only run `npm stage publish` until `npm publish` is ticked among its allowed actions, and it
  expires unless its first publish succeeds within 2 days. The job was rehearsed on this machine
  (95/95, `tsc` clean, dry-run green); what only Actions can prove is the OIDC exchange itself.
- **It already works by directory**: `pi install ./framepi` in a separate
  `PI_CODING_AGENT_DIR` loads the extension, and one simple request wrote a frame into
  `<agentDir>/framepi/framepi.sqlite`. The same was tested with the **unpacked tarball**
  (`npm pack` → `tar xzf` → `pi install` on the directory): 21 files, 59.2 kB, no runtime
  dependency of its own — the host delivers what the code imports.
- `engines.node` was `>=22.5`, which was **a lie**: `node:sqlite` only exists without a flag
  from 22.13 (node's own changelog), and the agent itself asks for `>=22.19.0`. Fixed to
  `>=22.19.0`.
- The repository is public: `github.com/Ch4tul/framepi`, and `framepi@1.0.4` is on the
  registry with `repository`, `homepage` and `bugs` pointing back at it. A direct publish cannot carry
  provenance; the next release goes through GitHub Actions with trusted publishing (OIDC), which
  is also what npm recommends once 2FA-bypass tokens lose direct publishing (January 2027).
- `pi install git:github.com/Ch4tul/framepi` **tested**: it clones, it loads, and the model
  wrote a frame and remembered it in a later session. Git delivers the whole repository,
  including `reference/ref104.py`; `AUTHORS` declares that nothing of a third party was copied
  and MIT covers what is ours — that is what opened the way to making it public.
- Decision on record: **no** `exports` field for now. The path that works is `pi.extensions`
  pointing at the file; an `exports` map changes how the package resolves and would have to be
  re-tested against `pi install` first. The "only the front door" fence stays an intention, not
  applied.
