#!/usr/bin/env bash
# Runs named settings over several seeds. Usage: sweep.sh <name> <first seed> <seeds> <seconds> <jobs> <<< "label {json}" lines
set -euo pipefail
cd "$(dirname "$0")/.."
out=results/sweep-$1; mkdir -p "$out"
while read -r label json; do
  [ -z "$label" ] && continue
  for s in $(seq "$2" $(($2 + $3 - 1))); do printf '%s\0%s\0%s\0%s\0%s\0' "$s" "$4" "$out/$label-$s.json" "$json" "$label"; done
done | xargs -0 -n 5 -P "$5" bash -c 'node --experimental-strip-types --disable-warning=ExperimentalWarning experiments/explore.ts "$0" "$1" "$2" "$3" > "$2.txt" 2>&1 || true'
node experiments/sweep-table.mjs "$out"
