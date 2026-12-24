import type { Vec3 } from './growth.ts'
import type { Creature } from './life.ts'
import type { Rng } from './rng.ts'

/** A rooted growth that only creatures with enough pull can tear off, or something buried in sand, which only muscle can dig out. For those, `tough` is how deep they lie. */
export interface Plant { pos: Vec3; tough: number; buried?: boolean }

/** Toughness of the softest plants: just beyond a bare cell. */
const SOFTEST = 1.5
/** Extra pull that each exposed mouth gives, beyond its bulk. */
const GRIP = 1

/** How tough a plant a creature can tear: its bulk braces it, and mouths grip. */
export const pull = (c: Creature): number =>
  c.form.mouths.length ? c.form.cells + GRIP * c.form.mouths.reduce((n, m) => n + (m.core ? 0 : 1), 0) : 0

/** Depth of sand that each muscle cell can shift. */
const DIG = 10

/** How deep a creature can dig. Without muscle, or a mouth to eat what it finds, not at all. */
export const dig = (c: Creature): number => (c.form.mouths.length ? DIG * c.form.parts.reduce((n, p) => n + p.muscle, 0) : 0)

/** Whether a creature can get at a plant or at something buried. */
export const takes = (c: Creature, p: Plant): boolean => p.tough <= (p.buried ? dig(c) : pull(c))

/** How near a plant the middle of a cell may come. Tough plants are thicker, but never so thick that a mouth, which reaches 1.5, could not. */
export const girth = (tough: number): number => Math.min(1.2, 0.6 + 0.13 * Math.sqrt(tough))

/** Tougher plants are richer, and so is what lies deeper. */
export const plantEnergy = (tough: number): number => 5 + tough

/** Soft plants are common and the toughest rare. */
export const toughness = (toughest: number, rng: Rng): number => SOFTEST * (toughest / SOFTEST) ** rng.next()

/** Average energy of the plants that `toughness` gives. */
export const averagePlant = (toughest: number): number => 5 + (toughest - SOFTEST) / Math.log(toughest / SOFTEST)
