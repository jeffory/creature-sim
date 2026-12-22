#!/usr/bin/env bash
# The go/no-go experiment: 20 warm/cold pairs and 20 further warm runs as a control, 20 at a time.
# Usage: formal.sh [first seed, default 1]
set -euo pipefail
cd "$(dirname "$0")/.."
first=${1:-1}; out=results/formal-$first; mkdir -p "$out"
node="node --experimental-strip-types --disable-warning=ExperimentalWarning"
{ for s in $(seq "$first" $((first + 19))); do echo "18 $s warm"; echo "4 $s cold"; done; for s in $(seq $((first + 20)) $((first + 39))); do echo "18 $s warm"; done; } |
  xargs -P 20 -L 1 bash -c "$node experiments/run.ts \$0 \$1 6000 $out/\$2-\$1.json > /dev/null"
$node experiments/verdict.ts "$out" | tee "$out/verdict.txt"
