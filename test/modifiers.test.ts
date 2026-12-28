import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, type Genome } from '../src/sim/genome.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const empty = (p: Partial<HabitatParams>) => { const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, ...p }, 1); h.food = []; return h }
const still = { food: 0, comfort: 0, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0 }
const LEAFY = [gene({ dir: 0, tissue: 'leaf', size: [3, 1, 3] })]
const grown = (g: Partial<Genome>, id: number, y = 10) => { const c = born(id, { ...ancestor(), ...g }, 15, [10, y, 10]); while (!c.adult) c.growCell(); return c }

test('seasons warm and cool the water around its usual temperature', () => {
  const h = empty({ season: 8, seasonLength: 400 }), at = (t: number) => { h.time = t; return h.waterAt(10) }
  expect(at(0)).toBeCloseTo(18)
  expect(at(100)).toBeCloseTo(26)
  expect(at(300)).toBeCloseTo(10)
})

test('blooms bunch food together without changing how much there is', () => {
  const h = empty({ foodRate: 6, bloom: 1, bloomLength: 200, maxFood: 1e9 }), when: number[] = []
  for (let t = 0; t < 4000; t++) { const n = h.food.length; h.time = t; h.addFood(1); when.push(h.food.length - n) }
  const part = (from: number) => when.filter((_, t) => t % 200 >= from && t % 200 < from + 100).reduce((a, b) => a + b, 0)
  expect(h.food.length / 24000).toBeCloseTo(1, 1)
  expect(part(0)).toBeGreaterThan(3 * part(100))
})

/** Energy that each creature gains per second beyond what the same one gains with the settings off. */
function gain(params: Partial<HabitatParams>, genome: Partial<Genome>, y: number, live: boolean, count = 1) {
  const run = (p: Partial<HabitatParams>) => {
    const h = empty(p)
    h.rules = { ...h.rules, mortal: false, fertile: false }
    for (let i = 0; i < count; i++) h.creatures.push(grown({ instincts: still, ...genome }, i + 1, y))
    const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 20; t++) { for (const c of h.creatures) c.energy = 15; if (l) l.run(1); else f.step() }
    l?.dispose()
    return h.creatures.reduce((s, c) => s + c.eaten - c.spent, 0) / count / 20
  }
  return run(params) - run({})
}

test('leaves make energy from light, more near the surface and less when crowded, in both speeds', () => {
  for (const live of [false, true]) {
    expect(gain({ light: 0.15 }, { genes: LEAFY }, 19, live)).toBeGreaterThan(0.3)
    expect(gain({ light: 0.15 }, { genes: LEAFY }, 2, live)).toBeLessThan(0.5 * gain({ light: 0.15 }, { genes: LEAFY }, 19, live))
    expect(gain({ light: 0.15 }, { genes: [] }, 19, live)).toBeCloseTo(0)
  }
  expect(gain({ light: 0.15 }, { genes: LEAFY }, 19, false, 200)).toBeLessThan(0.7 * gain({ light: 0.15 }, { genes: LEAFY }, 19, false))
})

test('acid eats at bare surface but not at insulation', () => {
  const coat = [2, 3, 4, 5].map(dir => gene({ dir, tissue: 'insulation' }))
  const bare = gain({ acid: 0.02 }, { genes: [] }, 10, false)
  expect(bare).toBeLessThan(-0.1)
  expect(gain({ acid: 0.02 }, { genes: coat }, 10, false)).toBeGreaterThan(0.6 * bare)
})

test('a strike kills everything near it and nothing far away', () => {
  const h = empty({})
  h.creatures = [grown({}, 1), grown({}, 2)]
  h.creatures[1].pos = [38, 10, 38]
  expect(h.strike([10, 10, 10])).toEqual([1])
  expect(h.deaths.struck).toBe(1)
})

test('strikes happen at the asked-for rate in both speeds', () => {
  const h = new Habitat({ ...TANK, strikes: 20, founders: 60 }, 3), f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < 300; t++) f.step()
  expect(h.deaths.struck).toBeGreaterThan(5)
  const g = new Habitat({ ...TANK, strikes: 400, founders: 60 }, 3), l = new Live(g)
  l.run(10); l.dispose()
  expect(g.deaths.struck).toBeGreaterThan(0)
  expect(g.creatures.length).toBe(60 + g.births - Object.values(g.deaths).reduce((a, b) => a + b, 0))
})

test('spores bring back genomes from the past, even after extinction, in both speeds', () => {
  for (const live of [false, true]) {
    const h = new Habitat({ ...TANK, founders: 5, spores: 300 }, 4), old = JSON.stringify(ancestor().genes)
    h.creatures = []
    const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 20; t++) if (l) l.run(1); else f.step()
    l?.dispose()
    expect(h.creatures.length).toBeGreaterThan(0)
    expect(h.creatures.some(c => JSON.stringify(c.genome.genes) === old)).toBe(true)
  }
  const none = new Habitat({ ...TANK, founders: 5 }, 4), f = new FastForward(none, new AbilityCache())
  none.creatures = []
  for (let t = 0; t < 50; t++) f.step()
  expect(none.creatures.length).toBe(0)
})

test('settings can change while time runs, without touching what they were made from', () => {
  const made = { ...TANK }, h = new Habitat(made, 1), kept = h.params
  h.rules = { ...h.rules, fertile: false }
  h.change({ temp: 7, mutation: 2, coldBlood: true, acid: 0.03 })
  expect(h.params).toBe(kept)
  expect(h.waterAt(10)).toBeCloseTo(7)
  expect(h.rules).toMatchObject({ mutation: 2, coldBlood: true, acid: 0.03, fertile: false })
  expect(made).toEqual(TANK)
  h.change({ temp: 9 })
  expect(h.rules).toMatchObject({ mutation: 2, coldBlood: true, acid: 0.03 })
})

test('creatures struck by hand are counted once and go at the next storm, even when there are no others', () => {
  const h = empty({})
  h.creatures = [grown({}, 1), grown({}, 2)]
  h.creatures[1].pos = [38, 10, 38]
  h.smite([10, 10, 10]); h.smite([10, 10, 10])
  expect(h.deaths.struck).toBe(1)
  expect([...h.doomed]).toEqual([1])
  expect([...h.storm(1)]).toEqual([1])
  expect(h.doomed.size).toBe(0)
  expect(h.storm(1).size).toBe(0)
})
