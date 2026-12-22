/**
 * How much food does fast-forward find compared with live? Both start from the same settled population: two live runs
 * and four fast ones. The first half minute is not counted, since live first eats down what fast-forward leaves lying. Usage: agree-food.ts <seed> '<settings as JSON>'
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import type { Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

await initPhysics()
const seed = Number(process.argv[2]), params = { ...TANK, ...JSON.parse(process.argv[3] ?? '{}') }, cache = new AbilityCache(), settling = 30, seconds = 60
const h = new Habitat(params, seed), f = new FastForward(h, cache)
for (let t = 0; t < 2000 && h.creatures.length; t++) f.step()
function forage(live: boolean, r: number): { food: number; births: number } {
  const x = new Habitat({ ...params, founders: 0 }, seed)
  x.time = h.time; x.food = h.food.map(p => [...p]); x.plants = h.plants.map(p => ({ ...p, pos: [...p.pos] }))
  x.creatures = h.creatures.map(c => Object.assign(Object.create(Object.getPrototypeOf(c)), c, { pos: [...c.pos], eaten: 0, sunned: 0, hunted: 0 }) as Creature)
  Object.assign(x, { nextId: 1e6, rng: new Rng(seed * 10 + r) })
  const all = new Set(x.creatures), l = live ? new Live(x) : null, g = new FastForward(x, cache)
  const found = () => [...all].reduce((s, c) => s + c.eaten - c.sunned - c.hunted, 0)
  let before = 0, births = 0, time = 0
  for (let t = 0; t < settling + seconds; t++) {
    if (t === settling) { before = found(); births = x.births }
    if (l) l.run(1); else g.step()
    for (const c of x.creatures) all.add(c)
    if (t >= settling) time += x.creatures.length
  }
  l?.dispose()
  return { food: (found() - before) / Math.max(1, time), births: x.births - births }
}
const mean = (live: boolean, runs: number) => {
  const all = Array.from({ length: runs }, (_, r) => forage(live, r))
  return { food: all.reduce((s, x) => s + x.food, 0) / runs, births: all.reduce((s, x) => s + x.births, 0) / runs }
}
if (h.creatures.length) {
  const live = mean(true, 2), fast = mean(false, 4)
  console.log(JSON.stringify({ seed, light: params.light, coldBlood: params.coldBlood, n: h.creatures.length, food: +(fast.food / live.food).toFixed(3), births: +(fast.births / live.births).toFixed(3) }))
}
