import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, mutate } from '../src/sim/genome.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const still = { food: 0, comfort: 0, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0 }

/** Twelve creatures that only do what is asked of them, after some seconds in a current. */
function drift(live: boolean, y: number, upstream: number, seconds: number, p: Partial<HabitatParams> = {}, energy = 8) {
  const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, current: 0.6, ...p }, 5)
  h.food = []
  h.rules = { ...h.rules, mortal: false, fertile: false }
  const g = { ...ancestor(), instincts: { ...still, upstream } }
  for (let i = 0; i < 12; i++) h.creatures.push(born(i + 1, g, energy, [20, y, 20]))
  const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < seconds; t++) { for (const c of h.creatures) c.energy = energy; if (l) l.run(1); else f.step() }
  l?.dispose()
  return { x: h.creatures.reduce((s, c) => s + c.pos[0], 0) / h.creatures.length, h }
}

for (const live of [false, true]) {
  const speed = live ? 'live' : 'fast-forward'
  test(`a current carries the idle along, faster near the surface, in ${speed}`, () => {
    const top = drift(live, 19, 0, 20).x, bottom = drift(live, 2, 0, 20).x
    expect(top).toBeGreaterThan(29)
    expect(top).toBeLessThan(33)
    expect(bottom).toBeGreaterThan(20)
    expect(bottom).toBeLessThan(23)
    expect(drift(live, 19, 0, 20, { current: 0 }).x).toBeCloseTo(20, 0)
  })

  test(`whoever reaches the far side is swept away and counted, in ${speed}`, () => {
    const { h } = drift(live, 19, 0, 60)
    expect(h.creatures).toHaveLength(0)
    expect(h.deaths.swept).toBe(12)
    expect(drift(live, 19, 0, 60, { current: 0 }).h.deaths.swept).toBe(0)
  })

  test(`creatures with the urge swim upstream, even when they are full, in ${speed}`, () => {
    for (const energy of [8, 1000]) expect(drift(live, 10, 1, 20, {}, energy).x).toBeLessThan(drift(live, 10, 0, 20, {}, energy).x - 4)
  })
}

test('loose food drifts and leaves with the current, but plants hold fast', () => {
  const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, current: 1 }, 5), f = new FastForward(h, new AbilityCache())
  h.food = [[10, 20, 10], [35, 20, 10]]
  h.plants = [{ pos: [10, 20, 10], tough: 3 }]
  for (let t = 0; t < 10; t++) f.step()
  expect(h.food).toHaveLength(1)
  expect(h.food[0][0]).toBeCloseTo(20)
  expect(h.plants[0].pos[0]).toBe(10)
})

test('about half the food is washed in from upstream', () => {
  const share = (current: number) => {
    const h = new Habitat({ ...TANK, founders: 0, current, maxFood: 1e6 }, 5)
    h.food = []
    h.addFood(1000)
    return h.food.filter(p => p[0] < 5).length / h.food.length
  }
  expect(share(0.5)).toBeGreaterThan(0.5)
  expect(share(0.5)).toBeLessThan(0.62)
  expect(share(0)).toBeLessThan(0.16)
})

test('weed breaks the current', () => {
  const h = new Habitat({ ...TANK, founders: 0, current: 1, weed: [{ x: 20, z: 20, r: 6 }] }, 5)
  expect(h.flowAt([20, 20, 20])).toBeLessThan(0.3 * h.flowAt([5, 20, 5]))
})

test('the urge to swim upstream starts at nothing and mutates in either direction', () => {
  const rng = new Rng(1), some = { ...ancestor(), instincts: { ...ancestor().instincts, upstream: 1 } }
  expect(ancestor().instincts.upstream).toBe(0)
  const seen = Array.from({ length: 400 }, () => mutate(some, rng, 1).instincts.upstream)
  expect(seen.some(v => v > 1.1)).toBe(true)
  expect(seen.some(v => v < 0.9)).toBe(true)
})
