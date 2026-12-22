#!/usr/bin/env bash
# Do darters make swimming evolve? 20 pairs of runs. Usage: darters.sh <first seed>
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf "results/sweep-darters-$1"
./experiments/sweep.sh "darters-$1" "$1" 20 4000 20 <<S
with {"darters":0.5,"foodRate":9}
without {"foodRate":9}
S
node -e '
const fs = require("fs"), d = "results/sweep-darters-" + process.argv[1], from = Number(process.argv[1])
const read = (k, s) => JSON.parse(fs.readFileSync(`${d}/${k}-${s}.json`, "utf8")), pairs = Array.from({ length: 20 }, (_, i) => [read("with", from + i), read("without", from + i)])
const gain = pairs.map(([a, b]) => (a.alive ? a.flagella : 0) - (b.alive ? b.flagella : 0)), won = gain.filter(g => g >= 0.1).length, lost = pairs.filter(([a]) => !a.alive).length
console.log("gain in points", gain.map(g => Math.round(100 * g)).sort((a, b) => a - b).join(" "))
console.log(`1. swimmers evolve: ${won}/20 (need 15)  ${won >= 15 ? "PASS" : "FAIL"}`)
console.log(`2. survivable: ${lost}/20 extinct (at most 2)  ${lost <= 2 ? "PASS" : "FAIL"}`)' "$1"
