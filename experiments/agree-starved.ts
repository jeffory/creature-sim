/**
 * Who starves in each speed? Grows a habitat for 1,000 s in fast-forward, then runs it on in both speeds and counts those
 * who starve by age, by how grown they are and by how they lived, with how many of each there were to starve.
 * Usage: agree-starved.ts <seed> <scenario>
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat } from '../src/sim/habitat.ts'
import type { Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { pack, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'
await initPhysics()
const seed = Number(process.argv[2]), id = process.argv[3], cache = new AbilityCache()
const h = new Habitat(paramsOf(SCENARIOS.find(s => s.id === id)!, seed), seed), f = new FastForward(h, cache)
for (let t = 0; t < 1000; t++) f.step()
const saved = pack(h)
const groups = (c: Creature): string[] => [
  c.age < 20 ? 'age<20' : c.age < 60 ? 'age<60' : c.age < 150 ? 'age<150' : 'age>150', c.adult ? 'grown' : 'growing',
  c.form.cells < 4 ? 'cells<4' : c.form.cells < 12 ? 'cells<12' : 'cells>12', cache.now(c).speed < 0.15 ? 'slow' : cache.now(c).speed < 0.4 ? 'middling' : 'quick',
  c.eaten === 0 ? 'never ate' : c.sunned > c.eaten / 2 ? 'lit' : c.hunted > c.eaten / 2 ? 'hunter' : 'grazer', c.genome.instincts.hunt > 0 ? 'hunts' : 'no hunt', c.form.mouths.length ? 'mouth' : 'no mouth']
for (const mode of ['live', 'fast']) {
  let prey = 0
  const x = unpack(saved), l = mode === 'live' ? new Live(x, cache) : null, g = new FastForward(x, cache), o: Record<string, [number, number]> = {}
  const were = new Map<Creature, number>()
  const apply = x.apply.bind(x)
  let on = false
  x.apply = (c, out) => { if (on && out.death === 'starved') for (const k of ['all', ...groups(c)]) (o[k] ??= [0, 0])[0]++; return apply(c, out) }
  for (let t = 0; t < 150; t++) {
    on = t >= 50
    if (l) l.run(1); else g.step()
    for (const c of x.creatures) { if (on) prey += c.hunted - (were.get(c) ?? c.hunted); were.set(c, c.hunted) }
    if (on && t % 5 === 0) for (const c of x.creatures) for (const k of ['all', ...groups(c)]) (o[k] ??= [0, 0])[1] += 5
  }
  console.log(JSON.stringify({ id, seed, mode, prey, eaten: x.deaths.eaten, n: x.creatures.length, births: x.births, o })); l?.dispose()
}
