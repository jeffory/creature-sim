#!/usr/bin/env bash
# Does the page name species where creatures live differently, and not where they all live alike? Criteria, fixed before
# the run, over 3,000 seconds: in 8 of 10 Warm habitats nothing is ever named beyond the first species; in 8 of 10 Food
# webs, and in 8 of 10 Divided ones, two species or more, each of at least 5, are alive at the end.
# Usage: named.sh <first seed>
set -euo pipefail
cd "$(dirname "$0")/.."
out=results/named-$1.jsonl; mkdir -p results
for s in $(seq "$1" $(($1 + 9))); do for id in web divided warm; do printf '%s\0' "$id" "$s" 3000; done; done |
  xargs -0 -n 3 -P 18 node --experimental-strip-types --disable-warning=ExperimentalWarning experiments/named.ts > "$out"
node - "$out" <<'J'
const r = require('fs').readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse)
for (const id of ['warm', 'web', 'divided']) {
  const runs = r.filter(x => x.id === id), many = x => x.ways.filter(w => parseInt(w) >= 5).length
  const won = runs.filter(x => (id === 'warm' ? x.named === 1 : many(x) >= 2)).length
  console.log(`${id}: ${won} of ${runs.length} (need 8)  ${won >= 8 ? 'PASS' : 'FAIL'}; living ${runs.map(many).join(' ')}; named ${runs.map(x => x.named).join(' ')}`)
}
J
