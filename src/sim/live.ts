import { bump } from './bump.ts'
import { type Darter, darterEnergy, MARGIN } from './darters.ts'
import type { Vec3 } from './growth.ts'
import type { Habitat } from './habitat.ts'
import { ALARM, bite, canSwallow, foodShare, largestPrey, meal, chewing, willingness } from './hunting.ts'
import { type Creature, live, sip } from './life.ts'
import { type Plant, dig, plantEnergy, pull } from './plants.ts'
import { sight, senses } from './senses.ts'
import { DT, layGround, newWorld, type Pose, type Shore, Swimmer, type World } from './swim.ts'
import { AbilityCache, aim, REACH } from './trial.ts'
import { fits, inWeed, towardsWeed } from './weed.ts'

/** Physics steps between applications of the rules of life. */
const LIFE_STEPS = 30
/** Physics steps between choices of target, and between looks at the target. */
const CHOOSE_STEPS = 12, LOOK_STEPS = 4
/** Physics steps between trials of bodies not seen before. */
const TRIAL_STEPS = 12

const NOWHERE: Vec3 = [0, 0, 0]

interface Actor {
  creature: Creature
  swimmer: Swimmer
  target: Vec3 | null
  /** The plant being made for, if the target is one. */
  plant: Plant | null
  /** The darter being chased, if the target is one. */
  darter: Darter | null
  /** Who it is hunting, and how keenly; and the nearest creature it fears. */
  prey: Actor | null
  zeal: number
  /** Two rolls, made anew every couple of seconds, that settle whether it feels like hunting and sparing relatives. */
  mood: [number, number] | null
  threat: Actor | null
  /** Dead or dying: others may still hold a reference to it, but must not touch its body. */
  gone: boolean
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
  private nextTrial = 0

  private abilities: AbilityCache
  /** The land the ground was last laid for, and what it is made of. */
  private land = 0
  private bed: ReturnType<typeof layGround> = []

  constructor(habitat: Habitat, abilities = new AbilityCache()) {
    this.habitat = habitat
    this.abilities = abilities
    this.settleLand()
    for (const c of habitat.creatures) this.enter(c)
  }

  /** Lays the ground afresh if the share of land has changed. Without land there is none, since nothing sinks. */
  private settleLand(): void {
    const h = this.habitat, { land, size } = h.params
    if (land === this.land) return
    this.land = land
    for (const c of this.bed) this.world.removeCollider(c, false)
    this.bed = land ? layGround(this.world, h.corners(), -40, size[2] + 40) : []
    for (const a of this.actors) {
      const p = a.swimmer.position(), to = [...p] as Vec3
      h.keepInside(to)
      a.swimmer.shift([0, to[1] - p[1], 0])
      this.reshape(a)
    }
  }

  private enter(creature: Creature, pose?: Pose): void {
    this.actors.push({
      creature, swimmer: this.embody(creature, pose?.pos ?? creature.pos, pose?.rot),
      target: null, plant: null, darter: null, prey: null, zeal: 0, mood: null, threat: null, gone: false, wander: this.direction(), want: [1, 0, 0], drive: 0, eaten: 0, work: 0, muscle: 0,
    })
  }

  /** Gives a creature a body, standing on the ground if there is any. */
  private embody(c: Creature, pos: Vec3, rot?: Pose['rot']): Swimmer {
    const s = new Swimmer(this.world, c.form, pos, rot, this.land > 0)
    if (this.land) s.stand({ ground: x => this.habitat.ground(x) })
    return s
  }

  private direction(): Vec3 {
    const { rng } = this.habitat, y = rng.range(-1, 1), a = rng.range(0, 2 * Math.PI), r = Math.sqrt(1 - y * y)
    return [r * Math.cos(a), y, r * Math.sin(a)]
  }

  run(seconds: number): void { for (let i = Math.round(seconds / DT); i > 0; i--) this.step() }

  step(): void {
    const h = this.habitat, n = this.ticks++
    if (h.doomed.size) this.clear(h.doomed)
    if (h.params.land !== this.land) this.settleLand()
    const shore: Shore | undefined = this.land ? { ground: x => h.ground(x), sea: h.surface } : undefined
    this.actors.forEach((a, i) => {
      if ((n + i) % CHOOSE_STEPS === 0) this.choose(a)
      if ((n + i) % LOOK_STEPS === 0) this.look(a)
      a.swimmer.act(a.want, a.drive * Math.min(1, a.creature.vigour), h.time + a.creature.id, shore)
    })
    if (h.flowing && n % LOOK_STEPS === 0) {
      h.carry(LOOK_STEPS * DT)
      for (const { swimmer } of this.actors) swimmer.shift([h.flowAt(swimmer.position()) * LOOK_STEPS * DT, 0, 0])
    }
    if (h.darters.length && n % LOOK_STEPS === 0) h.scatter(LOOK_STEPS * DT, this.actors.map(a => a.swimmer.position()))
    if (h.params.solid && n % LOOK_STEPS === 0) bump(this.actors.filter(a => !a.gone), h)
    this.world.step()
    h.time += DT
    if (this.actors.some(a => a.gone)) this.bury()
    if (n % LIFE_STEPS === LIFE_STEPS - 1) this.liveAll()
  }

