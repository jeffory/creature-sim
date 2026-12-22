import { ancestor } from './genome.ts'
import { grow } from './growth.ts'
import { Habitat, SENSE } from './habitat.ts'
import { canSwallow, GULP, meal, willingness } from './hunting.ts'
import { type Creature, live } from './life.ts'
import { type Ability, type AbilityCache, REACH, runTrial } from './trial.ts'

/** Average distance to the nearest of randomly scattered points, for a density of one. */
const NEAREST = 0.554
/** How much further creatures travel per meal because rivals chase the same food; matched to live runs. */
const RIVALRY = 1.8

/** How near a bigger creature must be to cause alarm. */
const ALARM = 6

/** How one creature spends a second: shares of its effort, and what it is after. */
interface Plan {
  creature: Creature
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

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Moves a habitat on in one-second steps, using measured abilities in place of physics. */
export class FastForward {
  private habitat: Habitat
  private abilities: AbilityCache
  private newborn: Ability

  constructor(habitat: Habitat, abilities: AbilityCache) {
    this.habitat = habitat
    this.abilities = abilities
    this.newborn = runTrial(grow(ancestor()))
  }

  private ability(c: Creature): Ability {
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
    const h = this.habitat, { rng, params } = h, volume = params.size[0] * params.size[1] * params.size[2]
    h.addFood(1)
    const plans = this.plan(volume)
    const eaten = new Set<Creature>(), meals = new Map<Creature, number>()
    for (const p of plans.values()) {
      if (!p.prey || eaten.has(p.creature) || eaten.has(p.prey)) continue
      // It closes at its own speed towards the prey, less the prey's speed away; ambush is always possible.
      const pace = p.can.speed * p.hunt, closing = Math.max(0.05 * pace, pace - plans.get(p.prey)!.can.speed * plans.get(p.prey)!.flee)
      if (!rng.chance(1 - Math.exp(-closing / p.distance))) continue
      eaten.add(p.prey)
      meals.set(p.creature, meal(p.prey))
      p.creature.chewing = p.creature.chewTime() * p.prey.form.cells
      h.apply(p.prey, { death: 'eaten' })
    }

    const survivors: Creature[] = []
    for (const [c, p] of plans) {
      if (eaten.has(c)) continue
      if (!p.can.sound) { h.apply(c, { death: 'unsound' }); continue }
      const effort = { thrust: p.can.thrustPower * p.drive, muscle: p.can.musclePower * p.drive }
      let gained = meals.get(c) ?? 0
      if (p.food > 0) {
        const bites = Math.min(h.food.length, rng.poisson(this.feedingRate(c, p.can.speed * p.food, h.food.length / volume)))
        for (let i = 0; i < bites; i++) h.food.splice(rng.int(h.food.length), 1)
        gained += bites * params.foodEnergy
        h.eaten += bites
      }
      if (p.drive > 0) {
        const roam = p.can.speed * (p.drive - Math.abs(p.climb)) * 0.7
        c.pos[1] += p.can.speed * p.climb + roam * rng.gauss()
        c.pos[0] += roam * rng.gauss()
        c.pos[2] += roam * rng.gauss()
        h.keepInside(c.pos)
      }
      c.chewing = Math.max(0, c.chewing - 1)
      const outcome = live(c, 1, h.waterAt(c.pos[1]), effort, gained, rng, h.rules), child = h.apply(c, outcome)
      if (!outcome.death) survivors.push(c)
      if (child) survivors.push(child)
    }
    h.creatures = survivors
    h.time += 1
  }

  /** Decides how every creature splits its effort this second. */
  private plan(volume: number): Map<Creature, Plan> {
    const { creatures, params, rng } = this.habitat
    /** Chance that at least one of `count` scattered creatures is within a distance. */
    const near = (count: number, within: number) => 1 - Math.exp(-count / volume * (4 / 3) * Math.PI * within ** 3)
    // Everything a creature could swallow comes before it in this order; everything that could swallow it, after.
    const bySize = params.swallowing ? [...creatures].sort((a, b) => a.form.cells - b.form.cells) : []
    const smaller = (limit: number) => {
      let lo = 0, hi = bySize.length
      while (lo < hi) { const mid = (lo + hi) >> 1; if (bySize[mid].form.cells <= limit) lo = mid + 1; else hi = mid }
      return lo
    }
    const plans = new Map<Creature, Plan>()
    for (const c of creatures) {
      const p: Plan = { creature: c, can: this.ability(c), food: 0, hunt: 0, flee: 0, climb: 0, drive: 0, prey: null, distance: 1 }
      plans.set(c, p)
      if (p.can.speed <= 0) continue
      const { instincts } = c.genome, hungry = !c.sated(), unease = c.unease()
      let hunt = 0, flee = 0
      if (params.swallowing) {
        const threats = bySize.length - smaller(GULP * c.form.cells - 1e-9)
        flee = 3 * instincts.flee * near(threats, ALARM)
        const choice = smaller(c.form.cells / GULP)
        if (hungry && c.chewing <= 0 && choice && instincts.hunt > 0 && rng.chance(near(choice, SENSE))) {
          const prey = bySize[rng.int(choice)]
          if (canSwallow(c, prey)) {
            p.prey = prey
            hunt = instincts.hunt * willingness(c.genome, prey.genome)
            p.distance = Math.max(0.5, Math.min(SENSE, NEAREST * (choice / volume) ** (-1 / 3)) - REACH)
          }
        }
      }
      const food = hungry && c.chewing <= 0 ? instincts.food : 0, comfort = hungry ? 3 * instincts.comfort * Math.abs(unease) : 0
      const total = food + hunt + flee + comfort + 1e-6
      p.food = food / total; p.hunt = hunt / total; p.flee = flee / total; p.climb = Math.sign(unease) * comfort / total
      // A hungry creature is always on the move; a sated one stirs only to escape.
      p.drive = hungry ? 1 : Math.min(1, flee)
      if (!hungry) p.flee = p.drive
    }
    return plans
  }

  /** Pieces of food reached per second at a given speed and food density. */
  private feedingRate(c: Creature, speed: number, density: number): number {
    if (speed < 1e-3 || density <= 0) return 0
    const sensed = 1 - Math.exp(-density * (4 / 3) * Math.PI * SENSE ** 3)
    const travel = Math.max(0.5, RIVALRY * NEAREST * density ** (-1 / 3) - REACH) / speed
    // With nothing in range, it wanders until something is.
    const search = 1 / (density * Math.PI * SENSE ** 2 * speed)
    return 1 / (travel + (1 - sensed) * search + c.chewTime())
  }
}
