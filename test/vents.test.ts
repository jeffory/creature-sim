import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor } from '../src/sim/genome.ts'
import type { Vec3 } from '../src/sim/growth.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const water = (p: Partial<HabitatParams>, seed = 3) => new Habitat({ ...TANK, founders: 0, ...p }, seed)
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])

test('a vent heats the water close to it and hardly any further off', () => {
  const h = water({ vents: 1, ventHeat: 20 }), [x, y, z] = h.vents()[0], open = h.waterAt(y)
  expect(h.heatAt([x, y, z])).toBeCloseTo(open + 20)
  expect(h.heatAt([x, y + 5, z])).toBeGreaterThan(h.waterAt(y + 5) + 5)
  expect(h.heatAt([(x + 20) % 40, y, (z + 20) % 40])).toBeLessThan(open + 1)
})

test('vents are on the floor, in the same places for the same seed, and none are open unless asked for', () => {
  const h = water({ vents: 3 })
  expect(h.vents()).toEqual(water({ vents: 3 }).vents())
  expect(h.vents()).toHaveLength(3)
  for (const v of h.vents()) expect(v[1]).toBe(0)
  h.change({ vents: 1 })
  expect(h.vents()).toEqual(water({ vents: 3 }).vents().slice(0, 1))
  expect(water({}).vents()).toEqual([])
})

test('about half the food rises from vents, without there being more of it', () => {
  const near = (vents: number) => {
    const h = water({ vents, maxFood: 1e6 }), [v] = water({ vents: 1 }).vents()
    h.food = []
    h.addFood(1000)
    return { all: h.food.length, near: h.food.filter(p => flat(p, v) < 8 && p[1] < 12).length }
  }
  const none = near(0), one = near(1)
  expect(one.all).toBeGreaterThan(0.93 * none.all)
  expect(one.all).toBeLessThan(1.07 * none.all)
  expect(one.near).toBeGreaterThan(0.4 * one.all)
  expect(none.near).toBeLessThan(0.1 * none.all)
})

test('warmth lies straight up in still water, and towards a vent beside one', () => {
  expect(water({}).warmer([20, 10, 20])).toEqual([0, 1, 0])
  const h = water({ vents: 1, ventHeat: 20 }), [x, , z] = h.vents()[0], side = x > 20 ? -5 : 5
  const [dx, , dz] = h.warmer([x + side, 1, z])
  expect(Math.sign(dx)).toBe(-Math.sign(side))
  expect(Math.abs(dx)).toBeGreaterThan(0.8)
  expect(Math.abs(dz)).toBeLessThan(0.1)
})

test('chilled creatures that seek comfort gather round a vent, in both speeds', () => {
  const distance = (comfort: number, live: boolean) => {
    const h = water({ vents: 1, ventHeat: 18, temp: 4, foodRate: 0 }), [x, , z] = h.vents()[0], side = x > 20 ? -9 : 9
    h.food = []
    h.rules = { ...h.rules, mortal: false, fertile: false }
    const g = { ...ancestor(), instincts: { food: 0, comfort, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0 } }
    for (let i = 0; i < 12; i++) h.creatures.push(born(i + 1, g, 12, [x + side, 2, z]))
    const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 60; t++) { for (const c of h.creatures) c.energy = 8; if (l) l.run(1); else f.step() }
    l?.dispose()
    return h.creatures.reduce((s, c) => s + flat(c.pos, [x, 0, z]), 0) / h.creatures.length
  }
  for (const live of [false, true]) expect(distance(1, live)).toBeLessThan(0.75 * distance(0, live))
})
