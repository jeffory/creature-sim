/**
 * Does one population split into branches of family that live side by side but differently? Creatures do not mate, so
 * a lasting branch is as near to a species as they come. Finds the oldest split with at least a tenth of the living on
 * either side, and prints its age and how each branch lives. Spores are off, since they bring back old branches.
 * Usage: species.ts <label> <scenario> <seed> <seconds> ['<settings to change, as JSON>']
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat } from '../src/sim/habitat.ts'
import type { Creature } from '../src/sim/life.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const [label, id] = process.argv.slice(2, 4), [seed, seconds] = process.argv.slice(4, 6).map(Number), more = JSON.parse(process.argv[6] ?? '{}')
const h = new Habitat({ ...paramsOf(SCENARIOS.find(s => s.id === id)!, seed), spores: 0, ...more }, seed), f = new FastForward(h, new AbilityCache())
/** The parent of everyone who ever lived, and when each was born. */
const family = new Map<number, { parent: number; at: number }>()

/** A creature's line of descent, founder first. */
function line(c: Creature): number[] {
  const path = [c.id]
  for (let x = family.get(c.id)!.parent; x; x = family.get(x)!.parent) path.push(x)
  return path.reverse()
}

function split(): { age: number; branches: Creature[][] } | null {
  const least = Math.max(5, 0.1 * h.creatures.length)
  let members = h.creatures.map(c => ({ c, path: line(c) }))
  for (let depth = 0; members.length >= least; depth++) {
    const by = new Map<number, typeof members>()
    for (const m of members) { const k = m.path[depth] ?? -1; by.set(k, [...(by.get(k) ?? []), m]) }
    const [a, b] = [...by].sort((x, y) => y[1].length - x[1].length)
    if (b && b[1].length >= least) return { age: h.time - Math.min(...[a, b].map(([k]) => family.get(k)?.at ?? h.time)), branches: [a, b].map(([, ms]) => ms.map(m => m.c)) }
    if (a[0] < 0) return null
    members = a[1]
  }
  return null
}

for (let t = 0; t < seconds && h.creatures.length; t++) {
  f.step()
  for (const c of h.creatures) if (!family.has(c.id)) family.set(c.id, { parent: c.parent, at: h.time })
}
const s = split(), avg = (cs: Creature[], g: (c: Creature) => number) => +(cs.reduce((sum, c) => sum + g(c), 0) / cs.length).toFixed(2)
console.log(JSON.stringify({
  label, seed, seconds, alive: h.creatures.length, age: Math.round(s?.age ?? 0),
  branches: s?.branches.map(cs => ({ n: cs.length, light: avg(cs, c => +(c.sunned > 0.5 * c.eaten)), prey: avg(cs, c => +(c.hunted > 0.5 * c.eaten)), height: avg(cs, c => c.pos[1]), across: avg(cs, c => c.pos[0]), cells: avg(cs, c => c.body.cells.length), warmth: avg(cs, c => c.genome.warmth) })) ?? [],
}))
