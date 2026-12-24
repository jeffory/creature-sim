#!/usr/bin/env bash
# Checks that belong to no other script. Criteria, fixed before the run:
#   land      a Shore without spores, 3,000 s, 20 seeds: at least a tenth live ashore in 15; those ashore have at least 10
#             points more muscle than those in the water in 15; at most 2 die out.
#   tides     Tidal pools, an hour, 10 seeds: at least 20% more alive around low tide than around high in 8; none die out.
#   vents     Hot springs, an hour, 10 seeds: at least 40% of creatures beside a vent in 8; none die out.
#   handling  Warm, 1,500 s, 24 seeds, one touch a second: bullied creatures end with a weaker instinct to flee than
#             their untouched twins in 18; at most 2 die out.
#   survival  Every scenario, an hour, 5 seeds: nothing dies out.
# Usage: again.sh <first seed> <jobs>
set -euo pipefail
cd "$(dirname "$0")/.."
s=$1 jobs=$2 out=results/again-$1; mkdir -p "$out"
go() { xargs -P "$jobs" -L 1 node --experimental-strip-types --disable-warning=ExperimentalWarning; }
for i in $(seq "$s" $((s + 19))); do echo "experiments/shore.ts $i 3000 shore {\\\"spores\\\":0}"; done | go > "$out/land.jsonl"
for i in $(seq "$s" $((s + 9))); do echo "experiments/watch.ts tides $i 3600"; echo "experiments/watch.ts vents $i 3600"; done | go > "$out/watch.jsonl"
for i in $(seq "$s" $((s + 23))); do echo "experiments/handle.ts none warm $i 1500 1 near"; echo "experiments/handle.ts bully warm $i 1500 1 near"; done | go > "$out/handle.jsonl"
for id in $(node -e 'console.log([...require("fs").readFileSync("src/view/scenarios.ts", "utf8").matchAll(/\{ id: \x27(\w+)/g)].map(m => m[1]).join(" "))'); do for i in $(seq $((s + 50)) $((s + 54))); do echo "experiments/watch.ts $id $i 3600"; done; done | go > "$out/survival.jsonl"
node - "$out" <<'J' | tee "$out/verdict.txt"
const fs = require('fs'), read = k => fs.readFileSync(`${process.argv[2]}/${k}.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l)).sort((a, b) => a.seed - b.seed)
const say = (name, won, of, need, list) => console.log(`${name}: ${won} of ${of} (need ${need})  ${won >= need ? 'PASS' : 'FAIL'}  ${list.join(' ')}`)
const land = read('land'), gain = x => Math.round(100 * (x.dry.muscle - x.wet.muscle)), dead = land.filter(x => !x.alive).length
say('land, a tenth ashore', land.filter(x => x.alive && x.ashore >= 0.1).length, land.length, 15, land.map(x => x.ashore))
say('land, more muscle', land.filter(x => x.alive && gain(x) >= 10).length, land.length, 15, land.map(gain))
say('land, survives', land.length - dead, land.length, 18, land.map(x => x.alive))
const w = read('watch'), tides = w.filter(x => x.id === 'tides'), vents = w.filter(x => x.id === 'vents')
say('tides, more at low tide', tides.filter(x => x.low >= 1.2 * x.high).length, tides.length, 8, tides.map(x => (x.low / x.high).toFixed(2)))
say('tides, survives', tides.filter(x => x.alive).length, tides.length, 10, tides.map(x => x.alive))
say('vents, crowded', vents.filter(x => x.beside >= 0.4).length, vents.length, 8, vents.map(x => x.beside))
say('vents, survives', vents.filter(x => x.alive).length, vents.length, 10, vents.map(x => x.alive))
const h = read('handle'), twins = h.filter(x => x.arm === 'none').map(x => [x, h.find(y => y.seed === x.seed && y.arm === 'bully')])
say('handling, bolder when bullied', twins.filter(([a, b]) => b.alive && b.flee < a.flee).length, twins.length, 18, twins.map(([a, b]) => `${a.flee?.toFixed(2)}>${b.flee?.toFixed(2)}`))
say('handling, survives', twins.filter(([, b]) => b.alive).length, twins.length, 22, [])
const all = read('survival')
say('survival', all.filter(x => x.alive).length, all.length, all.length, all.filter(x => !x.alive).map(x => `${x.id}-${x.seed}@${x.died}`))
J
