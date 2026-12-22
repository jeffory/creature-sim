import { ancestor } from './genome.ts'
import { grow, type Vec3 } from './growth.ts'
import { Habitat, SENSE } from './habitat.ts'
import { ALARM, bite, canSwallow, foodShare, largestPrey, meal, chewing, willingness } from './hunting.ts'
import { type Creature, live } from './life.ts'
import { type Plant, plantEnergy, pull } from './plants.ts'
import { type Ability, type AbilityCache, REACH, runTrial } from './trial.ts'
import { fits, inWeed, outOfWeed, towardsWeed, weedVolume } from './weed.ts'

/** Average distance to the nearest of randomly scattered points, for a density of one. */
const NEAREST = 0.554
/** How much further creatures travel per meal because rivals chase the same food; matched to live runs. */
const RIVALRY = 1.8

/** Open water, or the inside of the weed. Whatever is in one cannot reach the other without swimming across. */
interface Zone {
  volume: number
  food: Vec3[]
  /** From softest to toughest. */
  plants: Plant[]
  /** From smallest to largest. */
  bySize: Creature[]
  /** The largest prey each creature could swallow, in ascending order. */
  reaches: number[]
}

/** Prey is this much nearer than if creatures were scattered evenly, since families stay close; matched to live runs. */
const KIN = 0.65
/** Bites a creature can take in one second. */
const MOST_BITES = 8

/** How one creature spends a second: shares of its effort, and what it is after. */
interface Plan {
  creature: Creature
  zone: Zone
  can: Ability
  food: number
  hunt: number
  flee: number
  /** Share spent on finding better water; positive is upwards. */
  climb: number
  drive: number
  prey: Creature | null
  distance: number
}

/** How many entries of an ascending list satisfy a limit. */
function count<T>(list: T[], within: (x: T) => boolean): number {
  let lo = 0, hi = list.length
  while (lo < hi) { const mid = (lo + hi) >> 1; if (within(list[mid])) lo = mid + 1; else hi = mid }
  return lo
}

