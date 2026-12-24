import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, type Genome } from '../src/sim/genome.ts'
import type { Vec3 } from '../src/sim/growth.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born, type Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const still = { food: 0, comfort: 0, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0 }
const mouth: Gene = { parent: 0, dir: 1, size: [1, 1, 1], tissue: 'mouth', repeat: 1, mirror: false, shift: [0, 0], joint: null }
const water = (p: Partial<HabitatParams> = {}) => {
  const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, ...p }, 5)
  h.food = []
  return h
}
const put = (h: Habitat, id: number, pos: Vec3, instincts: Partial<Genome['instincts']>, genes: Gene[] = []): Creature => {
  const c = born(id, { ...ancestor(), genes, instincts: { ...still, ...instincts } }, 10, pos)
  while (c.form.cells < c.body.cells.length) c.growCell()
  h.creatures.push(c)
  return c
}
function run(h: Habitat, live: boolean, seconds: number, each: () => void = () => {}) {
  const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < seconds; t++) { each(); if (l) l.run(1); else f.step() }
  l?.dispose()
}

for (const live of [false, true]) {
  const speed = live ? 'live' : 'fast-forward'
  test(`nobody crosses the wall, and food beyond it is out of reach, in ${speed}`, () => {
    const eaten = (wall: boolean) => {
      const h = water({ wall })
      h.rules = { ...h.rules, mortal: false, fertile: false }
      for (let i = 0; i < 8; i++) put(h, i + 1, [18, 6 + i, 20], { food: 1 })
      h.food = Array.from({ length: 30 }, (_, i): Vec3 => [22, 5 + i / 3, 20])
      run(h, live, 30, () => { for (const c of h.creatures) c.energy = 8 })
      return { ate: h.eaten, across: h.creatures.filter(c => c.pos[0] > 20.01).length }
    }
    expect(eaten(true)).toEqual({ ate: 0, across: 0 })
    expect(eaten(false).ate).toBeGreaterThan(5)
  })

  test(`hunters cannot reach through the wall, in ${speed}`, () => {
    const wounds = (wall: boolean) => {
      const h = water({ wall, biting: true })
      h.rules = { ...h.rules, fertile: false }
      const prey: Creature[] = []
      for (let i = 0; i < 4; i++) { put(h, 2 * i + 1, [18.5, 2 + 5 * i, 20], { hunt: 3 }, [mouth]); prey.push(put(h, 2 * i + 2, [21.5, 2 + 5 * i, 20], {}, [{ ...mouth, tissue: 'flesh' }])) }
      run(h, live, 20, () => { for (const c of h.creatures) c.energy = 8 })
      // Hunters may well eat each other, so only the prey is looked at.
      return prey.filter(c => c.hurt > 0).length
    }
    expect(wounds(true)).toBe(0)
    expect(wounds(false)).toBeGreaterThan(0)
  })
}

test('uneaten food piling up on one side does not stop it arriving on the other', () => {
  const h = water({ wall: true, foodRate: 6, plants: 0.5, maxFood: 100, maxPlants: 40 }), left = () => [h.food.filter(p => p[0] <= 20).length, h.plants.filter(p => p.pos[0] <= 20).length]
  h.addFood(1000)
  expect(h.food.length).toBe(100)
  h.food = h.food.filter(p => p[0] > 20); h.plants = h.plants.filter(p => p.pos[0] > 20)
  h.addFood(1000)
  expect(left()).toEqual([50, 20])
})

test('young stay on the side of their parent', () => {
  const h = water({ wall: true }), c = put(h, 1, [19.9, 10, 20], {})
  for (let i = 0; i < 40; i++) expect(h.apply(c, { offspring: ancestor() })!.pos[0]).toBeLessThanOrEqual(20)
})

test('contrast warms the left and cools the right, sharply only with a wall', () => {
  const open = water({ contrast: 14 }), split = water({ contrast: 14, wall: true })
  for (const h of [open, split]) {
    expect(h.heatAt([1, 10, 20])).toBeCloseTo(h.waterAt(10) + 7, 1)
    expect(h.heatAt([39, 10, 20])).toBeCloseTo(h.waterAt(10) - 7, 1)
  }
  expect(open.heatAt([19, 10, 20]) - open.heatAt([21, 10, 20])).toBeLessThan(5)
  expect(split.heatAt([19, 10, 20]) - split.heatAt([21, 10, 20])).toBeCloseTo(14)
  expect(open.warmer([20, 10, 20])[0]).toBeLessThan(-0.9)
  expect(split.warmer([19, 10, 20])).toEqual([0, 1, 0])
})

test('a wall stops the current', () => {
  expect(water({ current: 1 }).flowAt([5, 20, 5])).toBe(1)
  expect(water({ current: 1, wall: true }).flowAt([5, 20, 5])).toBe(0)
})
