import type { Vec3 } from './growth.ts'
import type { Habitat } from './habitat.ts'
import type { Creature } from './life.ts'
import type { Swimmer } from './swim.ts'

/** How near the middles of two cells may come, and how much of any overlap is undone at a time. */
const GAP = 1, SOFT = 0.5

interface Solid { creature: Creature; swimmer: Swimmer }

/** How far a body's cells reach from its core. */
const reach = (c: Creature): number => {
  let most = 0
  for (let i = 0; i < c.form.cells; i++) { const { x, y, z } = c.body.cells[i]; most = Math.max(most, Math.hypot(x, y, z)) }
  return most
}

/**
 * Eases overlapping bodies apart where they overlap most, the heavier one less. It moves them without giving them
 * speed: a shove would be motion that nobody worked for. Nobody is moved through a wall or over the downstream edge.
 */
export function bump(all: readonly Solid[], habitat: Habitat): void {
  const at = all.map(a => a.swimmer.position()), far = all.map(a => reach(a.creature)), cells = new Map<number, Vec3[]>()
  const of = (i: number): Vec3[] => {
    let list = cells.get(i)
    if (!list) {
      const { creature: c, swimmer } = all[i]
      cells.set(i, list = c.body.cells.slice(0, c.form.cells).map(x => swimmer.point(x.part, [x.x, x.y, x.z])))
    }
    return list
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    if (habitat.parted(at[i], at[j])) continue
    const p = at[i], q = at[j], limit = far[i] + far[j] + GAP
    if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 >= limit ** 2) continue
    let least = GAP ** 2, from: Vec3 | null = null, to: Vec3 | null = null
    for (const a of of(i)) for (const b of of(j)) {
      const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
      if (d < least) { least = d; from = a; to = b }
    }
    if (!from || !to) continue
    // Two in the very same spot part along a direction of their own.
    let way: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], d = Math.sqrt(least)
    if (d < 1e-3) { const a = all[i].creature.id * 2.4 + all[j].creature.id; way = [Math.cos(a), 0, Math.sin(a)]; d = 1 }
    const push = SOFT * (GAP - Math.sqrt(least)) / d, mine = weight(all[i]), other = weight(all[j]), share = other / (mine + other)
    for (const [k, s] of [[i, -push * share], [j, push * (1 - share)]] as const) {
      const by: Vec3 = [way[0] * s, way[1] * s, way[2] * s]
      const goal: Vec3 = [at[k][0] + by[0], at[k][1], at[k][2]]
      if (habitat.parted(at[k], goal) || habitat.sweptAway(goal)) by[0] = 0
      all[k].swimmer.shift(by)
      for (const x of of(k)) { x[0] += by[0]; x[1] += by[1]; x[2] += by[2] }
      for (let n = 0; n < 3; n++) at[k][n] += by[n]
    }
  }
}

const weight = ({ swimmer }: Solid): number => swimmer.body.parts.reduce((sum, p) => sum + p.mass, 0)
