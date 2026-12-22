/**
 * Judges whether swallowing makes bodies grow. Criteria, fixed before any run:
 *  1. Bigger: average body size (geometric mean of adult cells over the last quarter) at least doubles compared
 *     with the same water and seed without swallowing. Pass: at least 15 of 20 pairs.
 *  2. Survivable: at most 2 of 20 swallowing runs go extinct.
 * Also reported, but not part of the verdict: whether a run ends split into hunters and grazers, meaning that at least a
 * tenth have a gape of 0.4 or more, at least a tenth one below 0.2, and the first average 1.5 times the cells of the second.
 */
import { readdirSync, readFileSync } from 'node:fs'
import type { Traits } from '../src/sim/stats.ts'
interface Run { seed: number; population: number; traits: Traits | null; deaths: Record<string, number>; instincts: Record<string, number>; invest: number; gapes?: [cells: number, gape: number][] }
const dir = process.argv[2]
const load = (kind: string) => new Map(readdirSync(dir).filter(f => f.startsWith(kind + '-') && f.endsWith('.json'))
  .map(f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Run).sort((a, b) => a.seed - b.seed).map(r => [r.seed, r]))
const off = load('peace'), on = load('swallow')
let bigger = 0, extinct = 0, splits = 0
function split(gapes: [number, number][]): string {
  const wide = gapes.filter(g => g[1] >= 0.4), narrow = gapes.filter(g => g[1] < 0.2)
  const cells = (g: [number, number][]) => g.reduce((s, x) => s + x[0], 0) / Math.max(1, g.length)
  if (Math.min(wide.length, narrow.length) < 0.1 * gapes.length || cells(wide) < 1.5 * cells(narrow)) return ''
  splits++
  return `, SPLIT: ${wide.length} hunters of ${cells(wide).toFixed(1)} cells, ${narrow.length} grazers of ${cells(narrow).toFixed(1)}`
}
for (const [seed, s] of on) {
  const p = off.get(seed)!
  if (!s.traits || !s.population) { extinct++; console.log(`seed ${seed}: swallowing run went extinct`); continue }
  const a = 2 ** p.traits!.size, b = 2 ** s.traits.size, total = Object.values(s.deaths).reduce((x, y) => x + y, 0)
  if (b >= 2 * a) bigger++
  console.log(`seed ${seed}: ${a.toFixed(1)} -> ${b.toFixed(1)} cells, population ${p.population} -> ${s.population}, eaten ${(100 * s.deaths.eaten / total).toFixed(0)}% of deaths, ${JSON.stringify(s.instincts)} gift ${s.invest}${split(s.gapes ?? [])}`)
}
const need = Math.ceil(on.size * 0.75), may = Math.floor(on.size * 0.1)
console.log(`\n1. bigger: ${bigger}/${on.size} (need ${need})  ${bigger >= need ? 'PASS' : 'FAIL'}`)
console.log(`2. survivable: ${extinct}/${on.size} extinct (at most ${may})  ${extinct <= may ? 'PASS' : 'FAIL'}`)
console.log(`Split into hunters and grazers (report only): ${splits}/${on.size}`)
