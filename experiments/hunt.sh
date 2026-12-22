#!/usr/bin/env bash
# Swallowing experiment. Usage: hunt.sh <first seed> <pairs> <seconds> [share of floor under weed]
set -euo pipefail
cd "$(dirname "$0")/.."
first=$1 pairs=$2 seconds=$3 weed=${4:-0}; out=results/hunt-$first; mkdir -p "$out"
node="node --experimental-strip-types --disable-warning=ExperimentalWarning"
for s in $(seq "$first" $((first + pairs - 1))); do echo "$s swallow"; echo "$s peace"; done |
  xargs -P 20 -L 1 bash -c "$node experiments/run.ts 18 \$0 $seconds $out/\$1-\$0.json \$1 $weed > /dev/null"
$node experiments/hunt-verdict.ts "$out" | tee "$out/verdict.txt"
