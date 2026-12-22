import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const small: HabitatParams = { ...TANK, size: [20, 16, 20], foodRate: TANK.foodRate / 4, founders: 10 }
const summary = (h: Habitat) => h.creatures.map(c => [c.id, c.energy, c.temp, c.pos, c.genome])

test('a population sustains itself in fast-forward without exceeding what its food supports', () => {
  const h = new Habitat(TANK, 1), f = new FastForward(h, new AbilityCache())
  let peak = 0
  for (let t = 0; t < 600; t++) { f.step(); peak = Math.max(peak, h.creatures.length) }
  expect(h.time).toBe(600)
  expect(h.creatures.length).toBeGreaterThan(20)
  expect(peak).toBeLessThan(250)
  expect(Math.max(...h.creatures.map(c => c.generation))).toBeGreaterThan(5)
})

test('fast-forward repeats exactly from the same seed', () => {
  const run = (seed: number) => { const h = new Habitat(small, seed), f = new FastForward(h, new AbilityCache()); for (let t = 0; t < 200; t++) f.step(); return summary(h) }
  expect(run(4)).toEqual(run(4))
  expect(run(4)).not.toEqual(run(5))
})

test('live creatures eat, breed and die by real movement, and repeat exactly from the same seed', () => {
  const run = () => { const h = new Habitat(small, 3), l = new Live(h); l.run(60); l.dispose(); return h }
  const a = run(), b = run()
  expect(a.time).toBeCloseTo(60)
  expect(a.eaten).toBeGreaterThan(20)
  expect(a.births).toBeGreaterThan(0)
  expect(summary(a)).toEqual(summary(b))
})

test('a habitat can switch between live and fast-forward and keep its creatures', () => {
  const h = new Habitat(small, 6), l = new Live(h)
  l.run(5); l.dispose()
  const ids = h.creatures.map(c => c.id)
  const f = new FastForward(h, new AbilityCache())
  f.step()
  expect(h.creatures.filter(c => ids.includes(c.id)).length).toBeGreaterThan(ids.length * 0.7)
  const again = new Live(h)
  again.run(5); again.dispose()
  expect(h.creatures.length).toBeGreaterThan(0)
})

test('births and deaths can be switched off to study bodies on their own', () => {
  for (const mode of ['live', 'fast']) {
    const h = new Habitat(small, 8)
    h.rules = { mortal: false, fertile: false }
    const ids = h.creatures.map(c => c.id)
    if (mode === 'live') { const l = new Live(h); l.run(60); l.dispose() }
    else { const f = new FastForward(h, new AbilityCache()); for (let t = 0; t < 60; t++) f.step() }
    expect(h.creatures.map(c => c.id)).toEqual(ids)
    expect(h.creatures[0].spent).toBeGreaterThan(5)
  }
})

test('creatures and food stay inside the tank', () => {
  const h = new Habitat(small, 7), l = new Live(h)
  l.run(30); l.dispose()
  for (const p of [...h.creatures.map(c => c.pos), ...h.food]) p.forEach((v, k) => {
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThanOrEqual(small.size[k])
  })
})

test('the mutation rate of a habitat sets how much offspring differ', () => {
  const changed = (mutation: number) => {
    const h = new Habitat({ ...small, mutation }, 9), f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 150; t++) f.step()
    return h.creatures.filter(c => c.body.cells.length > 1).length / h.creatures.length
  }
  expect(changed(0)).toBe(0)
  expect(changed(3)).toBeGreaterThan(changed(0.3))
})
