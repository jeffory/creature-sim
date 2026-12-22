import { beforeAll, expect, test } from 'vitest'
import { darterEnergy } from '../src/sim/darters.ts'
import { Habitat, type Meal, TANK } from '../src/sim/habitat.ts'
import { plantEnergy } from '../src/sim/plants.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { inWeed, plantWeed } from '../src/sim/weed.ts'
import { Rng } from '../src/sim/rng.ts'

beforeAll(initPhysics)
const MEALS: Meal[] = ['loose', 'plants', 'darters', 'buried']
const still = (more = {}) => { const h = new Habitat({ ...TANK, foodRate: 0, ...more }, 1); h.food = []; return h }
const energy = (h: Habitat) => 5 * h.food.length + h.plants.reduce((s, p) => s + plantEnergy(p.tough), 0) + h.darters.reduce((s, d) => s + darterEnergy(d.speed), 0)

test('every kind of handful is worth about as much', () => {
  for (const meal of MEALS) {
    let sum = 0
    for (let i = 0; i < 60; i++) { const h = still(); h.rng.next(); for (let k = 0; k < i; k++) h.rng.next(); h.feed([20, 10, 20], meal); sum += energy(h) / 60 }
    expect(sum, meal).toBeGreaterThan(105); expect(sum, meal).toBeLessThan(145)
  }
})

test('a handful is of the kind asked for, easy to hard, and lands near the spot', () => {
  const h = still()
  for (let i = 0; i < 6; i++) for (const meal of ['plants', 'darters', 'buried'] as const) h.feed([20, 10, 20], meal)
  expect(h.food).toHaveLength(0)
  const plants = h.plants.filter(p => !p.buried), buried = h.plants.filter(p => p.buried)
  for (const hard of [plants.map(p => p.tough), buried.map(p => p.tough)]) { expect(Math.min(...hard)).toBeLessThan(4); expect(Math.max(...hard)).toBeGreaterThan(10) }
  expect(h.darters.length).toBeGreaterThan(20)
  for (const p of buried) expect(p.pos[1]).toBe(0)
  for (const p of [...h.plants.map(p => p.pos), ...h.darters.map(d => d.pos)]) expect(Math.hypot(p[0] - 20, p[2] - 20)).toBeLessThan(15)
})

test('plants and buried food are never put under weed, where nobody strong enough could reach them', () => {
  const weed = plantWeed(TANK.size, 0.4, new Rng(1)), h = still({ weed }), [x, z] = [weed[0].x ?? 0, weed[0].z ?? 0] as [number, number]
  for (let i = 0; i < 10; i++) { h.feed([x, 1, z], 'plants'); h.feed([x, 1, z], 'buried') }
  expect(h.plants.length).toBeGreaterThan(10)
  expect(h.plants.filter(p => inWeed(p.pos, weed))).toHaveLength(0)
})

test('handfuls keep to their side of the glass, and the oldest makes room when there is too much', () => {
  const h = still({ wall: true })
  h.feed([30, 10, 20], 'plants')
  const other = h.plants.length
  for (let i = 0; i < 100; i++) for (const meal of MEALS) h.feed([19, 10, 20], meal)
  const { maxPlants, maxBuried, maxDarters } = h.params, left = h.plants.filter(p => !p.buried && p.pos[0] < 20)
  expect(h.plants.filter(p => p.pos[0] > 20)).toHaveLength(other)
  expect(h.plants.filter(p => !p.buried).length).toBeLessThanOrEqual(2 * maxPlants)
  expect(h.plants.filter(p => p.buried).length).toBeLessThanOrEqual(2 * maxBuried)
  expect(h.darters.length).toBeLessThanOrEqual(2 * maxDarters)
  const oldest = left[0]
  h.feed([10, 10, 20], 'plants')
  expect(h.plants).not.toContain(oldest)
})
