import type { Vec3 } from './growth.ts'
import type { Habitat } from './habitat.ts'
import type { Creature } from './life.ts'
import { girth, type Plant } from './plants.ts'
import type { Swimmer } from './swim.ts'
import { fits } from './weed.ts'

/** How near the middles of two cells may come, and how much of any overlap is undone at a time. */
const GAP = 1, SOFT = 0.5
/** How far the outer stems of weed bend. As far as a mouth reaches, so that food beside weed is in nobody's way. */
const BEND = 1.5

interface Solid { creature: Creature; swimmer: Swimmer; /** The plant it is making for, which it may lean into. */ plant?: Plant | null }

/** How far a body's cells reach from its core. */
const reach = (c: Creature): number => {
  let most = 0
  for (let i = 0; i < c.form.cells; i++) { const { x, y, z } = c.body.cells[i]; most = Math.max(most, Math.hypot(x, y, z)) }
  return most
}

/**
 * Eases overlapping bodies apart where they overlap most, the heavier one less, and out of plants and weed. It moves
 * them without giving them speed: a shove would be motion that nobody worked for. Nobody is moved through a wall or
 * over the downstream edge.
 */
export function bump(all: readonly Solid[], habitat: Habitat): void {
  const at = all.map(a => a.swimmer.position()), far = all.map(a => reach(a.creature)), cells = new Map<number, Vec3[]>()
  const of = (i: number): Vec3[] => {
    let list = cells.get(i)
    if (!list) {
      const { creature: c, swimmer } = all[i], poses = swimmer.poses()
      cells.set(i, list = [])
      // Asking the physics about each cell would take most of the time spent here, so it is asked once for each part.
      for (let n = 0; n < c.form.cells; n++) {
        const { x, y, z, part } = c.body.cells[n], { pos: p, rot: q } = poses[part]
        const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x)
        list.push([p[0] + x + q.w * tx + q.y * tz - q.z * ty, p[1] + y + q.w * ty + q.z * tx - q.x * tz, p[2] + z + q.w * tz + q.x * ty - q.y * tx])
      }
    }
    return list
  }
  const move = (k: number, by: Vec3): void => {
    const goal: Vec3 = [at[k][0] + by[0], at[k][1], at[k][2]]
    if (habitat.parted(at[k], goal) || habitat.sweptAway(goal)) by[0] = 0
    all[k].swimmer.shift(by)
    for (const x of of(k)) { x[0] += by[0]; x[1] += by[1]; x[2] += by[2] }
    for (let n = 0; n < 3; n++) at[k][n] += by[n]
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
    for (const [k, s] of [[i, -push * share], [j, push * (1 - share)]] as const) move(k, [way[0] * s, way[1] * s, way[2] * s])
  }
  const plants = habitat.plants.filter(p => !p.buried && !habitat.dry(p.pos)), { weed } = habitat.params
  for (let i = 0; i < all.length; i++) {
    for (const plant of plants) {
      const p = at[i], q = plant.pos, room = girth(plant.tough), limit = far[i] + room
      if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 >= limit ** 2 || plant === all[i].plant || habitat.parted(p, q)) continue
      let least = room, from: Vec3 | null = null
      for (const c of of(i)) { const d = Math.hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2]); if (d < least) { least = d; from = c } }
      if (!from) continue
      const s = SOFT * (room - least) / Math.max(least, 1e-3)
      move(i, least < 1e-3 ? [SOFT * room, 0, 0] : [(from[0] - q[0]) * s, (from[1] - q[1]) * s, (from[2] - q[2]) * s])
    }
    if (!weed.length || fits(all[i].creature)) continue
    for (const w of weed) {
      const r = w.r - BEND
      if (Math.hypot(at[i][0] - w.x, at[i][2] - w.z) >= far[i] + r) continue
      let least = r, from: Vec3 | null = null
      for (const c of of(i)) { const d = Math.hypot(c[0] - w.x, c[2] - w.z); if (d < least) { least = d; from = c } }
      if (!from) continue
      const s = SOFT * (r - least) / Math.max(least, 1e-3)
      move(i, [(from[0] - w.x) * s, 0, (from[2] - w.z) * s])
    }
  }
}

const weight = ({ swimmer }: Solid): number => swimmer.body.parts.reduce((sum, p) => sum + p.mass, 0)
