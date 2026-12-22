/** Averages of `agree-steer.ts` over its seeds: energy from prey, or from food where nothing hunts. */
import fs from 'node:fs'
const runs = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => JSON.parse(l)), mean = (q, k) => q.reduce((a, x) => a + x[k], 0) / q.length
for (const name of new Set(runs.map(r => r.name))) {
  const q = runs.filter(r => r.name === name), k = /bite|swallow/.test(name) ? 'Prey' : 'Food', live = mean(q, 'live' + k), fast = mean(q, 'fast' + k)
  console.log(name.padEnd(44), k, 'live', live.toFixed(2), 'fast', fast.toFixed(2), 'ratio', (fast / live).toFixed(2))
}
