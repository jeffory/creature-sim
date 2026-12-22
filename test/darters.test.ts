import { beforeAll, expect, test } from 'vitest'
import { averageDarter, darterEnergy, MARGIN, swiftness } from '../src/sim/darters.ts'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import type { Vec3 } from '../src/sim/growth.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born, type Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { plantEnergy } from '../src/sim/plants.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const TAIL = [gene({ tissue: 'flagellum', size: [2, 1, 1] })], BULK = [gene({ tissue: 'leaf', size: [2, 1, 2] })]
function water(p: Partial<HabitatParams> = {}, seed = 5): Habitat {
  const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, darters: 0.5, ...p }, seed)
  h.food = []
  h.rules = { ...h.rules, mortal: false, fertile: false }
  return h
}
function put(h: Habitat, genes: Gene[], pos: Vec3): Creature {
  const c = born(h.creatures.length + 1, { ...ancestor(), genes }, 10, pos)
  while (!c.adult) c.growCell()
  h.creatures.push(c)
  return c
}
function run(h: Habitat, live: boolean, seconds: number): void {
  const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < seconds; t++) { for (const c of h.creatures) c.energy = 8; if (l) l.run(1); else f.step() }
  l?.dispose()
}
/** How many of 120 darters of one speed a body catches in a while. */
function caught(genes: Gene[], speed: number, live: boolean): number {
  const h = water()
  for (let i = 0; i < 120; i++) h.darters.push({ pos: h.anywhere(), speed, way: [1, 0, 0] })
  put(h, genes, [20, 10, 20])
  run(h, live, 80)
  return h.caught
}

test('faster darters are richer, and as much food arrives whatever share of it darts', () => {
  expect(darterEnergy(1.2)).toBeGreaterThan(2 * darterEnergy(0.5))
  const rng = new Rng(3), n = 20000
  let sum = 0
  for (let i = 0; i < n; i++) { const s = swiftness(1.3, rng); expect(s).toBeLessThanOrEqual(1.3); sum += darterEnergy(s) }
  expect(sum / n / averageDarter(1.3)).toBeCloseTo(1, 1)
  const h = water({ foodRate: 6, darters: 0.5, maxDarters: 1e9, maxFood: 1e9 })
  for (let t = 0; t < 1000; t++) h.addFood(1)
  const energy = h.food.length * 5 + h.darters.reduce((s, d) => s + darterEnergy(d.speed), 0)
  expect(energy / 30000).toBeGreaterThan(0.93)
  expect(energy / 30000).toBeLessThan(1.07)
})

for (const [name, live] of [['fast-forward', false], ['live', true]] as const) {
  test(`only a creature faster than a darter can catch it, in ${name}`, () => {
    expect(caught(BULK, 0.9, live)).toBe(0)
    expect(caught(TAIL, 0.9, live)).toBeGreaterThan(1)
    expect(caught(BULK, 0.3, live)).toBeGreaterThan(1)
  })

  test(`darters stay in the water and on their own side of a wall, in ${name}`, () => {
    const h = water({ wall: true })
    for (let i = 0; i < 40; i++) h.darters.push({ pos: [i % 2 ? 19 : 21, 10, i], speed: 1.2, way: [i % 2 ? 1 : -1, 0, 0] })
    const side = new Map(h.darters.map(d => [d, h.rightOf(d.pos)]))
    put(h, BULK, [15, 10, 20])
    run(h, live, 30)
    for (const d of h.darters) {
      expect(h.rightOf(d.pos)).toBe(side.get(d))
      d.pos.forEach((v, k) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(TANK.size[k]) })
    }
  })
}

test('in live a darter flees from whoever comes near', () => {
  const h = water(), d = { pos: [22, 10, 20] as Vec3, speed: 1, way: [0, 0, 1] as Vec3 }
  h.darters.push(d)
  put(h, BULK, [20, 10, 20])
  run(h, true, 4)
  expect(d.pos[0]).toBeGreaterThan(23)
})

test('the margin leaves room between a creature and what it chases', () => { expect(MARGIN).toBeLessThan(1) })

test('darters that nobody can catch die off, so they never keep new ones from arriving', () => {
  const h = water({ foodRate: 6, darters: 0.9 })
  for (let i = 0; i < h.params.maxDarters; i++) h.darters.push({ pos: h.anywhere(), speed: 9, way: [1, 0, 0] })
  run(h, false, 200)
  expect(h.darters.filter(d => d.speed === 9).length).toBeLessThan(0.1 * h.params.maxDarters)
  expect(h.darters.length).toBeGreaterThan(50)
  expect(h.darters.length).toBeLessThan(h.params.maxDarters)
})

test('plants and darters together never bring more food than the habitat is due', () => {
  const h = water({ foodRate: 6, plants: 0.8, darters: 0.8, maxDarters: 1e9, maxPlants: 1e9, maxFood: 1e9 })
  for (let t = 0; t < 1000; t++) h.addFood(1)
  const energy = h.food.length * 5 + h.darters.reduce((s, d) => s + darterEnergy(d.speed), 0) + h.plants.reduce((s, p) => s + plantEnergy(p.tough), 0)
  expect(energy / 30000).toBeGreaterThan(0.93)
  expect(energy / 30000).toBeLessThan(1.07)
})

test('in fast-forward a creature that gives only part of its effort to food catches fewer darters', () => {
  const catches = (light: number) => {
    let n = 0
    for (let seed = 1; seed <= 6; seed++) {
      const h = water({ light: 0.01 }, seed)
      for (let i = 0; i < 120; i++) h.darters.push({ pos: h.anywhere(), speed: 0.9, way: [1, 0, 0] })
      const c = put(h, TAIL, [20, 10, 20])
      Object.assign(c, { genome: { ...c.genome, instincts: { ...c.genome.instincts, light } } })
      run(h, false, 60)
      n += h.caught
    }
    return n
  }
  expect(catches(0)).toBeGreaterThan(10)
  expect(catches(1)).toBe(0)
})

test('opening a habitat of many kinds in live does not try out every body at once', () => {
  const h = water(), cache = new AbilityCache()
  h.darters.push({ pos: [1, 1, 1], speed: 0.5, way: [1, 0, 0] })
  for (let i = 0; i < 20; i++) put(h, [gene({ size: [1 + i % 4, 1 + (i >> 2), 1] })], h.anywhere())
  const l = new Live(h, cache)
  l.run(0.5)
  expect(cache.trials).toBeLessThanOrEqual(3)
  for (let t = 0; t < 8; t++) { for (const c of h.creatures) c.energy = 8; l.run(1) }
  expect(cache.trials).toBe(20)
  l.dispose()
})
