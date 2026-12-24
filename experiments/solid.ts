/**
 * What do solid bodies change in live? The same settled population lives on for a while with and without them.
 * Usage: solid.ts <seed> <scenario> <seconds> [share of the floor under weed] [solid, to skip the run without them].
 * Prints, for each: food found and prey eaten a second for each creature,
 * births, deaths, and how many times faster than real time it ran.
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat } from '../src/sim/habitat.ts'
import { Live } from '../src/sim/live.ts'
import { pack, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const seed = Number(process.argv[2]), scenario = process.argv[3], seconds = Number(process.argv[4]), weed = Number(process.argv[5] ?? 0), cache = new AbilityCache()
const plan = SCENARIOS.find(s => s.id === scenario)!
const h = new Habitat(paramsOf(weed ? { ...plan, weed } : plan, seed), seed), f = new FastForward(h, cache)
for (let t = 0; t < 1500; t++) f.step()
const saved = pack(h)
for (const solid of process.argv[6] === 'solid' ? [true] : [false, true]) {
  const x = unpack(saved)
  x.change({ solid })
  const l = new Live(x, cache), all = new Set(x.creatures), before = { ...x.deaths }, births = x.births
  l.run(30)
  const sum = () => [...all].reduce((s, c) => [s[0] + c.eaten - c.sunned - c.hunted, s[1] + c.hunted], [0, 0])
  for (const c of x.creatures) all.add(c)
  const start = sum(), from = performance.now()
  let time = 0
  for (let t = 0; t < seconds; t++) { l.run(1); time += x.creatures.length; for (const c of x.creatures) all.add(c) }
  const end = sum(), took = (performance.now() - from) / 1000
  console.log(JSON.stringify({ scenario, weed, seed, solid, n: Math.round(time / seconds), food: +((end[0] - start[0]) / time).toFixed(3), prey: +((end[1] - start[1]) / time).toFixed(4), births: x.births - births, unsound: x.deaths.unsound - before.unsound, eaten: x.deaths.eaten - before.eaten, speed: +(seconds / took).toFixed(1) }))
  l.dispose()
}
