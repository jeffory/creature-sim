/**
 * Do live physics and fast-forward tell the same story in living water? Both start from the same evolved population
 * and run for a while; each prints its size, and where energy and deaths come from.
 * Usage: agree-living.ts <seed> [seconds to compare]
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import type { Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

await initPhysics()
const seed = Number(process.argv[2]), seconds = Number(process.argv[3] ?? 90), cache = new AbilityCache()
const params = { ...TANK, coldBlood: true, light: 0.2, plants: 0.5, biting: true }
const h = new Habitat(params, seed), f = new FastForward(h, cache)
for (let t = 0; t < 2000 && h.creatures.length; t++) f.step()
const copy = (r: number) => {
  const x = new Habitat({ ...params, founders: 0 }, 1000 + r)
  x.time = h.time; x.food = h.food.map(p => [...p]); x.plants = h.plants.map(p => ({ ...p, pos: [...p.pos] }))
  x.creatures = h.creatures.map(c => Object.assign(Object.create(Object.getPrototypeOf(c)), c, { pos: [...c.pos], eaten: 0, spent: 0, sunned: 0, hunted: 0 }) as Creature)
  Object.assign(x, { nextId: 1e6, rng: new Rng(seed * 10 + r) })
  return x
}
for (const mode of ['live', 'fast', 'fast']) {
  const x = copy(mode === 'live' ? 0 : 1), all = new Set(x.creatures), n0 = x.creatures.length, cells0 = x.creatures.reduce((s, c) => s + c.form.cells, 0)
  const started = performance.now(), l = mode === 'live' ? new Live(x) : null, g = new FastForward(x, cache)
  for (let t = 0; t < seconds; t++) { if (l) l.run(1); else g.step(); for (const c of x.creatures) all.add(c) }
  l?.dispose()
  const sum = (k: 'eaten' | 'spent' | 'sunned' | 'hunted') => [...all].reduce((s, c) => s + c[k], 0), per = (v: number) => +(v / seconds / n0).toFixed(3)
  const deaths = Object.fromEntries(Object.entries(x.deaths).filter(([, v]) => v))
  console.log(JSON.stringify({ seed, mode, from: n0, to: x.creatures.length, cells: `${(cells0 / n0).toFixed(1)}>${(x.creatures.reduce((s, c) => s + c.form.cells, 0) / Math.max(1, x.creatures.length)).toFixed(1)}`, births: x.births, light: per(sum('sunned')), prey: per(sum('hunted')), other: per(sum('eaten') - sum('sunned') - sum('hunted')), spent: per(sum('spent')), deaths, speed: Math.round(seconds * 1000 / (performance.now() - started)) }))
  if (mode === 'fast') break
}
