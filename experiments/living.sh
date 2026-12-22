#!/usr/bin/env bash
# Does living water (cold blood, light, tough plants, biting) make bodies grow? Criteria, fixed before the run and
# the same as for swallowing: size at least doubles in 15 of 20 pairs, and at most 2 of 20 die out. Spores are off,
# since they would hide extinctions. The other half of each pair is plain water. Usage: living.sh <first seed>
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf "results/sweep-living-$1"
./experiments/sweep.sh "living-$1" "$1" 20 4000 20 <<'S'
plain {}
living {"coldBlood":true,"light":0.3,"plants":0.5,"biting":true}
S
node - "results/sweep-living-$1" <<'J'
const fs = require('fs'), dir = process.argv[2], load = k => fs.readdirSync(dir).filter(f => f.startsWith(k) && f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(`${dir}/${f}`)))
const plain = new Map(load('plain').map(r => [r.seed, r])), living = load('living')
const alive = living.filter(r => r.alive), ratios = alive.map(r => r.cells / plain.get(r.seed).cells).sort((a, b) => a - b), big = ratios.filter(x => x >= 2).length
console.log('growth', ratios.map(x => x.toFixed(1)).join(' '))
console.log(`1. bigger: ${big}/${living.length} (need 15)  ${big >= 15 ? 'PASS' : 'FAIL'}`)
console.log(`2. survivable: ${living.length - alive.length}/${living.length} extinct (at most 2)  ${living.length - alive.length <= 2 ? 'PASS' : 'FAIL'}`)
J
