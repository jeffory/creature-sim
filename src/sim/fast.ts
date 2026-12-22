import { ancestor } from './genome.ts'
import { grow } from './growth.ts'
import { Habitat, SENSE } from './habitat.ts'
import { type Creature, live } from './life.ts'
import { type Ability, type AbilityCache, REACH, runTrial } from './trial.ts'

/** Average distance to the nearest of randomly scattered points, for a density of one. */
const NEAREST = 0.554
/** How much further creatures travel per meal because rivals chase the same food; matched to live runs. */
const RIVALRY = 1.8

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
    const survivors: Creature[] = []
    for (const c of h.creatures) {
      const can = this.ability(c), sated = c.sated(), effort = { thrust: 0, muscle: 0 }
      let eaten = 0
      if (!can.sound) { h.apply(c, { death: 'unsound' }); continue }
      if (!sated && can.speed > 0) {
        effort.thrust = can.thrustPower; effort.muscle = can.musclePower
        const { food, comfort } = c.genome.instincts, unease = c.unease()
        const pull = 3 * comfort * Math.abs(unease), towardsFood = food / (food + pull + 1e-6)
        const bites = Math.min(h.food.length, rng.poisson(this.feedingRate(c, can.speed * towardsFood, h.food.length / volume)))
        for (let i = 0; i < bites; i++) h.food.splice(rng.int(h.food.length), 1)
        eaten = bites * params.foodEnergy
        h.eaten += bites
        c.pos[1] += can.speed * ((1 - towardsFood) * Math.sign(unease) + towardsFood * 0.7 * rng.gauss())
        c.pos[0] += can.speed * towardsFood * 0.7 * rng.gauss()
        c.pos[2] += can.speed * towardsFood * 0.7 * rng.gauss()
        h.keepInside(c.pos)
      }
      const outcome = live(c, 1, h.waterAt(c.pos[1]), effort, eaten, rng, h.rules), child = h.apply(c, outcome)
      if (!outcome.death) survivors.push(c)
      if (child) survivors.push(child)
    }
    h.creatures = survivors
    h.time += 1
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
