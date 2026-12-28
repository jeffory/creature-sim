import { type Darter, darterEnergy, MARGIN, SHY } from './darters.ts'
import type { Vec3 } from './growth.ts'
import type { Habitat } from './habitat.ts'
import { ALARM, bite, canSwallow, foodShare, largestPrey, meal, chewing, willingness } from './hunting.ts'
import { type Creature, live, sip } from './life.ts'
import { dig, type Plant, plantEnergy, pull } from './plants.ts'
import { SENSE, senses, sight } from './senses.ts'
import { type Ability, type AbilityCache, REACH } from './trial.ts'
import { fits, inWeed, towardsWeed, type Weed, weedVolume } from './weed.ts'

/** Average distance to the nearest of randomly scattered points, for a density of one. */
const NEAREST = 0.554
/** The same on the ground. It is more than the 0.5 that geometry gives, since a slow creature has just cleared the ground around it. Matched to live runs with `agree-shore.ts`. */
const NEAREST_FLAT = 0.85
/**
 * How much further creatures travel per meal because others chase the same food: nothing extra when alone, and more
 * the more rivals there are for each piece. Matched to live runs with `agree-evolved.ts`, by the food left lying as well as
 * the food eaten: in a crowd everything gets eaten sooner or later, so what is eaten says little.
 */
const RIVALRY = 0.8, CROWDING = 0.75
/** However slow a creature is, no rival counts for more than this many of its like. */
const KEENEST = 2
/** Creatures swim for the next piece while they chew, so the two overlap: 1 would be one after the other, and more is more overlap. */
const OVERLAP = 1.5

/**
 * How suddenly foraging gives out as a steady pull nears the strength of hunger: up to about nine tenths a creature
 * finds nearly as much as ever. Matched to live runs with `agree-steer.ts`.
 */
const PINNED = 5

/** Open water, the inside of the weed, or dry land. Whatever is in one cannot reach the other without going across. */
interface Zone {
  /** Whether it is dry land. */
  dry?: boolean
  /** For dry land, its area. */
  volume: number
  food: Vec3[]
  plants: Plant[]
  darters: Darter[]
  creatures: Creature[]
}

/** Half the width of the patch of water a creature forages in, and how far it moves to seize a piece of food. */
const PATCH = 10, LUNGE = 4

interface Forage { crumbs: Vec3[]; plants: Plant[]; darters: Darter[]; density: number; /** Creatures nearby for each piece, counting only as far as they could take it and how fast they go for food compared with it. */ rivals: number }

