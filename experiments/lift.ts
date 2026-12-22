/**
 * What happens when the wall between a warm and a cold half is lifted? Each side evolves alone for some time, then
 * the wall goes and every creature is followed by which side its ancestors came from.
 * Usage: lift.ts <seed> [seconds apart] [seconds together] [keep the contrast: 1 or 0]
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import type { Creature } from '../src/sim/life.ts'
import { bodyTraits } from '../src/sim/stats.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

await initPhysics()
const [seed, apart = 2000, together = 1000, keep = 1] = process.argv.slice(2).map(Number)
const h = new Habitat({ ...TANK, coldBlood: true, plants: 0.5, biting: true, light: 0.3, temp: 11, contrast: 14, wall: true, foodRate: 9 }, seed)
const f = new FastForward(h, new AbilityCache()), from = new Map<number, 'warm' | 'cold'>()
const tell = (cs: Creature[]) => ({ n: cs.length, cells: +(cs.reduce((s, c) => s + c.body.cells.length, 0) / Math.max(1, cs.length)).toFixed(1), coat: +(cs.reduce((s, c) => s + bodyTraits(c.body).coat, 0) / Math.max(1, cs.length)).toFixed(2) })
const sides = () => ({ warm: tell(h.creatures.filter(c => from.get(c.id) === 'warm')), cold: tell(h.creatures.filter(c => from.get(c.id) === 'cold')) })
for (let t = 0; t < apart; t++) f.step()
for (const c of h.creatures) from.set(c.id, h.rightOf(c.pos) ? 'cold' : 'warm')
const before = sides()
h.change({ wall: false, ...(keep ? {} : { contrast: 0 }) })
for (let t = 0; t < together && h.creatures.length; t++) { f.step(); for (const c of h.creatures) if (!from.has(c.id)) from.set(c.id, from.get(c.parent)!) }
const after = sides(), mid = h.params.size[0] / 2
const abroad = { warmInCold: h.creatures.filter(c => from.get(c.id) === 'warm' && c.pos[0] > mid).length, coldInWarm: h.creatures.filter(c => from.get(c.id) === 'cold' && c.pos[0] <= mid).length }
console.log(JSON.stringify({ seed, keep, before, after, abroad }))
