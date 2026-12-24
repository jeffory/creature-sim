import { ancestor, type Genome } from './genome.ts'
import { grow, type Body, type Vec3 } from './growth.ts'
import type { Creature } from './life.ts'
import { physique } from './physique.ts'
import { Rng } from './rng.ts'
import { DT, layGround, newWorld, Swimmer } from './swim.ts'

/** How close food must come to a mouth, or to an exposed core, to be eaten. */
export const REACH = 1.5

const SECONDS = 15
/** Distance to each piece of food in the trial. */
const COURSE = 6

/** What a body design can do, as measured by a trial. */
export interface Ability {
  /** False if the physics cannot simulate this body honestly. */
  sound: boolean
  /** Speed at which it closes on scattered food, including time spent turning. */
  speed: number
  /** Work per second at full effort: by core and flagella, and by muscle. */
  thrustPower: number
  musclePower: number
  /** Total work per second. */
  power: number
}

const CANNOT: Ability = { sound: true, speed: 0, thrustPower: 0, musclePower: 0, power: 0 }

/** Direction from the nearest mouth to the food, and the distance between them. */
export function aim(s: Swimmer, food: Vec3, out: Vec3): number {
  let best = Infinity
  const p: Vec3 = [0, 0, 0]
  for (const m of s.body.mouths) {
    s.point(m.part, m.pos, p)
    const dx = food[0] - p[0], dy = food[1] - p[1], dz = food[2] - p[2], d = Math.hypot(dx, dy, dz)
    if (d < best) { best = d; const k = 1 / Math.max(d, 1e-6); out[0] = dx * k; out[1] = dy * k; out[2] = dz * k }
  }
  return best
}

/** Flat, dry ground, and seconds in which a body comes to rest on it before its trial. */
const FLAT = { ground: () => 0, sea: -1000 }, LANDING = 1

/** Has a body chase one piece of food after another, always over the same course: in open water, or over dry ground. */
export function runTrial(body: Body, ashore = false): Ability {
  const form = physique(body)
  if (!form.mouths.length) return CANNOT
  const world = newWorld(), rng = new Rng(1), shore = ashore ? FLAT : undefined
  const s = new Swimmer(world, form, [0, ashore ? -Math.min(...body.cells.map(c => c.y)) : 0, 0], undefined, ashore)
  const want: Vec3 = [1, 0, 0], food: Vec3 = [0, 0, 0]
  let start = 0, distance = 0, covered = 0
  const place = () => {
    const from = s.position(), y = rng.range(-1, 1), a = rng.range(0, 2 * Math.PI), r = Math.sqrt(1 - y * y)
    if (ashore) { food[0] = from[0] + COURSE * Math.cos(a); food[1] = 0; food[2] = from[2] + COURSE * Math.sin(a) }
    else { food[0] = from[0] + COURSE * r * Math.cos(a); food[1] = from[1] + COURSE * y; food[2] = from[2] + COURSE * r * Math.sin(a) }
    start = distance = aim(s, food, want)
  }
  if (ashore) {
    layGround(world, [[-200, 0], [200, 0]], -200, 200)
    for (let i = 0; i < LANDING / DT; i++) { s.act(want, 0, 0, shore); world.step() }
    s.audit()
  }
  place()
  const steps = SECONDS / DT
  let ok = true
  for (let i = 0; i < steps && ok; i++) {
    s.act(want, 1, i * DT, shore)
    world.step()
    if (i % 15 === 14) ok = s.audit()
    if (i % 4 === 3) {
      distance = aim(s, food, want)
      if (distance < REACH) { covered += start - distance; place() }
    }
  }
  covered += Math.max(0, start - distance)
  world.free()
  if (!ok) return { ...CANNOT, sound: false }
  const muscle = s.muscleWork / SECONDS, total = s.work / SECONDS
  return { sound: true, speed: covered / SECONDS, thrustPower: total - muscle, musclePower: muscle, power: total }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Remembers the abilities of every body design seen, so each is tried once. */
export class AbilityCache {
  trials = 0
  private known = new Map<string, Ability>()
  private readonly newborn = runTrial(grow(ancestor()))
  private walked = new Map<string, Ability>()
  private toddler: Ability | null = null

  of(genome: Genome, body: Body = grow(genome), ashore = false): Ability {
    const key = JSON.stringify(genome.genes), known = ashore ? this.walked : this.known
    let a = known.get(key)
    if (!a) {
      a = runTrial(body, ashore)
      this.trials++
      if (known.size > 50000) known.clear()
      known.set(key, a)
    }
    return a
  }
  /** Whether `now` can answer without a trial. */
  knows(c: Creature): boolean { return c.form.cells === 1 || this.known.has(JSON.stringify(c.genome.genes)) }

  /** What a creature can do now, in the water or on land, given how far it has grown and how warm it is. */
  now(c: Creature, ashore = false): Ability {
    const can = this.warm(c, ashore), v = Math.min(1, c.vigour)
    // Measured: with less effort, power falls nearly in step but speed falls more slowly.
    return v === 1 ? can : { sound: can.sound, speed: can.speed * v ** 0.6, thrustPower: can.thrustPower * v, musclePower: can.musclePower * v, power: can.power * v }
  }

  private warm(c: Creature, ashore: boolean): Ability {
    const newborn = ashore ? this.toddler ??= runTrial(grow(ancestor()), true) : this.newborn
    if (c.form.cells === 1) return newborn
    const adult = this.of(c.genome, c.body, ashore)
    if (c.adult) return adult
    const t = (c.form.cells - 1) / (c.body.cells.length - 1), from = newborn
    return {
      sound: adult.sound,
      speed: mix(from.speed, adult.speed, t),
      thrustPower: mix(from.thrustPower, adult.thrustPower, t),
      musclePower: mix(from.musclePower, adult.musclePower, t),
      power: mix(from.power, adult.power, t),
    }
  }
}
