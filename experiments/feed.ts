/**
 * Can feeding by hand change a population? Regular handfuls, in fast-forward so that it can be repeated.
 * feed.ts <none|all|top|floor|corner> <scenario> <seed> <seconds> <seconds between handfuls> ['<settings to change, as JSON>'] [loose|plants|darters|buried] [fast|live]
 * `all` drops each handful somewhere else; the others always at one spot: by the surface, on the floor, or half-way up in a corner.
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat, type Meal, SPRINKLE } from '../src/sim/habitat.ts'
import { Rng } from '../src/sim/rng.ts'
import { bodyTraits, mean } from '../src/sim/stats.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const [arm, scenario, seed, seconds, every, more = '{}', meal = 'loose', speed = 'fast'] = process.argv.slice(2)
const h = new Habitat({ ...paramsOf(SCENARIOS.find(s => s.id === scenario)!, Number(seed)), ...JSON.parse(more) }, Number(seed)), cache = new AbilityCache(), f = speed === 'live' ? new Live(h, cache) : new FastForward(h, cache), rng = new Rng(Number(seed) + 9e5)
const [w, top, d] = h.params.size, spots: Record<string, () => [number, number, number]> = {
  all: () => [rng.next() * w, rng.next() * top, rng.next() * d],
  top: () => [w / 2, top - SPRINKLE, d / 2], floor: () => [w / 2, SPRINKLE, d / 2], corner: () => [w * 0.15, top / 2, d * 0.15],
}
const sum: Record<string, number> = {}
let samples = 0, given = 0
for (let t = 0; t < Number(seconds); t++) {
  if (f instanceof Live) f.run(1); else f.step()
  if (!h.creatures.length) break
  if (arm !== 'none' && t % Number(every) === 0) given += h.feed(spots[arm](), meal as Meal)
  if (t < Number(seconds) * 0.75 || t % 10) continue
  samples++
  const avg = (g: (c: typeof h.creatures[number]) => number) => h.creatures.reduce((s, c) => s + g(c), 0) / h.creatures.length
  const now = { n: h.creatures.length, y: avg(c => c.pos[1]), light: avg(c => c.genome.instincts.light), food: avg(c => c.genome.instincts.food), hunt: avg(c => c.genome.instincts.hunt), ...mean(h.creatures.map(c => bodyTraits(c.body))) } as Record<string, number>
  for (const k in now) sum[k] = (sum[k] ?? 0) + now[k]
}
console.log(JSON.stringify({ arm: arm === 'none' ? arm : `${arm} ${meal}`, scenario: scenario + (more === '{}' ? '' : more), seed: Number(seed), speed, alive: h.creatures.length > 0, given, ...Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, +(v / samples).toFixed(3)])) }))
