#!/usr/bin/env bash
# R4: correr o ouro com a compilação (mesmo código, com source maps) e cobertura V8.
set -uo pipefail
cd /root/framepi
rm -rf .coverage cov-out && mkdir -p .coverage
echo "== cobertura · $(date -u '+%H:%M:%S')"
NODE_V8_COVERAGE=.coverage node .build-cov/tools/golden.js --root /root/framepi --out /tmp/golden-cov >/tmp/golden-cov.log 2>&1
echo "== ficheiros de cobertura: $(ls .coverage | wc -l) · $(date -u '+%H:%M:%S')"
