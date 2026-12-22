/** One evolution run in fast-forward. Usage: run.ts <temp> <seed> <seconds> [out.json] [swallow|peace] [weed].
 * The sixth argument, if given, is the share of the floor planted with weed. The fifth selects the hunting experiment's water: twice the food, so that populations are large enough
 * to survive hunting, with or without swallowing, and founders with half-open mouths. Prints one JSON line. */
import { writeFileSync } from 'node:fs'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import type { Creature } from '../src/sim/life.ts'
import { bodyTraits, mean, type Traits } from '../src/sim/stats.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { plantWeed } from '../src/sim/weed.ts'
import { Rng } from '../src/sim/rng.ts'

await initPhysics()
const [temp, seed, seconds] = process.argv.slice(2, 5).map(Number)
const hunting = process.argv[6], weed = plantWeed(TANK.size, Number(process.argv[7] ?? 0), new Rng(seed))
const h = new Habitat({ ...TANK, temp, weed, ...(hunting && { foodRate: 12, swallowing: hunting === 'swallow' }) }, seed, hunting ? { ...ancestor(), gape: 0.5, instincts: { ...ancestor().instincts, hunt: 0.3 } } : ancestor()), cache = new AbilityCache(), f = new FastForward(h, cache)
const samples: Traits[] = [], history: (Traits & { time: number; population: number })[] = [], started = performance.now()
/** Deaths while the ancestor's body is still common, before adaptation. */
let early = { ...h.deaths }
let late = { ...h.deaths }
for (let t = 1; t <= seconds && h.creatures.length; t++) {
  f.step()
  if (t === 300) early = { ...h.deaths }
  if (t === Math.floor(seconds * 0.75)) late = { ...h.deaths }
  if (t % 100 === 0) {
    const m = mean(h.creatures.map(c => bodyTraits(c.body)))
    history.push({ time: t, population: h.creatures.length, ...m })
    // The verdict uses the last quarter of the run, averaged, so one lucky moment cannot decide it.
    if (t > seconds * 0.75) samples.push(m)
  }
}
const deaths = Object.fromEntries(Object.entries(h.deaths).map(([k, v]) => [k, v - late[k as keyof typeof late]]))
const wall = (performance.now() - started) / 1000
const commonest = new Map<string, { n: number; genome: unknown }>()
for (const c of h.creatures) {
  const k = JSON.stringify(c.body), e = commonest.get(k)
  if (e) e.n++; else commonest.set(k, { n: 1, genome: c.genome })
}
const average = (f: (c: Creature) => number) => h.creatures.reduce((s, c) => s + f(c), 0) / Math.max(1, h.creatures.length)
const instincts = Object.fromEntries((['food', 'comfort', 'hunt', 'flee', 'restraint'] as const).map(k => [k, +average(c => c.genome.instincts[k]).toFixed(2)]))
const result = {
  instincts, gape: +average(c => c.genome.gape).toFixed(2), gapes: h.creatures.map(c => [c.body.cells.length, +c.genome.gape.toFixed(2)]), invest: +average(c => c.genome.invest).toFixed(1),
  temp, seed, seconds, population: h.creatures.length, traits: samples.length ? mean(samples) : null, early, deaths, history,
  generation: Math.max(0, ...h.creatures.map(c => c.generation)), speedup: seconds / wall, trials: cache.trials,
  bodies: [...commonest.values()].sort((a, b) => b.n - a.n).slice(0, 4),
}
if (process.argv[5]) writeFileSync(process.argv[5], JSON.stringify(result))
const { history: _h, bodies: _b, gapes: _g, traits, ...brief } = result
console.log(JSON.stringify({ ...brief, traits: traits && Object.fromEntries(Object.entries(traits).map(([k, v]) => [k, +v.toFixed(2)])), speedup: Math.round(result.speedup) }))
