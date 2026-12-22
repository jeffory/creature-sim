import type { Vec3 } from './growth.ts'
import type { Rng } from './rng.ts'

/** Small food that swims away from whoever comes near. `way` is where it is heading. */
export interface Darter { pos: Vec3; speed: number; way: Vec3 }

const SLOWEST = 0.35
/** How near a creature may come before a darter flees it. */
export const SHY = 3
/** Creatures leave alone any darter faster than this share of their own speed. */
export const MARGIN = 0.85
/** Average seconds a darter lives if nobody catches it. */
export const DARTER_LIFE = 60
/** Share of its top speed at which an untroubled darter idles about. */
const IDLE = 0.3

/** Faster darters are richer. */
export const darterEnergy = (speed: number): number => 4 + 12 * speed ** 2

/** Slow darters are common and the fastest rare. */
export const swiftness = (swiftest: number, rng: Rng): number => SLOWEST * (swiftest / SLOWEST) ** rng.next()

/** Average energy of the darters that `swiftness` gives. */
export const averageDarter = (swiftest: number): number => 4 + 6 * (swiftest ** 2 - SLOWEST ** 2) / Math.log(swiftest / SLOWEST)

/** Any direction, all equally likely. */
export function anyWay(rng: Rng): Vec3 {
  const y = rng.range(-1, 1), a = rng.range(0, 2 * Math.PI), r = Math.sqrt(1 - y * y)
  return [r * Math.cos(a), y, r * Math.sin(a)]
}

/** Moves a darter on, away from the nearest creature if one is close. Keeping it in the water is up to the caller. */
export function dart(d: Darter, near: readonly Vec3[], seconds: number, rng: Rng): void {
  let best = SHY ** 2, from: Vec3 | null = null
  for (const p of near) {
    const gap = (p[0] - d.pos[0]) ** 2 + (p[1] - d.pos[1]) ** 2 + (p[2] - d.pos[2]) ** 2
    if (gap < best) { best = gap; from = p }
  }
  if (from) {
    const n = Math.max(1e-6, Math.sqrt(best))
    d.way = [(d.pos[0] - from[0]) / n, (d.pos[1] - from[1]) / n, (d.pos[2] - from[2]) / n]
  } else if (rng.chance(1 - Math.exp(-seconds / 5))) d.way = anyWay(rng)
  const step = d.speed * (from ? 1 : IDLE) * seconds
  for (let k = 0; k < 3; k++) d.pos[k] += d.way[k] * step
}
