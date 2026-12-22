/** Medians of what feed.ts printed. Usage: feed-table.mjs <results.jsonl> */
import fs from 'node:fs'
const r = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse)
const med = v => { const s = v.filter(Number.isFinite).sort((a, b) => a - b), m = s.length; return m ? +((s[(m - 1) >> 1] + s[m >> 1]) / 2).toFixed(2) : NaN }
for (const sc of new Set(r.map(x => x.scenario))) {
  console.log(sc)
  console.table(Object.fromEntries([...new Set(r.map(x => x.arm))].map(a => { const q = r.filter(x => x.scenario === sc && x.arm === a); return [a, { runs: q.length, extinct: q.filter(x => !x.alive).length, ...Object.fromEntries(['given', 'n', 'y', 'size', 'light', 'food', 'hunt', 'flagella', 'mouths', 'muscle', 'sprawl'].map(k => [k, med(q.map(x => x[k]))])) }] })))
}