const squared = (a: Vec3, b: Vec3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

/** Moves a point towards another by up to a distance, or away from it by a negative one. */
function towards(p: Vec3, goal: Vec3, distance: number): void {
  const d = Math.sqrt(squared(p, goal)), t = Math.min(1, distance / Math.max(d, 1e-6))
  for (let k = 0; k < 3; k++) p[k] += (goal[k] - p[k]) * (d > 1e-6 ? t : 0)
}

/** How many seconds a creature can dash into water too hot for it before the heat gets to it. Matched to live runs with `agree-steer.ts`. */
const DASH = 3
/** A point on the way to a goal, some distance before it. */
function short(from: Vec3, goal: Vec3, distance: number): Vec3 {
  const t = Math.max(0, 1 - distance / Math.max(1e-6, Math.sqrt(squared(from, goal))))
  return [from[0] + (goal[0] - from[0]) * t, from[1] + (goal[1] - from[1]) * t, from[2] + (goal[2] - from[2]) * t]
}

type Morsel = { crumb: Vec3 } | { plant: Plant } | { darter: Darter }
const placeOf = (m: Morsel): Vec3 => ('crumb' in m ? m.crumb : 'plant' in m ? m.plant.pos : m.darter.pos)

function nearestOf(at: Vec3, { crumbs, plants, darters }: Forage): Morsel | null {
  let best = Infinity, found: Morsel | null = null
  for (const crumb of crumbs) { const d = squared(at, crumb); if (d < best) { best = d; found = { crumb } } }
  for (const plant of plants) { const d = squared(at, plant.pos); if (d < best) { best = d; found = { plant } } }
  for (const darter of darters) { const d = squared(at, darter.pos); if (d < best) { best = d; found = { darter } } }
  return found
}

const drop = <T>(from: T[], x: T): void => { from.splice(from.indexOf(x), 1) }

/**
 * A hunter both draws nearer each second and may catch its prey from where it is. Either would do for a chase at the right pace;
 * the two together would take half the time, so the chance is halved. Matched to live runs with `agree-starved.ts`.
 */
const PURSUIT = 0.5

/** Bites a creature can take in one second. */
const MOST_BITES = 8

/** How one creature spends a second: shares of its effort, and what it is after. */
interface Plan {
  creature: Creature
  zone: Zone
  can: Ability
  /** What it could tear and dig. */
  pull: number
  dig: number
  food: number
  hunt: number
  flee: number
  /** Share spent on finding better water; positive is upwards. */
  /** Movement towards comfort and light, as a share of its speed each way. */
  drift: Vec3
  drive: number
  prey: Creature | null
  threat: Creature | null
  distance: number
}

/**
 * Share of a body's own reach that brings it closer to a meal. Its mouths and flesh stick out from the core, but not always
 * towards what it is after. Matched to live runs with `agree-evolved.ts`; without it big bodies go short, and small ones find too much.
 */
const STRETCH = 0.5
const spread = (points: readonly Vec3[]): number => points.reduce((sum, p) => sum + Math.hypot(...p), 0) / Math.max(1, points.length)
/** How far, on average, a creature's mouths lie from its core. */
export const mouthReach = (c: Creature): number => spread(c.form.mouths.map(m => m.pos))
/** How far, on average, all its cells do. */
export const bodyReach = (c: Creature): number => spread(c.body.cells.slice(0, c.form.cells).map(p => [p.x, p.y, p.z]))

/** Pieces of food reached per second at a given speed and food density, when each takes `chew` seconds to swallow and the mouths lie `out` from the core. */
function feedingRate(speed: number, density: number, chew: number, rivals: number, out: number, sense: number, dry = false): number {
  if (speed < 1e-3 || density <= 0) return 0
  if (dry) {
    const sensed = 1 - Math.exp(-density * Math.PI * sense ** 2)
    const travel = Math.max(0.5, (1 + RIVALRY * rivals ** CROWDING) * NEAREST_FLAT * density ** -0.5 - REACH) / speed
    return 1 / ((travel + (1 - sensed) / (density * 2 * sense * speed)) ** OVERLAP + chew ** OVERLAP) ** (1 / OVERLAP)
  }
  const sensed = 1 - Math.exp(-density * (4 / 3) * Math.PI * sense ** 3)
  const travel = Math.max(0.5, (1 + RIVALRY * rivals ** CROWDING) * NEAREST * density ** (-1 / 3) - REACH - STRETCH * out) / speed
  // With nothing in range, it wanders until something is.
  const search = 1 / (density * Math.PI * sense ** 2 * speed)
  return 1 / ((travel + (1 - sensed) * search) ** OVERLAP + chew ** OVERLAP) ** (1 / OVERLAP)
}

/** Moves a habitat on in one-second steps, using measured abilities in place of physics. */
export class FastForward {
  private habitat: Habitat
  private abilities: AbilityCache
  /** Who each hunter bit last, and so still has within reach. */
  private held = new Map<Creature, Creature>()

  constructor(habitat: Habitat, abilities: AbilityCache) {
    this.habitat = habitat
    this.abilities = abilities
  }

  step(): void {
    const h = this.habitat, { rng, params } = h, { weed } = params
    h.weather(1)
    h.carry(1)
    h.addFood(1)
    const struck = h.storm(1)
    if (struck.size) h.creatures = h.creatures.filter(c => !struck.has(c.id))
    const sun = new Map(h.sunlight(h.creatures).map((e, i) => [h.creatures[i], e]))
    const { open, sheltered, land } = this.zones(), plans = this.plan(open, sheltered, land)
    const eaten = new Set<Creature>(), meals = new Map<Creature, number>()
    for (const p of plans.values()) {
      if (!p.prey || eaten.has(p.creature) || eaten.has(p.prey)) continue
      // It closes at its own speed towards the prey, less the prey's speed away; ambush is always possible.
      const pace = p.can.speed * p.hunt, closing = Math.max(0.05 * pace, pace - plans.get(p.prey)!.can.speed * plans.get(p.prey)!.flee)
      if (!rng.chance(1 - Math.exp(-PURSUIT * closing / p.distance))) continue
      if (!params.swallowing || !canSwallow(p.creature, p.prey)) {
        if (!params.biting) continue
        // Once it has hold, it goes on biting for as long as a second and its appetite allow.
        const c = p.creature
        let gained = 0, killed = false
        for (let bites = 0; bites < MOST_BITES && !killed && c.chewing < 1 && c.energy > 0 && c.energy + gained < 0.92 * c.form.store; bites++) {
          const b = bite(c, p.prey, rng)
          gained += b.gained; killed = b.killed
          c.chewing += chewing(c, b.gained, params.foodEnergy)
          if (!c.form.mouths.length) break
        }
        meals.set(c, gained)
        if (!killed) { this.held.set(c, p.prey); continue }
      } else {
        meals.set(p.creature, meal(p.prey))
        p.creature.chewing = chewing(p.creature, meals.get(p.creature)!, params.foodEnergy)
      }
      this.held.delete(p.creature)
      eaten.add(p.prey)
      h.apply(p.prey, { death: 'eaten' })
    }

    const survivors: Creature[] = []
    for (const [c, p] of plans) {
      if (eaten.has(c)) continue
      if (!p.can.sound) { h.apply(c, { death: 'unsound' }); continue }
      const effort = { thrust: p.can.thrustPower * p.drive, muscle: p.can.musclePower * p.drive }
      let gained = (meals.get(c) ?? 0) + sun.get(c)!
      c.sunned += sun.get(c)!; c.hunted += meals.get(c) ?? 0
      const right = h.rightOf(c.pos)
      let goal: Vec3 | null = null
      if (p.food > 0) {
        // Swimming keeps a body much hotter than the water.
        const bearable = h.params.vents ? c.bearable() - Math.max(0, c.temp - h.heatAt(c.pos)) : Infinity
        const { food, plants, darters } = p.zone, pace = p.can.speed * p.food, near = this.around(p, pace, plans), n = near.crumbs.length + near.plants.length + near.darters.length
        const richness = near.plants.reduce((sum, x) => sum + plantEnergy(x.tough), near.darters.reduce((sum, x) => sum + darterEnergy(x.speed), 0))
        const chew = c.chewTime() / c.vigour * (near.crumbs.length + richness / params.foodEnergy) / Math.max(1, n)
        // A darter has to be run down once it takes fright.
        const chase = near.darters.reduce((sum, d) => sum + (SHY - REACH) / Math.max(0.05, pace - d.speed), 0) / Math.max(1, n)
        for (let bites = Math.min(n, rng.poisson(feedingRate(pace, near.density, chew + chase, near.rivals, mouthReach(c), senses(c, !!p.zone.dry), p.zone.dry))); bites > 0; bites--) {
          const m = nearestOf(c.pos, near)
          // It sets its mind on the nearest piece, even one in water too hot for it, and then hovers at the edge.
          if (!m || (bearable < Infinity && h.heatAt(short(c.pos, placeOf(m), REACH + DASH * pace)) > bearable)) break
          if ('plant' in m) { drop(plants, m.plant); drop(near.plants, m.plant); gained += plantEnergy(m.plant.tough); sip(c, plantEnergy(m.plant.tough)) }
          else if ('darter' in m) { drop(darters, m.darter); drop(near.darters, m.darter); gained += darterEnergy(m.darter.speed); h.caught++ }
          else { drop(food, m.crumb); drop(near.crumbs, m.crumb); gained += params.foodEnergy * foodShare(c.genome); sip(c, params.foodEnergy); h.eaten++ }
          towards(c.pos, placeOf(m), p.zone.dry ? LUNGE / 2 : LUNGE)
        }
        const next = nearestOf(c.pos, near)
        goal = next && placeOf(next)
        // The willing go for whatever is nearest, across the water's edge too.
        if (land && c.willing()) goal = this.across(p, p.zone === land ? open : land, goal)
      }
      if (p.drive > 0) {
        // Small creatures flee into weed if there is any; others away from what they fear.
        const { speed } = p.can, hide = weed.length && fits(c) && p.zone === open ? p.flee : 0
        if (goal) towards(c.pos, goal, speed * p.food)
        if (p.prey) towards(c.pos, p.prey.pos, speed * p.hunt)
        if (hide) towardsWeed(c.pos, weed, speed * hide)
        else if (p.threat && p.flee) towards(c.pos, p.threat.pos, -speed * p.flee)
        const roam = speed * Math.max(0, p.drive - Math.hypot(...p.drift) - hide - (goal ? p.food : 0) - (p.prey ? p.hunt : 0)) * 0.7
        for (let k = 0; k < 3; k++) c.pos[k] += speed * p.drift[k] + roam * rng.gauss()
        h.keepInside(c.pos)
      }
      if (land) {
        // Those who will not leave the water stop at its edge.
        if (p.zone !== land && !c.willing()) c.pos[0] = Math.min(c.pos[0], h.waterline)
        if (h.ashore(c.pos)) c.pos[1] = h.ground(c.pos[0])
      }
      c.pos[0] += h.flowAt(c.pos)
      h.keepToSide(c.pos, right)
      if (h.sweptAway(c.pos)) { h.apply(c, { death: 'swept' }); continue }
      if (!fits(c)) h.clearOfWeed(c.pos, right)
      c.chewing = Math.max(0, c.chewing - c.vigour)
      const outcome = live(c, 1, h.heatAt(c.pos), effort, gained, rng, h.rules, h.ashore(c.pos)), child = h.apply(c, outcome)
      if (!outcome.death) survivors.push(c)
      if (child) survivors.push(child)
    }
    h.creatures = [...survivors, ...h.hatching(1)]
    if (sheltered || land) h.food = [...open.food, ...sheltered?.food ?? [], ...land?.food ?? []]
    h.plants = sheltered || land ? [...open.plants, ...sheltered?.plants ?? [], ...land?.plants ?? []] : open.plants
    h.darters = sheltered ? [...open.darters, ...sheltered.darters] : open.darters
    if (h.darters.length) h.scatter(1, h.creatures.map(c => c.pos))
    h.time += 1
  }

  private hidden(c: Creature): boolean { return fits(c) && inWeed(c.pos, this.habitat.params.weed) }

  /** What a creature could take in the part of the habitat it is not in, if that is nearer than what it is after. */
  private across(p: Plan, there: Zone, goal: Vec3 | null): Vec3 | null {
    const at = p.creature.pos
    let best = Math.min(senses(p.creature, !!p.zone.dry) ** 2, goal ? squared(at, goal) : Infinity)
    const look = (q: Vec3) => { const d = squared(at, q); if (d < best && !this.habitat.parted(at, q)) { best = d; goal = q } }
    there.food.forEach(look)
    for (const x of there.plants) if (x.tough <= (x.buried ? p.dig : p.pull) && !this.habitat.dry(x.pos)) look(x.pos)
    return goal
  }

  /** Sorts food and creatures into those in open water, those among the weed and those on land, if there is any. */
  private zones(): { open: Zone; sheltered: Zone | null; land: Zone | null } {
    const h = this.habitat, { params: { size, weed }, darters } = h
    let { creatures, food, plants } = h, land: Zone | null = null
    if (h.params.land) {
      const dry = <T>(list: T[], at: (x: T) => Vec3) => list.filter(x => h.ashore(at(x))), wet = <T>(list: T[], at: (x: T) => Vec3) => list.filter(x => !h.ashore(at(x)))
      land = { dry: true, volume: Math.max(1, size[0] - h.waterline) * size[2], food: dry(food, p => p), plants: dry(plants, p => p.pos), darters: [], creatures: dry(creatures, c => c.pos) }
      food = wet(food, p => p); plants = wet(plants, p => p.pos); creatures = wet(creatures, c => c.pos)
    }
    const { open, sheltered } = this.waters(creatures, food, plants, darters, size, weed)
    return { open, sheltered, land }
  }

  private waters(creatures: Creature[], food: Vec3[], plants: Plant[], darters: Darter[], size: Vec3, weed: Weed[]): { open: Zone; sheltered: Zone | null } {
    const depth = this.habitat.surface, volume = this.habitat.params.land ? this.habitat.volume() : size[0] * depth * size[2]
    if (!weed.length) return { open: { volume, food, plants, darters, creatures }, sheltered: null }
    const inside = weedVolume(depth, weed) * volume / (size[0] * depth * size[2]), out = <T>(list: T[], at: (x: T) => boolean) => list.filter(x => !at(x))
    return {
      open: { volume: volume - inside, food: out(food, p => inWeed(p, weed)), plants: out(plants, p => inWeed(p.pos, weed)), darters: out(darters, d => inWeed(d.pos, weed)), creatures: out(creatures, c => this.hidden(c)) },
      sheltered: { volume: inside, food: food.filter(p => inWeed(p, weed)), plants: plants.filter(p => inWeed(p.pos, weed)), darters: darters.filter(d => inWeed(d.pos, weed)), creatures: creatures.filter(c => this.hidden(c)) },
    }
  }

  /** The nearest creature worth hunting and the nearest one to fear. */
  private sizeUp(c: Creature, zone: Zone, hunts: boolean): { prey: Creature | null; threat: Creature | null; away: number } {
    const { params: { swallowing, biting }, rng } = this.habitat, reach = largestPrey(c), mood = hunts ? rng.next() : 0
    let prey: Creature | null = null, threat: Creature | null = null, nearest = senses(c, !!zone.dry) ** 2, feared = (ALARM + sight(c)) ** 2
    for (const o of zone.creatures) {
      if (o === c) continue
      if (this.habitat.parted(c.pos, o.pos)) continue
      const d = squared(c.pos, o.pos)
      if (swallowing && d < feared && largestPrey(o) >= c.form.cells) { feared = d; threat = o }
      if (hunts && d < nearest && (biting || o.form.cells <= reach) && mood < willingness(c.genome, o.genome)) { nearest = d; prey = o }
    }
    return { prey, threat, away: Math.sqrt(nearest) }
  }

  /** Food, tearable plants and darters slow enough to catch within about a sense's reach, and how densely they lie there. */
  private around(p: Plan, speed: number, plans: Map<Creature, Plan>): Forage {
    const { creature: c, zone, pull: strength, dig: depth } = p, { size, wall } = this.habitat.params, at = c.pos, right = this.habitat.rightOf(at)
    const near = (p: Vec3) => !this.habitat.parted(at, p) && Math.abs(p[0] - at[0]) < PATCH && Math.abs(p[2] - at[2]) < PATCH
    // The floor on which the zone lies, from one end to the other: all of it, or as far as the water reaches, or from there on.
    const h = this.habitat, edge = Math.min(size[0], h.waterline), start = zone.dry ? edge : 0, finish = zone.dry ? size[0] : edge
    const span = (k: 0 | 2) => {
      const split = wall && k === 0, from = split && right ? size[0] / 2 : 0, to = split && !right ? size[0] / 2 : size[k]
      return Math.max(1, Math.min(to, at[k] + PATCH) - Math.max(from, at[k] - PATCH))
    }
    const crumbs = zone.food.filter(near), plants = zone.plants.filter(p => near(p.pos) && !this.habitat.dry(p.pos) && (p.buried ? p.tough <= depth && at[1] - h.ground(at[0]) < SENSE : p.tough <= strength))
    const darters = zone.darters.filter(d => d.speed < MARGIN * speed && near(d.pos))
    const n = crumbs.length + plants.length + darters.length, buried = plants.reduce((k, x) => k + (x.buried ? 1 : 0), 0), rooted = plants.length - buried
    let rivals = 0
    if (n) for (const o of zone.creatures) {
      const q = plans.get(o)
      if (o === c || !q?.food || !near(o.pos)) continue
      const zeal = Math.min(KEENEST, q.can.speed * q.food / speed)
      rivals += zeal * (crumbs.length + (rooted && rooted * Math.min(1, q.pull / strength)) + (buried && buried * Math.min(1, q.dig / depth)) + darters.length * Math.min(1, q.can.speed / p.can.speed)) / n ** 2
    }
    if (h.params.land) {
      const from = Math.max(start, at[0] - PATCH), to = Math.min(finish, at[0] + PATCH)
      const room = zone.dry ? Math.max(1, to - from) * span(2) : h.volume(Math.min(from, edge - 1), Math.max(to, 1)) * span(2) / size[2] * zone.volume / h.volume()
      return { crumbs, plants, darters, rivals, density: n / Math.max(1, room) }
    }
    const top = h.surface, share = zone.volume / (size[0] * top * size[2])
    return { crumbs, plants, darters, rivals, density: n / (span(0) * span(2) * top * share) }
  }

  /** Decides how every creature splits its effort this second. */
  private plan(open: Zone, sheltered: Zone | null, land: Zone | null): Map<Creature, Plan> {
    const { creatures, params } = this.habitat
    if (this.held.size) {
      const here = new Set(creatures)
      for (const [hunter, prey] of this.held) if (!here.has(hunter) || !here.has(prey)) this.held.delete(hunter)
    }
    const plans = new Map<Creature, Plan>()
    for (const c of creatures) {
      const zone = land && this.habitat.ashore(c.pos) ? land : sheltered && this.hidden(c) ? sheltered : open
      const p: Plan = { creature: c, zone, can: this.abilities.now(c, zone === land && !!land), pull: pull(c), dig: this.habitat.plants.length ? dig(c) : 0, food: 0, hunt: 0, flee: 0, drift: [0, 0, 0], drive: 0, prey: null, threat: null, distance: 1 }
      plans.set(c, p)
      if (p.can.speed <= 0) continue
      // A creature drying out drops everything and makes for the water.
      if (p.zone.dry && c.homing) { p.drift = [-1, 0, 0]; p.drive = 1; continue }
      const { instincts } = c.genome, hungry = !c.sated(), unease = c.unease()
      let hunt = 0, flee = 3 * instincts.flee * c.hurt
      if (params.swallowing || params.biting) {
        // Where biting is possible, anything is fair game, though a body without an open mouth can do nothing.
        const hunts = hungry && c.chewing <= 0 && instincts.hunt > 0 && c.form.mouths.length > 0
        const seen = this.sizeUp(c, zone, hunts), held = hunts && this.held.get(c)
        p.threat = seen.threat
        if (seen.threat) flee = 3 * instincts.flee
        // It keeps at prey it has hold of, if that is still near, in sight and something it can harm.
        const keeps = held && squared(c.pos, held.pos) < (REACH + LUNGE) ** 2 && (params.biting || canSwallow(c, held)) && !(sheltered && this.hidden(held)) && !this.habitat.parted(c.pos, held.pos)
        if (held && !keeps) this.held.delete(c)
        p.prey = keeps ? held : seen.prey
        if (p.prey) {
          hunt = instincts.hunt
          p.distance = Math.max(0.5, Math.sqrt(squared(c.pos, p.prey.pos)) - REACH - STRETCH * (bodyReach(c) + bodyReach(p.prey)))
        }
      }
      const food = hungry && c.chewing <= 0 ? instincts.food : 0, comfort = hungry ? 3 * instincts.comfort * Math.abs(unease) : 0
      const light = hungry && !zone.dry ? instincts.light : 0, stem = this.habitat.flowing ? instincts.upstream : 0, total = food + hunt + flee + comfort + light + stem + 1e-6
      const ease = Math.sign(unease) * comfort, warm = ease ? this.habitat.warmer(c.pos) : p.drift
      const urge: Vec3 = [ease * warm[0] - stem, ease * (zone.dry ? 0 : warm[1]) + light, ease * warm[2]], steady = Math.hypot(...urge)
      // It takes turns at food, prey and flight. Meanwhile a steady pull only bends its course. Once that is as strong
      // as its hunger, it is pinned against the surface, the floor or a side and finds no more food. Prey and enemies
      // are often held there with it, so hunting and flight only slow down.
      const busy = food + hunt + flee + 1e-6, turns = (after: number) => after / busy * after / (Math.hypot(after, steady) + 1e-6)
      p.food = food > steady ? food / busy * (1 - (steady / food) ** PINNED) : 0; p.hunt = turns(hunt); p.flee = turns(flee)
      const lean = Math.hypot(steady, busy)
      p.drift = urge.map(v => v / lean) as Vec3
      // A hungry creature is on the move, unless its instincts are weak; a sated one stirs only to escape.
      p.drive = hungry ? Math.min(1, total) : Math.min(1, flee + stem)
      if (total < 1) { p.food *= p.drive; p.hunt *= p.drive; p.flee *= p.drive; p.drift = p.drift.map(v => v * p.drive) as Vec3 }
    }
    return plans
  }
}
