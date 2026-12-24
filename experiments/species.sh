#!/usr/bin/env bash
# Do open waters split into species, and does a gradient from warm to cold help? No wall in either. Criteria, fixed
# before the run: in 15 of 20, two branches, each at least a tenth of the population, have been apart for at least half
# the run and differ by at least 40 points in the share living on light or on prey. Usage: species.sh <first seed>
set -euo pipefail
cd "$(dirname "$0")/.."
out=results/species-$1.jsonl; mkdir -p results
for s in $(seq "$1" $(($1 + 19))); do
  printf '%s\0' gradient divided "$s" 5000 '{"wall":false}' even divided "$s" 5000 '{"wall":false,"contrast":0}'
done | xargs -0 -n 5 -P 20 node --experimental-strip-types --disable-warning=ExperimentalWarning experiments/species.ts > "$out"
node - "$out" <<'J'
const r = require('fs').readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse).sort((a, b) => a.seed - b.seed)
for (const label of ['gradient', 'even']) {
  const runs = r.filter(x => x.label === label), old = runs.filter(x => x.age >= x.seconds / 2)
  const gap = x => Math.max(...['light', 'prey'].map(k => Math.abs(x.branches[0][k] - x.branches[1][k]))), won = old.filter(x => gap(x) >= 0.4).length
  console.log(`${label}: apart for half the run in ${old.length}, and living differently in ${won} of ${runs.length} (need 15)  ${won >= 15 ? 'PASS' : 'FAIL'}; died out ${runs.filter(x => !x.alive).length}`)
  console.log('  gaps', old.map(gap).sort((a, b) => a - b).map(x => x.toFixed(2)).join(' '))
}
J
