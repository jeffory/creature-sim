/** Sums the runs of `agree-shore.ts` and gives fast-forward as a share of live. Usage: agree-shore-table.mjs <file> */
import { readFileSync } from 'node:fs'
const runs = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter((r, _, all) => all.filter(o => o.id === r.id && o.seed === r.seed).length === 2)
for (const id of [...new Set(runs.map(r => r.id))]) {
  const of = (mode, k) => runs.filter(r => r.id === id && r.mode === mode).reduce((s, r) => s + (r[k] ?? r.died[k] ?? 0), 0), pairs = runs.filter(r => r.id === id).length / 2
  console.log(id, `${pairs} runs:`, ['n', 'ashore', 'wetFood', 'dryFood', 'lyingWet', 'lyingDry', 'births', 'starved', 'old age', 'eaten', 'dried', 'unsound', 'overheated', 'froze'].map(k => `${k} ${of('live', k)}>${of('fast', k)} ${(of('fast', k) / of('live', k)).toFixed(2)}`).join(', '))
}