  private choose(a: Actor): void {
    const h = this.habitat, p = a.swimmer.position()
    if (h.rng.chance(0.05)) a.wander = this.direction()
    // What lies beyond the water's edge is only for those willing to go there.
    const edge = h.waterline, reach = senses(a.creature, p[0] > edge), far = a.creature.willing() ? Infinity : edge
    let best = reach ** 2
    a.target = a.plant = a.darter = null
    const { weed } = h.params, hidden = weed.length > 0 && this.hidden(a), out = weed.length > 0 && !fits(a.creature)
    for (const f of h.food) {
      if (f[0] > far || (out && inWeed(f, weed)) || h.parted(a.creature.pos, f)) continue
      const d = (f[0] - p[0]) ** 2 + (f[1] - p[1]) ** 2 + (f[2] - p[2]) ** 2
      if (d < best) { best = d; a.target = f }
    }
    const strength = pull(a.creature), depth = h.plants.length ? dig(a.creature) : 0
    for (const plant of h.plants) {
      if (plant.pos[0] > far || plant.tough > (plant.buried ? depth : strength) || (out && inWeed(plant.pos, weed)) || h.dry(plant.pos) || h.parted(a.creature.pos, plant.pos)) continue
      const f = plant.pos, d = (f[0] - p[0]) ** 2 + (f[1] - p[1]) ** 2 + (f[2] - p[2]) ** 2
      if (d < best) { best = d; a.target = f; a.plant = plant }
    }
    // It leaves alone any that it could not run down.
    const speed = h.darters.length ? MARGIN * this.speedOf(a.creature) : 0
    for (const darter of h.darters) {
      if (darter.speed >= speed || (out && inWeed(darter.pos, weed)) || h.parted(a.creature.pos, darter.pos)) continue
      const f = darter.pos, d = (f[0] - p[0]) ** 2 + (f[1] - p[1]) ** 2 + (f[2] - p[2]) ** 2
      if (d < best) { best = d; a.target = f; a.plant = null; a.darter = darter }
    }
    if (h.params.swallowing || h.params.biting) this.sizeUp(a, p, hidden)
    else a.prey = a.threat = null
  }

  /** How fast a creature can swim, or 0 while that is not known. Bodies are tried out one by one, since each trial takes a moment. */
  private speedOf(c: Creature): number {
    if (!this.abilities.knows(c)) {
      if (this.ticks < this.nextTrial) return 0
      this.nextTrial = this.ticks + TRIAL_STEPS
    }
    return this.abilities.now(c).speed
  }

  private hidden(a: Actor): boolean { return fits(a.creature) && inWeed(a.swimmer.position(), this.habitat.params.weed) }

  /** Picks out the nearest creature worth hunting and the nearest one to fear. */
  private sizeUp(a: Actor, p: Vec3, hidden: boolean): void {
    const { params: { swallowing, biting, weed } } = this.habitat, me = a.creature, reach = largestPrey(me), edge = this.habitat.waterline, far = me.willing() ? Infinity : edge, sense = senses(me, p[0] > edge)
    const { hunt, food } = me.genome.instincts
    if (!a.mood || this.habitat.rng.chance(0.1)) a.mood = [this.habitat.rng.next(), this.habitat.rng.next()]
    const hunts = a.mood[0] * (hunt + food) < hunt && me.form.mouths.length > 0 && me.chewing <= 0
    let nearest = sense ** 2, feared = (ALARM + sight(me)) ** 2
    a.prey = a.threat = null
    for (const o of this.actors) {
      if (o === a || o.gone) continue
      const q = o.swimmer.position(), d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2
      if ((d >= nearest && d >= feared) || this.habitat.parted(me.pos, o.creature.pos)) continue
      if (weed.length && this.hidden(o) !== hidden) continue
      if (swallowing && d < feared && canSwallow(o.creature, me)) { feared = d; a.threat = o }
      if (hunts && q[0] <= far && d < nearest && (biting || (swallowing && o.creature.form.cells <= reach)) && a.mood[1] < willingness(me.genome, o.creature.genome)) { nearest = d; a.prey = o }
    }
    if (a.prey) a.zeal = hunt
  }

