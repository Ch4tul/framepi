# framepi

Long-term memory that learns, built as an extension of the [Pi coding agent](https://github.com/earendil-works/pi).

Memory is made of **frames**: relations with named roles, nestable, written like function
calls, each with a fixed `#n`.

```
went(who=Ana, to=concert, where=Recife, when=2026-03-07)
rule(trigger=[slow, lag, timeout], steps="1) check the index 2) re-run with EXPLAIN")
branch(parent=#12, trigger=[windows], then="...")
```

Three mechanisms: **M1** an evidence substrate (frames, an append-only log, and what is
derived from it), **M2** a trust boundary (what may come back by itself, what this run may
change), **M3** situations (one matcher that brings memory back at the request, at a tool
error, and at a learning moment).

Two tools for the model — `framepi_remember` and `framepi_recall` — plus a fixed protocol
of 1,628 characters, memory that comes back with each request and inside a failed tool's
result, and checks that ride inside the replies. No LLM of its own, no network, no extra
process.

## Status

This repository is the **TypeScript port in progress**. The behaviour it must reach is
written down in [`docs/spec-1.04.md`](docs/spec-1.04.md); where this code and the spec
disagree about the core, [`reference/ref104.py`](reference/ref104.py) wins.

| step | what | state |
|---|---|---|
| 0 | scaffold, licence, provenance | done |
| 1 | `docs/PI-API-CHECK.md` — the P0 the spec demands before any code | done (Q10 measured in this harness; Q10 per-provider is re-checked at install) |
| 2 | `LANGUAGE` — one tokenizer for every script, fuzz-differential against the reference | done |
| 3 | grammar parser, canonical form, hash, content | done |
| 4 | ledger: append-only `log`, derived `current`, `cites`, `fts`, `move` | done |
| 5 | `GATE` — origin, taint, trust, score, refusals | done |
| 6 | `LEARNING`, `VIEW`, `MEMORY`, `RECALL`, the trail and the checks | done — 63 tests, every output taken from the reference |
| 7 | Pi layer — the two tools, the hooks, the trail derivations, the checks, `/framepi` | done, and measured in Pi 1.6.1: request memory, the constant protocol section, error memory inside the failed result, a check inside a `framepi_remember` reply |
| 8 | the guarantee fuzz (TP29) and TL2 over the port; then the dataset | next |

The research that produced these numbers (LoCoMo, the adversarial suite, latency, TL2)
lives separately as `framepi-eval`; it is evidence, not something needed to run this.

## Configuration and the user's words

Three switches, one file — `<agentDir>/framepi/config.json`, read once when the
extension opens: `checks` (the learning checks), `errorMemory` (the block inside a
failed tool result), `localTools` (which tools count as staying local). No file is the
defaults; a file that is not JSON is the defaults plus a line on `/framepi` naming the
file and the reason. The §8 constants are not settable from it.

`/framepi` answers one screen, and knows four words. `/framepi rebuild` checks the
derived tables against the log. `/framepi contexts` lists the contexts this memory has
written down; `/framepi context <label|this> [label=…] [sees=a,b] [writes=a,b] [reads=a,b]` names one — `this` is the session's own context, in any position including a move's destination, and it is never itself a
label; a key the call leaves out keeps the value the row had, so renaming does not narrow a door; a word
that matches no context is refused, because a typo is not a mind, and a label two contexts hold is refused
too; when `writes=` takes `g` out of the list the reply says so, because that is when global saves start
being refused; `/framepi move #n <context|this>` moves a whole tree, from its root, and says how many
frames came along. Those last two are the user's side of §3.6: contexts and moves are policy, and a
tool the model could call is not how policy is meant to arrive.

Nothing here is a new protocol. The installed package is 1.0.4 and the work above sits
on top of it; the next reference, which changes the protocol, is what 1.05 will name.

## Install

Needs Node 22.19 or newer: the memory is a SQLite file, and `node:sqlite` exists only
from 22.13 (before that it hides behind a flag), while the agent itself asks for 22.19.

```bash
pi install npm:framepi                      # from the registry
pi install git:github.com/Ch4tul/framepi    # cloned and loaded, stays in settings
pi install ./framepi                        # from a checkout you already have
pi -e ./framepi                             # or try it for one run, without touching settings
```

All four paths are measured, not assumed: the registry one on 2026-11-29 (the package lands
in `<agentDir>/npm/node_modules/framepi` and `packages: ["npm:framepi"]` goes into
`settings.json`), the other three on 2026-11-27.

Installing from git carries the whole repository, which includes the Python reference this
port is checked against (`reference/`). The npm tarball ships only what runs.

The package declares its extension under `pi.extensions` in `package.json`, so no
conventional `extensions/` directory is needed. What ships is 21 files (the source, the
protocol text, README, LICENSE, CHANGELOG): no runtime dependencies of its own, since the
agent supplies the ones it imports. Unpacking the published tarball and installing that
directory is the same path, which is how the two are checked to agree.

Memory is written to `<agentDir>/framepi/framepi.sqlite` — a plain SQLite file you can
open with `sqlite3`, checkpoint before copying, and export. `<agentDir>` is pi's own
directory, so `PI_CODING_AGENT_DIR` moves it along with everything else pi reads from
there; `FRAMEPI_AGENT_DIR` overrides just the memory. Two agent directories mean two
memories on purpose — that is what keeps one profile's contexts out of another's log.
If the directory moved and a memory stayed behind at the old path, `/framepi` names it
and moves nothing: renaming an existing database is always your call.

## Development

```bash
npm test          # golden fixtures + unit tests, no Python needed
npm run fixtures  # regenerate the golden outputs from the Python reference
npm run context   # measure what this extension costs the model's context

# more differential fuzz than the suite commits (needs the reference):
python3 tools/oracle.py difffuzz 1 121 /tmp/df
node --experimental-strip-types tools/difffuzz-sweep.ts /tmp/df
```

Tests are part of the product, not a dev extra: the spec's ninth principle is that a
change needs evidence. Keep them.

## License

MIT — see [`LICENSE`](LICENSE) and, for who designed what, [`AUTHORS`](AUTHORS).
