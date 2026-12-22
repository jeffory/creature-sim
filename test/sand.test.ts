import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { dig, plantEnergy, takes } from '../src/sim/plants.ts'
import { pack, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const grown = (genes: Gene[], id: number) => { const c = born(id, { ...ancestor(), genes }, 15, [10, 5, 10]); while (!c.adult) c.growCell(); return c }
const FLESHY = [gene({ size: [4, 2, 1] })], STRONG = [gene({ size: [3, 1, 1], tissue: 'muscle' })]

test('only muscle digs, and more muscle digs deeper', () => {
  expect([dig(grown([], 1)), dig(grown(FLESHY, 1))]).toEqual([0, 0])
  expect(dig(grown(STRONG, 1))).toBeGreaterThan(dig(grown([gene({ tissue: 'muscle' })], 1)))
  const plant = { pos: [0, 0, 0] as [number, number, number], tough: 6 }
  expect([takes(grown(FLESHY, 1), plant), takes(grown(FLESHY, 1), { ...plant, buried: true })]).toEqual([true, false])
  expect([takes(grown(STRONG, 1), plant), takes(grown(STRONG, 1), { ...plant, buried: true })]).toEqual([false, true])
})

test('buried food feeds only those that can dig it out, in both speeds', () => {
  const left = (genes: Gene[], live: boolean) => {
    const h = new Habitat({ ...TANK, size: [20, 20, 20], founders: 0, foodRate: 0 }, 1)
    h.rules = { mortal: false, fertile: false }
    h.food = []
    h.plants = Array.from({ length: 40 }, () => { const [x, , z] = h.anywhere(); return { pos: [x, 0, z], tough: 6, buried: true } })
    for (let i = 0; i < 5; i++) h.creatures.push(grown(genes, i + 1))
    const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 60; t++) { for (const c of h.creatures) c.energy = 8; if (l) l.run(1); else f.step() }
    l?.dispose()
    expect(h.creatures.reduce((s, c) => s + c.eaten, 0)).toBeCloseTo((40 - h.plants.length) * plantEnergy(6))
    return h.plants.length
  }
  for (const live of [false, true]) {
    expect(left(FLESHY, live)).toBe(40)
    expect(left(STRONG, live)).toBeLessThan(38)
  }
})

test('sand takes its share of the food without adding energy, and lies on the floor', () => {
  const supply = (p: object) => {
    const h = new Habitat({ ...TANK, maxFood: 1e9, maxPlants: 1e9, maxBuried: 1e9, founders: 0, ...p }, 2)
    const sum = { loose: 0, buried: 0, plants: 0 }
    for (let t = 0; t < 20_000; t++) {
      h.food = []; h.plants = []
      h.addFood(1)
      sum.loose += h.food.length * TANK.foodEnergy
      for (const x of h.plants) { sum[x.buried ? 'buried' : 'plants'] += plantEnergy(x.tough); if (x.buried) expect(x.pos[1]).toBe(0) }
    }
    return sum
  }
  const all = supply({}).loose, half = supply({ sand: 0.5 }), over = supply({ sand: 1, plants: 1 })
  expect(half.buried / all).toBeCloseTo(0.5, 1)
  expect(half.loose / all).toBeCloseTo(0.5, 1)
  expect((over.buried + over.plants + over.loose) / all).toBeCloseTo(1, 1)
})

test('sand is limited apart from plants, survives a save and is shown', () => {
  const h = new Habitat({ ...TANK, sand: 0.5, plants: 0.5, maxPlants: 7, maxBuried: 5, founders: 0 }, 2)
  for (let t = 0; t < 200; t++) h.addFood(1)
  expect([h.plants.filter(p => p.buried).length, h.plants.filter(p => !p.buried).length]).toEqual([5, 7])
  expect(unpack(JSON.parse(JSON.stringify(pack(h)))).plants).toEqual(h.plants)
  const s = new Session({ ...TANK, sand: 0.5, plants: 0.3 }, 1), mine = (s as unknown as { habitat: Habitat }).habitat
  for (let t = 0; t < 60; t++) mine.addFood(1)
  const f = s.frame()
  expect(f.sand).toBe(true)
  expect(f.buried.length / 3).toBe(mine.plants.filter(p => p.buried).length)
  expect(f.plants.length / 4).toBe(mine.plants.filter(p => !p.buried).length)
})
