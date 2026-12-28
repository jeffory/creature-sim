/**
 * Does life leave the water? Follows a shore in fast-forward and prints, over the last quarter: how many live, the share
 * on dry land, the share of births there, and what bodies are made of on land and in the water.
 * Usage: shore.ts <seed> <seconds> <scenario> ['<settings to change, as JSON>']
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat } from '../src/sim/habitat.ts'
import type { Creature } from '../src/sim/life.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const [seed, seconds] = process.argv.slice(2, 4).map(Number), id = process.argv[4], more = JSON.parse(process.argv[5] ?? '{}'), began = performance.now()
const h = new Habitat({ ...paramsOf(SCENARIOS.find(s => s.id === id)!, seed), ...more }, seed), f = new FastForward(h, new AbilityCache())
const dry: Creature[] = [], wet: Creature[] = []
let n = 0, looks = 0, least = Infinity, first = 0
const share = (cs: Creature[], t: string) => +(cs.reduce((s, c) => s + c.body.cells.filter(x => x.tissue === t).length / c.body.cells.length, 0) / Math.max(1, cs.length)).toFixed(2)
const mean = (cs: Creature[], of: (c: Creature) => number) => +(cs.reduce((s, c) => s + of(c), 0) / Math.max(1, cs.length)).toFixed(2)
for (let t = 0; t < seconds && h.creatures.length; t++) {
  f.step()
  const ashore = h.creatures.filter(c => h.ashore(c.pos))
  if (!first && ashore.length >= 0.1 * h.creatures.length && ashore.length >= 5) first = t
  if (t < seconds * 0.75 || t % 20) continue
  looks++; n += h.creatures.length; least = Math.min(least, h.creatures.length)
  for (const c of h.creatures) (h.ashore(c.pos) ? dry : wet).push(c)
}
const body = (cs: Creature[]) => ({ cells: mean(cs, c => c.body.cells.length), muscle: share(cs, 'muscle'), leaf: share(cs, 'leaf'), armour: share(cs, 'armour'), mouth: share(cs, 'mouth'), eye: share(cs, 'eye'), tail: share(cs, 'flagellum'), dares: mean(cs, c => c.genome.instincts.ashore) })
console.log(JSON.stringify({ id, more, seed, alive: Math.round(n / Math.max(1, looks)), least, ashore: +(dry.length / Math.max(1, dry.length + wet.length)).toFixed(2), first, dried: h.deaths.dried, dry: body(dry), wet: body(wet), s: Math.round((performance.now() - began) / 1000) }))
