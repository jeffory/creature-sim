import type { Vec3 } from './growth.ts'
import { type Habitat, SENSE } from './habitat.ts'
import { foodShare } from './hunting.ts'
import { type Creature, live } from './life.ts'
import { type Plant, plantEnergy, pull } from './plants.ts'
import { DT, newWorld, type Pose, Swimmer, type World } from './swim.ts'
import { aim, REACH } from './trial.ts'

/** Physics steps between applications of the rules of life. */
const LIFE_STEPS = 30
/** Physics steps between choices of target, and between looks at the target. */
const CHOOSE_STEPS = 12, LOOK_STEPS = 4

interface Actor {
  creature: Creature
  swimmer: Swimmer
  target: Vec3 | null
  /** The plant being made for, if the target is one. */
  plant: Plant | null
  wander: Vec3
  want: Vec3
  drive: number
  eaten: number
  work: number
  muscle: number
}

/** Moves a habitat on by real physics. */
export class Live {
  readonly habitat: Habitat
  private world: World = newWorld()
  private actors: Actor[] = []
  private ticks = 0

  constructor(habitat: Habitat) {
    this.habitat = habitat
    for (const c of habitat.creatures) this.enter(c)
  }

  private enter(creature: Creature, pose?: Pose): void {
    this.actors.push({
      creature, swimmer: new Swimmer(this.world, creature.form, pose?.pos ?? creature.pos, pose?.rot),
      target: null, plant: null, wander: this.direction(), want: [1, 0, 0], drive: 0, eaten: 0, work: 0, muscle: 0,
    })
  }

  private direction(): Vec3 {
    const { rng } = this.habitat, y = rng.range(-1, 1), a = rng.range(0, 2 * Math.PI), r = Math.sqrt(1 - y * y)
    return [r * Math.cos(a), y, r * Math.sin(a)]
  }

  run(seconds: number): void { for (let i = Math.round(seconds / DT); i > 0; i--) this.step() }

  step(): void {
    const h = this.habitat, n = this.ticks++
    this.actors.forEach((a, i) => {
      if ((n + i) % CHOOSE_STEPS === 0) this.choose(a)
      if ((n + i) % LOOK_STEPS === 0) this.look(a)
      a.swimmer.act(a.want, a.drive * Math.min(1, a.creature.vigour), h.time + a.creature.id)
    })
    this.world.step()
    h.time += DT
    if (n % LIFE_STEPS === LIFE_STEPS - 1) this.liveAll()
  }

  private choose(a: Actor): void {
    const h = this.habitat, p = a.swimmer.position()
    if (h.rng.chance(0.05)) a.wander = this.direction()
    let best = SENSE ** 2
    a.target = a.plant = null
    for (const f of h.food) {
      const d = (f[0] - p[0]) ** 2 + (f[1] - p[1]) ** 2 + (f[2] - p[2]) ** 2
      if (d < best) { best = d; a.target = f }
    }
    const strength = pull(a.creature)
    for (const plant of h.plants) {
      if (plant.tough > strength) continue
      const f = plant.pos, d = (f[0] - p[0]) ** 2 + (f[1] - p[1]) ** 2 + (f[2] - p[2]) ** 2
      if (d < best) { best = d; a.target = f; a.plant = plant }
    }
  }

  private look(a: Actor): void {
    const h = this.habitat, c = a.creature
    a.drive = c.sated() || !c.form.mouths.length ? 0 : 1
    if (!a.drive) return
    let to = a.wander
    if (a.target) {
      to = [0, 0, 0]
      if (aim(a.swimmer, a.target, to) < REACH && c.chewing <= 0) {
        if (a.plant) {
          const at = h.plants.indexOf(a.plant)
          if (at >= 0) {
            h.plants.splice(at, 1)
            const energy = plantEnergy(a.plant.tough)
            a.eaten += energy; c.chewing = c.chewTime() * energy / h.params.foodEnergy
          }
          a.plant = a.target = null
          return
        }
        const at = h.food.indexOf(a.target)
        if (at >= 0) { h.food.splice(at, 1); h.eaten++; a.eaten += h.params.foodEnergy * foodShare(c.genome); c.chewing = c.chewTime() }
        a.target = null
      }
    }
    const { food, comfort, light } = c.genome.instincts
    const x = food * to[0], y = food * to[1] + 3 * comfort * c.unease() + light, z = food * to[2], size = Math.hypot(x, y, z)
    // Chewing creatures still swim for the next piece, but those with weak instincts hardly stir.
    a.drive = Math.min(1, food + 3 * comfort * Math.abs(c.unease()) + light)
    if (size > 1e-6) a.want = [x / size, y / size, z / size]
  }

  private liveAll(): void {
    const h = this.habitat, dt = LIFE_STEPS * DT, survivors: Actor[] = [], newborn: Creature[] = []
    h.addFood(dt)
    const struck = h.storm(dt), sun = h.sunlight(h.creatures)
    for (const [i, a] of this.actors.entries()) {
      if (struck.has(a.creature.id)) { a.swimmer.remove(); continue }
      a.eaten += sun[i] * dt
      this.outlive(a, dt, survivors, newborn)
    }
    this.actors = survivors
    for (const c of newborn) this.enter(c)
    h.creatures = this.actors.map(a => a.creature)
  }

  /** Applies the rules of life to one creature. */
  private outlive(a: Actor, dt: number, survivors: Actor[], newborn: Creature[]): void {
    const h = this.habitat
    const c = a.creature, s = a.swimmer, at = s.position(), from: Vec3 = [...at]
    if (!s.audit()) { h.apply(c, { death: 'unsound' }); s.remove(); return }
    h.keepInside(at)
    if (at.some((v, k) => v !== from[k])) s.shift([at[0] - from[0], at[1] - from[1], at[2] - from[2]])
    c.pos = at
    c.chewing -= dt * c.vigour
    const muscle = (s.muscleWork - a.muscle) / dt, thrust = (s.work - a.work) / dt - muscle
    a.work = s.work; a.muscle = s.muscleWork
    const outcome = live(c, dt, h.waterAt(at[1]), { thrust, muscle }, a.eaten, h.rng, h.rules)
    a.eaten = 0
    const child = h.apply(c, outcome)
    if (child) newborn.push(child)
    if (outcome.death) { s.remove(); return }
    if (outcome.grew) {
      const pose = s.poses()[0]
      s.remove()
      a.swimmer = new Swimmer(this.world, c.form, pose.pos, pose.rot)
      a.work = a.muscle = 0
    }
    survivors.push(a)
  }

  /** Where every part of every creature is, for drawing. */
  view(): { creature: Creature; poses: Pose[] }[] {
    return this.actors.map(a => ({ creature: a.creature, poses: a.swimmer.poses() }))
  }

  dispose(): void { this.world.free() }
}
