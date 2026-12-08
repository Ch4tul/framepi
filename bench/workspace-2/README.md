# ops workspace

- `gatectl`: the edge gateway (publish servers on WAN ports). Error codes in `docs/gatectl-codes.txt`.
- `cdr`: call records. Notes in `docs/cdr.txt`.
- `make migrate [ENV=dev|staging]`: database migrations.
- `src/`: the billing service (`calc.py`) and its API (`api.proto`); tests in `tests/`. Code generation notes in `docs/codegen.txt`.
- `ci`: the CI (push, branches, secrets). Notes in `docs/ci.txt`.
