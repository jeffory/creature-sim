#!/usr/bin/env bash
# The go/no-go experiment: 20 warm/cold pairs and 20 further warm runs as a control, 12 at a time.
set -euo pipefail
cd "$(dirname "$0")/.."
out=results/formal; mkdir -p "$out"
node="node --experimental-strip-types --disable-warning=ExperimentalWarning"
{ for s in $(seq 1 20); do echo "18 $s warm"; echo "4 $s cold"; done; for s in $(seq 21 40); do echo "18 $s warm"; done; } |
  xargs -P 12 -L 1 bash -c "$node experiments/run.ts \$0 \$1 6000 $out/\$2-\$1.json > /dev/null"
$node experiments/verdict.ts "$out" | tee "$out/verdict.txt"