  /** Swallows or bites the prey if a mouth touches it. */
  private strikeAt(a: Actor, prey: Actor): void {
    const h = this.habitat, c = a.creature, o = prey.creature, at: Vec3 = [0, 0, 0], way: Vec3 = [0, 0, 0]
    const p = a.swimmer.position()
    let best = Infinity, spot: Vec3 = at
    for (let i = 0; i < o.form.cells; i++) {
      const cell = o.body.cells[i], q = prey.swimmer.point(cell.part, [cell.x, cell.y, cell.z])
      const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2
      if (d < best) { best = d; spot = q }
    }
    if (aim(a.swimmer, spot, way) >= REACH) return
    if (h.params.swallowing && canSwallow(c, o)) {
      const gained = meal(o)
      a.eaten += gained; c.hunted += gained; c.chewing = chewing(c, gained, h.params.foodEnergy)
      prey.gone = true
    } else if (h.params.biting) {
      const mine = c.form.cells, { gained, killed, cells } = bite(c, o, h.rng)
      a.eaten += gained; c.hunted += gained; c.chewing = chewing(c, gained, h.params.foodEnergy)
      if (killed) prey.gone = true
      else if (cells) this.reshape(prey)
      if (c.form.cells !== mine) this.reshape(a)
    }
    a.prey = null
  }

  /** Gives a creature whose form has changed a new body in the same place. */
  private reshape(a: Actor): void {
    // Work done so far must still be paid for at the next reckoning.
    const { pos, rot } = a.swimmer.poses()[0], work = a.swimmer.work - a.work, muscle = a.swimmer.muscleWork - a.muscle
    a.swimmer.remove()
    a.swimmer = this.embody(a.creature, pos, rot)
    a.work = -work; a.muscle = -muscle
  }

  /** Removes those eaten since the last step. */
  private bury(): void {
    const h = this.habitat
    for (const a of this.actors) if (a.gone) { h.apply(a.creature, { death: 'eaten' }); a.swimmer.remove() }
    this.actors = this.actors.filter(a => !a.gone)
    for (const a of this.actors) { if (a.prey?.gone) a.prey = null; if (a.threat?.gone) a.threat = null }
    h.creatures = this.actors.map(a => a.creature)
  }

  private look(a: Actor): void {
    const h = this.habitat, c = a.creature
    if (a.gone) return
    const homing = c.homing > 0 && this.land > 0 && a.swimmer.position()[0] > h.waterline - 1
    const { flee } = c.genome.instincts, stem = h.flowing ? c.genome.instincts.upstream : 0, fear = 3 * flee * Math.max(c.hurt, a.threat && !a.threat.gone ? 1 : 0), hungry = !c.sated()
    // A creature drying out drops everything and makes for the water.
    if (homing) { a.want = [-1, 0, 0]; a.drive = 1; return }
    if (!c.form.mouths.length || (!hungry && fear < 1e-3 && !stem)) { a.drive = 0; return }
    if (a.prey && !a.prey.gone && hungry && c.chewing <= 0) this.strikeAt(a, a.prey)
    let to = a.wander
    if (a.target) {
      to = [0, 0, 0]
      if (aim(a.swimmer, a.target, to) < REACH && c.chewing <= 0) {
        if (a.plant) {
          const at = h.plants.indexOf(a.plant)
          if (at >= 0) {
            h.plants.splice(at, 1)
            const energy = plantEnergy(a.plant.tough)
            sip(c, energy)
            a.eaten += energy; c.chewing = c.chewTime() * energy / h.params.foodEnergy
          }
          a.plant = a.target = null
          return
        }
        if (a.darter) {
          const at = h.darters.indexOf(a.darter)
          if (at >= 0) {
            h.darters.splice(at, 1)
            h.caught++
            const energy = darterEnergy(a.darter.speed)
            a.eaten += energy; c.chewing = c.chewTime() * energy / h.params.foodEnergy
          }
          a.darter = a.target = null
          return
        }
        const at = h.food.indexOf(a.target)
        if (at >= 0) { h.food.splice(at, 1); h.eaten++; sip(c, h.params.foodEnergy); a.eaten += h.params.foodEnergy * foodShare(c.genome); c.chewing = c.chewTime() }
        a.target = null
      }
    }
    const { food, comfort, light } = c.genome.instincts
    const pull = hungry ? 1 : 0, chase = a.prey && !a.prey.gone && hungry ? a.zeal : 0, p = a.swimmer.position()
    const hunt = chase ? this.heading(p, a.prey!.swimmer.position()) : NOWHERE, away = fear > 1e-3 ? this.escape(a, p) : NOWHERE
    // While it hunts, food can wait.
    const forage = chase ? 0 : pull * food
    const ease = pull * 3 * comfort * c.unease(), warm = ease ? h.warmer(p) : NOWHERE
    const x = -stem + forage * to[0] + ease * warm[0] + chase * hunt[0] + fear * away[0]
    const y = forage * to[1] + ease * warm[1] + pull * light + chase * hunt[1] + fear * away[1]
    const z = forage * to[2] + ease * warm[2] + chase * hunt[2] + fear * away[2], size = Math.hypot(x, y, z)
    // Chewing creatures still swim for the next piece, but those with weak instincts hardly stir.
    a.drive = Math.min(1, pull * (food + 3 * comfort * Math.abs(c.unease()) + light) + chase + fear + stem)
    if (size > 1e-6) a.want = [x / size, y / size, z / size]
  }

