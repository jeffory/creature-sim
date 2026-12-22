import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, type Genome } from '../src/sim/genome.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { plantEnergy, pull } from '../src/sim/plants.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)

const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const grown = (genes: Gene[], id: number) => {
  const g: Genome = { ...ancestor(), genes }, c = born(id, g, 15, [10, 10, 10])
  while (!c.adult) c.growCell()
  return c
}
const BIG = [gene({ size: [4, 2, 2] }), gene({ dir: 0, tissue: 'mouth', size: [1, 2, 2] })]

test('bulk and mouths both add to pull', () => {
  expect(pull(grown([], 1))).toBe(1)
  expect(pull(grown([gene({ size: [3, 1, 1] })], 1))).toBeGreaterThan(3)
  expect(pull(grown([gene({ size: [3, 1, 1], tissue: 'mouth' })], 1))).toBeGreaterThan(pull(grown([gene({ size: [3, 1, 1] })], 1)))
})

test('tough plants feed only creatures strong enough to tear them, in both speeds', () => {
  const left = (genes: Gene[], live: boolean) => {
    const h = new Habitat({ ...TANK, size: [20, 20, 20], founders: 0, foodRate: 0 }, 1)
    h.rules = { mortal: false, fertile: false }
    h.food = []
    h.plants = Array.from({ length: 40 }, () => ({ pos: h.anywhere(), tough: 8 }))
    for (let i = 0; i < 5; i++) h.creatures.push(grown(genes, i + 1))
    const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 60; t++) { for (const c of h.creatures) c.energy = 10; if (l) l.run(1); else f.step() }
    l?.dispose()
    const eaten = h.creatures.reduce((s, c) => s + c.eaten, 0)
    expect(eaten).toBeCloseTo((40 - h.plants.length) * plantEnergy(8))
    return h.plants.length
  }
  for (const live of [false, true]) {
    expect(left([], live)).toBe(40)
    expect(left(BIG, live)).toBeLessThan(38)
  }
})

test('plants replace drifting food without adding energy', () => {
  const supply = (plants: number) => {
    const h = new Habitat({ ...TANK, plants, maxFood: 1e9, maxPlants: 1e9, founders: 0 } as HabitatParams, 2)
    let crumbs = 0
    const tough: number[] = []
    // Counted and cleared as it comes, since adding to a great pile is slow.
    for (let t = 0; t < 20_000; t++) {
      h.food = []; h.plants = []
      h.addFood(1)
      crumbs += h.food.length
      tough.push(...h.plants.map(p => p.tough))
    }
    return { crumbs: crumbs * TANK.foodEnergy, plants: tough.reduce((s, t) => s + plantEnergy(t), 0), tough }
  }
  const none = supply(0), half = supply(0.5)
  expect(none.plants).toBe(0)
  expect((half.crumbs + half.plants) / none.crumbs).toBeCloseTo(1, 1)
  expect(half.plants / none.crumbs).toBeCloseTo(0.5, 1)
  expect(Math.min(...half.tough)).toBeLessThan(3)
  expect(Math.max(...half.tough)).toBeGreaterThan(0.8 * TANK.toughest)
})
