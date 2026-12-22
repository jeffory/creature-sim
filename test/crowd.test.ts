import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const grown = (genes: Gene[], id: number, h: Habitat) => { const c = born(id, { ...ancestor(), genes }, 8, h.anywhere()); while (!c.adult) c.growCell(); return c }

/** Energy found per second by each of `n` bare cells, and the food left lying about. */
function forage(n: number, live: boolean, seed: number): { found: number; left: number } {
  const h = new Habitat({ ...TANK, founders: 0 }, seed)
  h.rules = { ...h.rules, mortal: false, fertile: false }
  for (let i = 0; i < n; i++) h.creatures.push(grown([], i + 1, h))
  const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache()), seconds = 90
  let left = 0
  for (let t = 0; t < seconds; t++) { for (const c of h.creatures) c.energy = 8; if (l) l.run(1); else f.step(); left += h.food.length / seconds }
  l?.dispose()
  return { found: h.creatures.reduce((s, c) => s + c.eaten, 0) / seconds / n, left }
}

test('both speeds find about as much food, whether creatures are few or many', () => {
  for (const n of [8, 60]) {
    const over = (live: boolean) => [5, 6, 7].map(seed => forage(n, live, seed)).reduce((a, b) => ({ found: a.found + b.found, left: a.left + b.left }))
    const live = over(true), fast = over(false)
    expect(fast.found / live.found).toBeGreaterThan(0.7)
    expect(fast.found / live.found).toBeLessThan(1.3)
    expect(fast.left / live.left).toBeGreaterThan(0.6)
  }
})

test('those that hardly stir are no great rivals', () => {
  const found = (food: number) => {
    const cache = new AbilityCache()
    let sum = 0
    for (let seed = 1; seed <= 6; seed++) {
      const h = new Habitat({ ...TANK, founders: 0, foodRate: 0 }, seed)
      h.rules = { ...h.rules, mortal: false, fertile: false }
      for (let i = 0; i < 61; i++) {
        const c = grown([], i + 1, h)
        if (i) Object.assign(c, { genome: { ...c.genome, instincts: { ...c.genome.instincts, food } } })
        h.creatures.push(c)
      }
      for (let t = 0; t < 60; t++) {
        h.food = Array.from({ length: 60 }, () => h.anywhere())
        for (const c of h.creatures) c.energy = 8
        new FastForward(h, cache).step()
      }
      sum += h.creatures[0].eaten
    }
    return sum
  }
  expect(found(0.05)).toBeGreaterThan(1.5 * found(1))
})

test('those that cannot dig are no rivals for what lies buried', () => {
  const found = (others: Gene[]) => {
    const cache = new AbilityCache()
    let sum = 0
    for (let seed = 1; seed <= 8; seed++) {
      const h = new Habitat({ ...TANK, founders: 0, foodRate: 0 }, seed)
      h.rules = { ...h.rules, mortal: false, fertile: false }
      h.food = []
      for (let i = 0; i < 41; i++) h.creatures.push(grown(i ? others : [gene({ tissue: 'muscle' })], i + 1, h))
      for (let t = 0; t < 60; t++) {
        h.plants = Array.from({ length: 40 }, () => { const [x, , z] = h.anywhere(); return { pos: [x, 0, z], tough: 5, buried: true } })
        for (const c of h.creatures) c.energy = 8
        new FastForward(h, cache).step()
      }
      sum += h.creatures[0].eaten
    }
    return sum
  }
  expect(found([gene({})])).toBeGreaterThan(1.3 * found([gene({ tissue: 'muscle' })]))
})

test('a second urge hardly slows foraging until it matches hunger, and then stops it', () => {
  const found = (light: number) => {
    const cache = new AbilityCache()
    let sum = 0
    for (let seed = 1; seed <= 4; seed++) {
      const h = new Habitat({ ...TANK, founders: 0, foodRate: 4 }, seed), f = new FastForward(h, cache)
      h.rules = { ...h.rules, mortal: false, fertile: false }
      for (let i = 0; i < 10; i++) { const c = grown([], i + 1, h); h.creatures.push(Object.assign(c, { genome: { ...c.genome, instincts: { ...c.genome.instincts, comfort: 0, light } } })) }
      for (let t = 0; t < 100; t++) { for (const c of h.creatures) c.energy = 8; f.step() }
      sum += h.creatures.reduce((s, c) => s + c.eaten, 0)
    }
    return sum
  }
  const free = found(0)
  expect(found(0.3)).toBeGreaterThan(0.85 * free)
  expect(found(1)).toBeLessThan(0.05 * free)
})