  private heading(from: Vec3, to: Vec3): Vec3 {
    const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], n = Math.max(1e-6, Math.hypot(...d))
    return [d[0] / n, d[1] / n, d[2] / n]
  }

  /** Small creatures flee into weed if there is any; others straight away from what they fear. */
  private escape(a: Actor, p: Vec3): Vec3 {
    const { weed } = this.habitat.params
    if (weed.length && fits(a.creature)) {
      if (inWeed(p, weed)) return NOWHERE
      const to: Vec3 = [...p]
      towardsWeed(to, weed, 1)
      return this.heading(p, to)
    }
    return a.threat && !a.threat.gone ? this.heading(a.threat.swimmer.position(), p) : a.wander
  }

  private liveAll(): void {
    const h = this.habitat, dt = LIFE_STEPS * DT, survivors: Actor[] = [], newborn: Creature[] = []
    h.weather(dt)
    h.addFood(dt)
    const struck = h.storm(dt), sun = h.sunlight(h.creatures)
    for (const [i, a] of this.actors.entries()) {
      if (struck.has(a.creature.id)) { this.leave(a); continue }
      a.eaten += sun[i] * dt; a.creature.sunned += sun[i] * dt
      this.outlive(a, dt, survivors, newborn)
    }
    this.actors = survivors
    for (const c of [...newborn, ...h.hatching(dt)]) this.enter(c)
    h.creatures = this.actors.map(a => a.creature)
  }

  /** Takes out those the player has struck, before they can do or suffer anything more. */
  private clear(doomed: Set<number>): void {
    for (const a of this.actors) if (doomed.has(a.creature.id)) this.leave(a)
    doomed.clear()
    this.actors = this.actors.filter(a => !a.gone)
    this.habitat.creatures = this.actors.map(a => a.creature)
  }

  private leave(a: Actor): void { a.gone = true; a.swimmer.remove() }

  /** Applies the rules of life to one creature. */
  private outlive(a: Actor, dt: number, survivors: Actor[], newborn: Creature[]): void {
    const h = this.habitat
    const c = a.creature, s = a.swimmer, at = s.position(), from: Vec3 = [...at]
    if (h.sweptAway(at)) { h.apply(c, { death: 'swept' }); this.leave(a); return }
    if (!s.audit()) { h.apply(c, { death: 'unsound' }); this.leave(a); return }
    h.keepInside(at)
    h.keepToSide(at, h.rightOf(c.pos))
    if (!fits(c)) h.clearOfWeed(at, h.rightOf(c.pos))
    if (at.some((v, k) => v !== from[k])) s.shift([at[0] - from[0], at[1] - from[1], at[2] - from[2]])
    c.pos = at
    c.chewing = Math.max(0, c.chewing - dt * c.vigour)
    const muscle = (s.muscleWork - a.muscle) / dt, thrust = (s.work - a.work) / dt - muscle
    a.work = s.work; a.muscle = s.muscleWork
    const outcome = live(c, dt, h.heatAt(at), { thrust, muscle }, a.eaten, h.rng, h.rules, h.ashore(at))
    a.eaten = 0
    const child = h.apply(c, outcome)
    if (child) newborn.push(child)
    if (outcome.death) { this.leave(a); return }
    if (outcome.grew) this.reshape(a)
    survivors.push(a)
  }

  /** Lets in newcomers. */
  admit(newcomers: readonly Creature[]): void {
    for (const c of newcomers) this.enter(c)
    this.habitat.creatures = this.actors.map(a => a.creature)
  }

  /** Brings creatures up to date with where they swam and what they ate since the rules of life were last applied, before they are saved or sent. */
  settle(): void {
    for (const a of this.actors) {
      const { creature: c, swimmer } = a
      c.energy = Math.min(c.form.store, c.energy + a.eaten)
      c.eaten += a.eaten
      a.eaten = 0
      const right = this.habitat.rightOf(c.pos), at = [...swimmer.position()] as Vec3
      this.habitat.keepInside(at)
      this.habitat.keepToSide(at, right)
      c.pos = at
    }
  }

  /** Where every part of every creature is, for drawing. */
  view(): { creature: Creature; poses: Pose[] }[] {
    return this.actors.map(a => ({ creature: a.creature, poses: a.swimmer.poses() }))
  }

  dispose(): void { this.world.free() }
}