/** Pieces of food reached per second at a given speed and food density, when each takes `chew` seconds to swallow. */
function feedingRate(speed: number, density: number, chew: number): number {
  if (speed < 1e-3 || density <= 0) return 0
  const sensed = 1 - Math.exp(-density * (4 / 3) * Math.PI * SENSE ** 3)
  const travel = Math.max(0.5, RIVALRY * NEAREST * density ** (-1 / 3) - REACH) / speed
  // With nothing in range, it wanders until something is.
  const search = 1 / (density * Math.PI * SENSE ** 2 * speed)
  return 1 / (travel + (1 - sensed) * search + chew)
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Moves a habitat on in one-second steps, using measured abilities in place of physics. */
export class FastForward {
  private habitat: Habitat
  private abilities: AbilityCache
  private newborn: Ability
  /** Who each hunter bit last, and so still has within reach. */
  private held = new Map<Creature, Creature>()

  constructor(habitat: Habitat, abilities: AbilityCache) {
    this.habitat = habitat
    this.abilities = abilities
    this.newborn = runTrial(grow(ancestor()))
  }

  private ability(c: Creature): Ability {
    const can = this.warm(c), v = Math.min(1, c.vigour)
    // Measured: with less effort, power falls nearly in step but speed falls more slowly.
    return v === 1 ? can : { sound: can.sound, speed: can.speed * v ** 0.6, thrustPower: can.thrustPower * v, musclePower: can.musclePower * v, power: can.power * v }
  }

  private warm(c: Creature): Ability {
    if (c.form.cells === 1) return this.newborn
    const adult = this.abilities.of(c.genome, c.body)
    if (c.adult) return adult
    const t = (c.form.cells - 1) / (c.body.cells.length - 1)
    return {
      sound: adult.sound,
      speed: mix(this.newborn.speed, adult.speed, t),
      thrustPower: mix(this.newborn.thrustPower, adult.thrustPower, t),
      musclePower: mix(this.newborn.musclePower, adult.musclePower, t),
      power: mix(this.newborn.power, adult.power, t),
    }
  }

  step(): void {
    const h = this.habitat, { rng, params } = h, { weed } = params
    h.addFood(1)
    const struck = h.storm(1)
    if (struck.size) h.creatures = h.creatures.filter(c => !struck.has(c.id))
    const sun = new Map(h.sunlight(h.creatures).map((e, i) => [h.creatures[i], e]))
    const { open, sheltered } = this.zones(), plans = this.plan(open, sheltered)
    const eaten = new Set<Creature>(), meals = new Map<Creature, number>()
    for (const p of plans.values()) {
      if (!p.prey || eaten.has(p.creature) || eaten.has(p.prey)) continue
      // It closes at its own speed towards the prey, less the prey's speed away; ambush is always possible.
      const pace = p.can.speed * p.hunt, closing = Math.max(0.05 * pace, pace - plans.get(p.prey)!.can.speed * plans.get(p.prey)!.flee)
      if (!rng.chance(1 - Math.exp(-closing / p.distance))) continue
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
      if (p.food > 0) {
        const { food, plants, volume } = p.zone, strength = pull(c)
        let edible = plants.length ? count(plants, x => x.tough <= strength) : 0
        const richness = edible ? plants.slice(0, edible).reduce((s, x) => s + plantEnergy(x.tough), 0) : 0
        const chew = c.chewTime() / c.vigour * (food.length + richness / params.foodEnergy) / Math.max(1, food.length + edible)
        const bites = Math.min(food.length + edible, rng.poisson(feedingRate(p.can.speed * p.food, (food.length + edible) / volume, chew)))
        for (let i = 0; i < bites; i++) {
          const at = rng.int(food.length + edible)
          if (at < food.length) { food.splice(at, 1); gained += params.foodEnergy * foodShare(c.genome); h.eaten++ }
          else { gained += plantEnergy(plants.splice(at - food.length, 1)[0].tough); edible-- }
        }
      }
      if (p.drive > 0) {
        // Small creatures flee into weed if there is any; others just flee.
        const hide = weed.length && fits(c) && p.zone === open ? p.flee : 0
        const roam = p.can.speed * (p.drive - Math.abs(p.climb) - hide) * 0.7
        c.pos[1] += p.can.speed * p.climb + roam * rng.gauss()
        c.pos[0] += roam * rng.gauss()
        c.pos[2] += roam * rng.gauss()
        if (hide) towardsWeed(c.pos, weed, p.can.speed * hide)
        h.keepInside(c.pos)
      }
      if (weed.length && !fits(c)) outOfWeed(c.pos, weed)
      c.chewing = Math.max(0, c.chewing - c.vigour)
      const outcome = live(c, 1, h.waterAt(c.pos[1]), effort, gained, rng, h.rules), child = h.apply(c, outcome)
      if (!outcome.death) survivors.push(c)
      if (child) survivors.push(child)
    }
    h.creatures = [...survivors, ...h.hatching(1)]
    if (sheltered) h.food = [...open.food, ...sheltered.food]
    h.plants = sheltered ? [...open.plants, ...sheltered.plants] : open.plants
    h.time += 1
  }

  private hidden(c: Creature): boolean { return fits(c) && inWeed(c.pos, this.habitat.params.weed) }

  /** Sorts food and creatures into those in open water and those among the weed, if there is any. */
  private zones(): { open: Zone; sheltered: Zone | null } {
    const { creatures, food, plants, params: { size, weed, swallowing, biting } } = this.habitat, volume = size[0] * size[1] * size[2]
    const tough = [...plants].sort((a, b) => a.tough - b.tough)
    const zone = (volume: number, food: Vec3[], plants: Plant[], bySize: Creature[]): Zone => ({ volume, food, plants, bySize, reaches: bySize.map(largestPrey).sort((a, b) => a - b) })
    const bySize = swallowing || biting ? [...creatures].sort((a, b) => a.form.cells - b.form.cells) : []
    if (!weed.length) return { open: zone(volume, food, tough, bySize), sheltered: null }
    const inside = weedVolume(size, weed)
    return {
      open: zone(volume - inside, food.filter(p => !inWeed(p, weed)), tough.filter(p => !inWeed(p.pos, weed)), bySize.filter(c => !this.hidden(c))),
      sheltered: zone(inside, food.filter(p => inWeed(p, weed)), tough.filter(p => inWeed(p.pos, weed)), bySize.filter(c => this.hidden(c))),
    }
  }

  /** Decides how every creature splits its effort this second. */
  private plan(open: Zone, sheltered: Zone | null): Map<Creature, Plan> {
    const { creatures, params, rng } = this.habitat
    /** Chance that at least one of `count` scattered creatures is within a distance. */
    const near = (count: number, within: number, volume: number) => 1 - Math.exp(-count / volume * (4 / 3) * Math.PI * within ** 3)
    if (this.held.size) {
      const here = new Set(creatures)
      for (const [hunter, prey] of this.held) if (!here.has(hunter) || !here.has(prey)) this.held.delete(hunter)
    }
    const plans = new Map<Creature, Plan>()
    for (const c of creatures) {
      const zone = sheltered && this.hidden(c) ? sheltered : open, { bySize, reaches, volume } = zone
      const p: Plan = { creature: c, zone, can: this.ability(c), food: 0, hunt: 0, flee: 0, climb: 0, drive: 0, prey: null, distance: 1 }
      plans.set(c, p)
      if (p.can.speed <= 0) continue
      const { instincts } = c.genome, hungry = !c.sated(), unease = c.unease()
      let hunt = 0, flee = 0
      if (params.swallowing || params.biting) {
        const reach = largestPrey(c)
        const threats = !params.swallowing ? 0 : reaches.length - count(reaches, r => r < c.form.cells)
        flee = 3 * instincts.flee * Math.max(c.hurt, near(threats, ALARM, volume))
        // Where biting is possible, anything is fair game, though bare bodies without a mouth can do nothing.
        const choice = params.biting ? (c.form.mouths.length ? bySize.length : 0) : count(bySize, o => o.form.cells <= reach)
        if (hungry && c.chewing <= 0 && choice && instincts.hunt > 0 && rng.chance(near(choice, SENSE, volume))) {
          const held = this.held.get(c), prey = held && !(sheltered && this.hidden(held)) ? held : bySize[rng.int(choice)]
          if (prey !== c) {
            p.prey = prey
            hunt = instincts.hunt * willingness(c.genome, prey.genome)
            p.distance = Math.max(0.5, Math.min(SENSE, prey === held ? 0 : KIN * NEAREST * (choice / volume) ** (-1 / 3)) - REACH)
          }
        }
      }
      const food = hungry && c.chewing <= 0 ? instincts.food : 0, comfort = hungry ? 3 * instincts.comfort * Math.abs(unease) : 0
      const light = hungry ? instincts.light : 0, total = food + hunt + flee + comfort + light + 1e-6
      p.food = food / total; p.hunt = hunt / total; p.flee = flee / total; p.climb = (Math.sign(unease) * comfort + light) / total
      // A hungry creature is on the move, unless its instincts are weak; a sated one stirs only to escape.
      p.drive = hungry ? Math.min(1, total) : Math.min(1, flee)
      if (total < 1) { p.food *= p.drive; p.hunt *= p.drive; p.flee *= p.drive; p.climb *= p.drive }
      if (!hungry) p.flee = p.drive
    }
    return plans
  }
}
