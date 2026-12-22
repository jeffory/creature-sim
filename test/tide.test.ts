import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import type { Vec3 } from '../src/sim/growth.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { pack, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const tidal = (more: Partial<HabitatParams> = {}, seed = 1) => new Habitat({ ...TANK, tide: 0.7, tideLength: 400, ...more }, seed)

test('the water falls to its lowest halfway through a tide and rises again', () => {
  const h = tidal(), at = (t: number) => { h.time = t; return +h.surface.toFixed(3) }
  expect([at(0), at(200), at(400)]).toEqual([20, 6, 20])
  expect(at(100)).toBeCloseTo(13, 5)
  h.change({ tide: 0 })
  expect(at(200)).toBe(20)
})

for (const mode of ['live', 'fast'] as const) test(`everything that drifts or swims stays under the falling surface: ${mode}`, () => {
  const h = tidal({ tideLength: 40, darters: 0.3, light: 0.3 }), l = mode === 'live' ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  for (const c of h.creatures) c.genome.instincts.light = 1
  for (let t = 0; t < 20; t++) { if (l) l.run(1); else f.step() }
  expect(h.surface).toBeLessThan(6.5)
  for (const p of [...h.food, ...h.darters.map(d => d.pos), ...h.creatures.map(c => c.pos)]) expect(p[1]).toBeLessThan(h.surface + 0.5)
  l?.dispose()
})

for (const mode of ['live', 'fast'] as const) test(`plants left dry are out of reach until the water returns: ${mode}`, () => {
  const mouth: Gene = { parent: 0, dir: 1, size: [1, 1, 1], tissue: 'mouth', repeat: 1, mirror: false, shift: [0, 0], joint: null }
  const left = (tide: number) => {
    const h = tidal({ founders: 0, foodRate: 0, tide, tideLength: 1e6 })
    h.rules = { ...h.rules, mortal: false, fertile: false }
    h.time = 5e5; h.food = []
    h.plants = Array.from({ length: 10 }, (_, i) => ({ pos: [14 + i, 7, 20] as Vec3, tough: 1.5 }))
    for (let i = 0; i < 6; i++) { const c = born(i + 1, { ...ancestor(), genes: [mouth] }, 10, [14 + 2 * i, 6, 20]); while (!c.adult) c.growCell(); h.creatures.push(c) }
    const l = mode === 'live' ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 40; t++) { for (const c of h.creatures) c.energy = 6; if (l) l.run(1); else f.step() }
    l?.dispose()
    return h.plants.length
  }
  expect(left(0.7)).toBe(10)
  expect(left(0)).toBeLessThan(3)
})

test('changing how long tides, years and blooms last does not jump to another part of them', () => {
  const h = tidal({ season: 6, seasonLength: 1000, bloom: 0.8, bloomLength: 300 }), now = () => [h.surface, h.seasonal(), h.plenty()]
  h.time = 10870
  const before = now()
  h.change({ tideLength: 420 }); h.change({ seasonLength: 1100 }); h.change({ bloomLength: 500 })
  now().forEach((v, k) => expect(v).toBeCloseTo(before[k], 6))
  const again = unpack(pack(h))
  expect([again.surface, again.seasonal(), again.plenty()]).toEqual(now())
  // From there each goes on at its new pace.
  h.time += 420
  expect(h.surface).toBeCloseTo(before[0], 6)
})

test('a tide, a year or blooms switched on later begin at their beginning', () => {
  const h = new Habitat(TANK, 1)
  h.time = 1130
  h.change({ tide: 0.8 }); h.change({ season: 8 }); h.change({ bloom: 0.9 })
  expect(h.surface).toBeCloseTo(20, 6)
  expect(h.seasonal()).toBeCloseTo(0, 6)
  expect(h.plenty()).toBeCloseTo(1, 6)
  h.time += h.params.tideLength / 2
  expect(h.surface).toBeCloseTo(4, 6)
})

test('low water is brighter at the floor, and a saved tide goes on where it was', () => {
  const lit = (t: number) => { const h = tidal({ light: 0.4, founders: 0 }), c = born(1, { ...ancestor(), genes: [{ parent: 0, dir: 1, size: [2, 2, 2], tissue: 'leaf', repeat: 1, mirror: false, shift: [0, 0], joint: null }] }, 10, [20, 1, 20]); while (!c.adult) c.growCell(); h.time = t; return h.sunlight([c])[0] }
  expect(lit(200)).toBeGreaterThan(3 * lit(0))
  const h = tidal(); h.time = 130
  expect(unpack(pack(h)).surface).toBe(h.surface)
})
