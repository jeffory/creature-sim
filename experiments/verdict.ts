/**
 * Judges the warm/cold experiment from the files written by run.ts.
 * Criteria, fixed before the formal run:
 *  1. Different: a warm/cold pair counts if the distance between its mean visible traits exceeds the
 *     95th percentile of distances between warm runs. Each trait is scaled by its spread across warm runs.
 *     Pass: at least 15 of 20 pairs.
 *  2. Understandable: in the first 300 s the share of deaths from freezing is at least twice as high in
 *     cold as in warm, and falls again by the last quarter as bodies adapt. Pass: at least 15 of 20 pairs.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { distance, spread, TRAITS, type Traits } from '../src/sim/stats.ts'

interface Run { temp: number; seed: number; population: number; traits: Traits | null; early: Record<string, number>; deaths: Record<string, number>; speedup: number; generation: number }
const dir = process.argv[2]
const runs: Run[] = readdirSync(dir).filter(f => /^(warm|cold)-\d+\.json$/.test(f)).map(f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))
const cold = runs.filter(r => r.temp < 10).sort((a, b) => a.seed - b.seed), warm = runs.filter(r => r.temp > 10)
const alive = warm.filter(r => r.traits).map(r => r.traits!)
const scale = spread(alive), control: number[] = []
alive.forEach((a, i) => alive.slice(i + 1).forEach(b => control.push(distance(a, b, scale))))
control.sort((a, b) => a - b)
const limit = control[Math.floor(control.length * 0.95)]
const froze = (d: Record<string, number>) => d.froze / Math.max(1, Object.values(d).reduce((a, b) => a + b, 0))

let different = 0, explained = 0, coated = 0
for (const c of cold) {
  const w = warm.find(r => r.seed === c.seed)!
  const d = c.traits && w.traits ? distance(c.traits, w.traits, scale) : NaN
  const why = froze(c.early) >= 2 * froze(w.early) && froze(c.deaths) < froze(c.early)
  if (d > limit) different++
  if (why) explained++
  if (c.traits && w.traits && c.traits.coat > w.traits.coat + 0.05) coated++
  const show = (r: Run) => r.traits ? `${(2 ** r.traits.size).toFixed(1)} cells, coat ${(100 * r.traits.coat).toFixed(0)}%` : 'extinct'
  console.log(`seed ${c.seed}: distance ${d.toFixed(1)}  warm: ${show(w)}  cold: ${show(c)}  froze early ${(100 * froze(w.early)).toFixed(0)}% warm, ${(100 * froze(c.early)).toFixed(0)}% cold -> ${(100 * froze(c.deaths)).toFixed(0)}% later`)
}
const average = (rs: Run[], k: keyof Traits) => { const v = rs.filter(r => r.traits).map(r => r.traits![k]); return v.reduce((a, b) => a + b, 0) / v.length }
console.log('\ntrait      warm   cold')
for (const k of TRAITS) console.log(k.padEnd(10), average(warm, k).toFixed(2).padStart(5), average(cold, k).toFixed(2).padStart(6))
console.log(`\ncontrol limit ${limit.toFixed(1)} from ${control.length} warm/warm pairs`)
console.log(`1. different: ${different}/${cold.length} (need 15 of 20)  ${different >= 15 ? 'PASS' : 'FAIL'}`)
console.log(`2. explained: ${explained}/${cold.length} (need 15 of 20)  ${explained >= 15 ? 'PASS' : 'FAIL'}`)
console.log(`more insulation in cold: ${coated}/${cold.length}; extinct: ${runs.filter(r => !r.traits).length}; median speed-up ${runs.map(r => r.speedup).sort((a, b) => a - b)[runs.length >> 1].toFixed(0)}x`)
