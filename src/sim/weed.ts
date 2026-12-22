import type { Vec3 } from './growth.ts'
import type { Creature } from './life.ts'
import type { Rng } from './rng.ts'

/** A round clump of weed reaching from the bottom to the surface. */
export interface Weed { x: number; z: number; r: number }

/** The most cells a creature can have and still slip between the stems. */
export const GAP = 1
const CLUMPS = 8

const area = (weed: Weed[]) => weed.reduce((sum, w) => sum + Math.PI * w.r ** 2, 0)

export const inWeed = (p: Vec3, weed: Weed[]): boolean => weed.some(w => Math.hypot(p[0] - w.x, p[2] - w.z) < w.r)
export const fits = (c: Creature): boolean => c.form.cells <= GAP
export const weedVolume = (depth: number, weed: Weed[]): number => area(weed) * depth

/** Scatters clumps that together cover a share of the floor. */
export function plantWeed(size: Vec3, share: number, rng: Rng): Weed[] {
  const r = Math.sqrt(share * size[0] * size[2] / (CLUMPS * Math.PI)), weed: Weed[] = []
  for (let tries = 0; share > 0 && weed.length < CLUMPS; tries++) {
    if (tries > 1_000_000) throw new Error(`No room for weed over ${share} of the floor`)
    // Early clumps can leave no gap wide enough for the last ones, so start over.
    if (tries % 10_000 === 10_000 - 1) weed.length = 0
    const w = { x: rng.range(r, size[0] - r), z: rng.range(r, size[2] - r), r }
    if (weed.every(o => Math.hypot(o.x - w.x, o.z - w.z) >= 2 * r)) weed.push(w)
  }
  return weed
}

/** Moves a point up to `distance` towards the nearest clump. */
export function towardsWeed(p: Vec3, weed: Weed[], distance: number): void {
  const gap = (w: Weed) => Math.hypot(p[0] - w.x, p[2] - w.z) - w.r
  const w = weed.reduce((a, b) => gap(b) < gap(a) ? b : a), d = Math.hypot(p[0] - w.x, p[2] - w.z)
  const t = Math.min(1, distance / Math.max(d, 1e-6))
  p[0] += (w.x - p[0]) * t
  p[2] += (w.z - p[2]) * t
}

/** Puts a point back outside any clump it has strayed into. */
export function outOfWeed(p: Vec3, weed: Weed[]): void {
  for (const w of weed) {
    const dx = p[0] - w.x, dz = p[2] - w.z, d = Math.hypot(dx, dz)
    if (d >= w.r) continue
    const push = d > 1e-6 ? w.r / d : 0
    p[0] = push ? w.x + dx * push : w.x + w.r
    p[2] = w.z + dz * push
  }
}
