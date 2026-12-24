/**
 * Follows any scenario in fast-forward and prints, not counting the first third: how many live, how many around low tide
 * and around high, the share beside a hot vent, and whether all died out. Usage: watch.ts <scenario> <seed> <seconds>
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat } from '../src/sim/habitat.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const id = process.argv[2], [seed, seconds] = process.argv.slice(3, 5).map(Number)
const h = new Habitat(paramsOf(SCENARIOS.find(s => s.id === id)!, seed), seed), f = new FastForward(h, new AbilityCache())
/** How near a vent counts as beside it: about as far as its warmth reaches. */
const BESIDE = 5
let n = 0, looks = 0, low = 0, lows = 0, high = 0, highs = 0, beside = 0, least = Infinity
for (let t = 0; t < seconds && h.creatures.length; t++) {
  f.step()
  if (t < seconds / 3 || t % 10) continue
  const alive = h.creatures.length, out = h.params.tide ? (1 - h.surface / h.brim) / h.params.tide : 0
  looks++; n += alive; least = Math.min(least, alive)
  if (out > 0.75) { lows++; low += alive } else if (out < 0.25) { highs++; high += alive }
  beside += h.creatures.filter(c => h.vents().some(v => Math.hypot(c.pos[0] - v[0], c.pos[2] - v[2]) < BESIDE)).length
}
console.log(JSON.stringify({ id, seed, alive: h.creatures.length, mean: +(n / looks).toFixed(1), least, low: +(low / lows).toFixed(1), high: +(high / highs).toFixed(1), beside: +(beside / n).toFixed(2), died: h.creatures.length ? 0 : h.time }))
