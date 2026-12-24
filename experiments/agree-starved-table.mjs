/** Who starves in each speed, from what agree-starved.ts printed: deaths, and deaths per 1,000 creature-seconds. Usage: agree-starved-table.mjs <results.jsonl> */
import fs from 'node:fs'
const r = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter((x, _, all) => all.filter(y => y.id === x.id && y.seed === x.seed).length === 2)
for (const id of new Set(r.map(x => x.id))) {
  console.log(id, r.filter(x => x.id === id).length / 2, 'runs: deaths live>fast ratio, there to starve live>fast, chance fast/live')
  const all = (m, f) => r.filter(x => x.id === id && x.mode === m).reduce((a, x) => a + f(x), 0)
  for (const k of ['prey', 'eaten', 'n', 'births']) console.log(' ', k.padEnd(10), (all('fast', x => x[k]) / all('live', x => x[k])).toFixed(2))
  const s = (m, k, i) => r.filter(x => x.id === id && x.mode === m).reduce((a, x) => a + (x.o[k]?.[i] ?? 0), 0)
  for (const k of new Set(r.flatMap(x => Object.keys(x.o)))) { const [a, b, c, d] = [s('live', k, 0), s('fast', k, 0), s('live', k, 1), s('fast', k, 1)]; console.log(' ', k.padEnd(10), `${a}>${b}`.padEnd(12), (b / a).toFixed(2).padEnd(6), `${c}>${d}`.padEnd(16), (b / d / (a / c)).toFixed(2)) }
}
