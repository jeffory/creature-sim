import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, type Genome } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { inWeed, plantWeed, type Weed } from '../src/sim/weed.ts'

beforeAll(initPhysics)

const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const make = (genes: Gene[], instincts: Partial<Genome['instincts']>): Genome => ({ ...ancestor(), gape: 1, genes, instincts: { food: 1, comfort: 0, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0, ...instincts } })
const grown = (g: Genome, id: number, x: number) => { const c = born(id, g, 15, [x, 10, 20]); while (!c.adult) c.growCell(); return c }
const HUNTER = [gene({ tissue: 'mouth', size: [2, 1, 1] }), gene({ dir: 0, tissue: 'flesh', size: [2, 1, 1] })]
const PATCH: Weed[] = [{ x: 10, z: 20, r: 8 }]

/** Five five-celled hunters in open water just within sight, and forty prey that keep still at `x`. Returns how many were eaten. */
function hunted(prey: Gene[], x: number, weed: Weed[], seed = 1) {
  const h = new Habitat({ ...TANK, swallowing: true, founders: 0, foodRate: 0, weed }, seed)
  h.rules = { mortal: false, fertile: false }
  for (let i = 0; i < 45; i++) h.creatures.push(i < 5 ? grown(make(HUNTER, { hunt: 2 }), i + 1, x + 9) : grown(make(prey, { food: 0 }), i + 1, x))
  const f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < 120; t++) {
    for (const c of h.creatures) if (c.genome.instincts.food) { c.energy = 15; c.pos = [x + 9, 10, 20] } else c.pos = [x, 10, 20]
    f.step()
  }
  return h.deaths.eaten
}

test('weed hides small creatures from hunters too big to follow', () => {
  expect(hunted([], 10, [])).toBeGreaterThan(5)
  expect(hunted([], 30, PATCH)).toBeGreaterThan(5)
  expect(hunted([], 10, PATCH)).toBe(0)
})

test('weed does not hide creatures too big to fit', () => {
  expect(hunted([gene({ size: [2, 1, 1] })], 10, PATCH)).toBeGreaterThan(2)
})

test('small creatures alarmed by bigger ones make for the weed', () => {
  const hiding = (flee: number) => {
    const h = new Habitat({ ...TANK, swallowing: true, founders: 0, weed: PATCH }, 3)
    h.rules = { mortal: false, fertile: false }
    for (let i = 0; i < 60; i++) h.creatures.push(i < 30 ? grown(make(HUNTER, {}), i + 1, 24) : grown(make([], { flee }), i + 1, 20))
    const f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 30; t++) f.step()
    return h.creatures.filter(c => c.form.cells === 1 && inWeed(c.pos, PATCH)).length
  }
  expect(hiding(2)).toBeGreaterThan(20)
  expect(hiding(0)).toBeLessThan(10)
})

test('food among the weed is out of reach of big creatures', () => {
  const left = (genes: Gene[]) => {
    const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, weed: PATCH }, 4)
    h.rules = { mortal: false, fertile: false }
    h.food = Array.from({ length: 50 }, () => [10, 10, 20])
    for (let i = 0; i < 10; i++) h.creatures.push(grown(make(genes, {}), i + 1, 10))
    const f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 60; t++) { for (const c of h.creatures) c.energy = 10; f.step() }
    return h.food.length
  }
  expect(left(HUNTER)).toBe(50)
  expect(left([])).toBeLessThan(40)
})

test('planted weed covers the asked-for share of the floor without overlapping', () => {
  const weed = plantWeed([40, 20, 40], 0.15, new Rng(1))
  expect(weed.reduce((s, w) => s + Math.PI * w.r ** 2, 0) / 1600).toBeCloseTo(0.15, 1)
  for (const a of weed) for (const b of weed) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(a.r + b.r)
})
