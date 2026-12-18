#!/bin/bash
# R3: a ouro duas vezes — o que tem de ser igual é o que o código diz com as mesmas entradas.
set -uo pipefail
cd /root/framepi
echo "== passada A · $(date -u '+%H:%M:%S')"
node --experimental-strip-types tools/golden.ts --out golden > golden-run-a.log 2>&1 || echo "FAIL A"
echo "== passada B · $(date -u '+%H:%M:%S')"
node --experimental-strip-types tools/golden.ts --out golden2 > golden-run-b.log 2>&1 || echo "FAIL B"
(cd golden && sha256sum * | sort > ../golden-sums-a.txt)
(cd golden2 && sha256sum * | sed 's/golden2/x/' | sort > ../golden-sums-b.txt)
diff golden-sums-a.txt golden-sums-b.txt > golden-diff.txt && echo "== determinismo: iguais byte a byte" || echo "== determinismo: DIFEREM ($(wc -l < golden-diff.txt) linhas)"
echo "== fim · $(date -u '+%H:%M:%S')"
