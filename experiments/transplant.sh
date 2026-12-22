#!/usr/bin/env bash
# Evolves eight populations in each of four waters, then moves ten creatures between every pair. Usage: transplant.sh <first seed>
set -euo pipefail
cd "$(dirname "$0")/.."
s=$1 d=results/transplant-$1 waters="warm cold shoals reef"; mkdir -p "$d"
go() { xargs -P 16 -L1 node --experimental-strip-types --disable-warning=ExperimentalWarning experiments/transplant.ts; }
for w in $waters; do for i in $(seq 0 7); do echo "evolve $w $((s + i)) 2000 $d/$w-$((s + i)).json"; done; done | go
for to in $waters; do for from in $waters; do for i in $(seq 0 7); do echo "move $d/$from-$((s + (i + 1) % 8)).json $d/$to-$((s + i)).json 600"; done; done; done | go > "$d.jsonl"
node experiments/transplant-table.mjs "$d.jsonl"
