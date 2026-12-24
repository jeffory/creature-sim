import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, type Genome } from '../src/sim/genome.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { bite } from '../src/sim/hunting.ts'
import { born, type Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const idle = { food: 0, comfort: 0, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0 }
const grown = (genes: Gene[], id: number, instincts: Partial<Genome['instincts']> = {}, more: Partial<Genome> = {}): Creature => {
  const c = born(id, { ...ancestor(), scent: [id, 0, 0], ...more, genes, instincts: { ...idle, ...instincts } }, 15, [10, 10, 10])
  while (!c.adult) c.growCell()
  return c
}
const LEAF = [gene({ tissue: 'leaf', size: [4, 1, 2] })], JAWS = [gene({ dir: 0, tissue: 'mouth' }), gene({ dir: 2, tissue: 'mouth' })]

test('a bite tears off the last-grown cells, which feed the biter and can grow back', () => {
  const prey = grown(LEAF, 1), hunter = grown(JAWS, 2), before = prey.form.cells
  const { gained, killed } = bite(hunter, prey, new Rng(1))
  expect(killed).toBe(false)
  expect(prey.form.cells).toBeLessThan(before)
  expect(prey.adult).toBe(false)
  expect(gained).toBeGreaterThan(0)
  expect(gained).toBeLessThan((before - prey.form.cells) * 2 + 15)
  while (!prey.adult) prey.growCell()
  expect(prey.form.cells).toBe(before)
})

test('biting a bare cell kills it', () => {
  expect(bite(grown(JAWS, 2), grown([], 1), new Rng(1)).killed).toBe(true)
})

/** Average cells lost by prey, and harm done to biters, over many single bites. */
function many(genes: Gene[]) {
  const rng = new Rng(5)
  let lost = 0, harm = 0
  for (let i = 0; i < 300; i++) {
    const prey = grown(genes, 1), hunter = grown(JAWS, 2), n = prey.form.cells
    bite(hunter, prey, rng)
    lost += n - prey.form.cells; harm += 15 - hunter.energy + 5 * (3 - hunter.form.cells)
  }
  return { lost: lost / 300, harm: harm / 300 }
}

test('armour turns bites aside and spikes hurt whoever bites', () => {
  const soft = many([gene({ size: [2, 2, 2] })])
  const hard = many([gene({ size: [2, 2, 2], tissue: 'armour' })])
  const sharp = many([gene({ size: [2, 2, 2], tissue: 'spike' })])
  expect(hard.lost).toBeLessThan(0.5 * soft.lost)
  expect(soft.harm).toBe(0)
  expect(sharp.harm).toBeGreaterThan(2)
})

/** Hunters among leafy prey for a while; returns prey cells left, and the deaths. */
function graze(params: Partial<HabitatParams>, live: boolean, hunt = 2) {
  const h = new Habitat({ ...TANK, size: [20, 20, 20], founders: 0, foodRate: 0, ...params }, 1)
  h.rules = { ...h.rules, mortal: false, fertile: false }; h.food = []
  for (let i = 0; i < 14; i++) { const c = grown(i < 4 ? JAWS : LEAF, i + 1, i < 4 ? { hunt } : {}); c.pos = h.anywhere(); h.creatures.push(c) }
  const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < 40; t++) {
    for (const c of h.creatures) c.energy = c.id > 4 ? 1 : 15
    if (l) l.run(1); else f.step()
  }
  l?.dispose()
  return { left: h.creatures.filter(c => c.id > 4).reduce((s, c) => s + c.form.cells, 0), hunters: h.creatures.filter(c => c.id <= 4), deaths: h.deaths }
}

test('hunters bite in both speeds, but only where biting is possible and they are inclined to', () => {
  for (const live of [false, true]) {
    expect(graze({ biting: true }, live).left).toBeLessThan(85)
    expect(graze({ biting: true }, live, 0).left).toBe(90)
    expect(graze({}, live).left).toBe(90)
  }
})

test('swallowing works live, and weed shelters small prey there too', () => {
  const run = (weed: HabitatParams['weed'], x: number) => {
    const h = new Habitat({ ...TANK, size: [20, 20, 20], founders: 0, foodRate: 0, swallowing: true, weed }, 1)
    h.rules = { ...h.rules, mortal: false, fertile: false }; h.food = []
    for (let i = 0; i < 12; i++) {
      const c = i < 4 ? grown([gene({ dir: 0, tissue: 'mouth' }), gene({ size: [2, 1, 1] })], i + 1, { hunt: 2 }, { gape: 1 }) : grown([], i + 1)
      c.pos = i < 4 ? [16, 10, 10 + i] : [x, 5 + i, 10]
      h.creatures.push(c)
    }
    const l = new Live(h)
    for (let t = 0; t < 30; t++) { for (const c of h.creatures) c.energy = 15; l.run(1) }
    l.dispose()
    return h.deaths.eaten
  }
  expect(run([], 8)).toBeGreaterThan(2)
  expect(run([{ x: 7, z: 10, r: 5 }], 6)).toBe(0)
})

test('live hunting survives prey that die of other causes mid-chase', () => {
  const h = new Habitat({ ...TANK, size: [24, 20, 24], founders: 0, biting: true, swallowing: true, strikes: 150 }, 2)
  Object.assign(h, { nextId: 1000 })
  for (let i = 0; i < 30; i++) {
    const c = i % 2 ? grown(JAWS, i + 1, { hunt: 2, flee: 1, food: 1 }, { gape: 1 }) : grown(LEAF, i + 1, { flee: 1, food: 1 })
    c.pos = h.anywhere(); c.energy = 4 + i % 9
    h.creatures.push(c)
  }
  const l = new Live(h)
  l.run(40)
  l.dispose()
  expect(h.deaths.starved + h.deaths.froze + h.deaths.struck).toBeGreaterThan(3)
  expect(h.creatures.length).toBe(30 + h.births - Object.values(h.deaths).reduce((a, b) => a + b, 0))
})

test('fast-forward hunting survives prey that die of other causes while held', () => {
  const h = new Habitat({ ...TANK, founders: 0, biting: true, strikes: 100 }, 2)
  Object.assign(h, { nextId: 1000 })
  for (let i = 0; i < 60; i++) { const c = grown(i % 2 ? JAWS : LEAF, i + 1, { hunt: 2, food: 1 }); c.pos = h.anywhere(); c.energy = 4 + i % 9; h.creatures.push(c) }
  const f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < 200; t++) f.step()
  expect(h.creatures.length).toBe(60 + h.births - Object.values(h.deaths).reduce((a, b) => a + b, 0))
})

test('restraint spares relatives in live time too', () => {
  const run = (restraint: number) => {
    const h = new Habitat({ ...TANK, size: [14, 14, 14], founders: 0, foodRate: 0, biting: true }, 1)
    h.rules = { ...h.rules, mortal: false, fertile: false }; h.food = []
    for (let i = 0; i < 12; i++) { const c = grown(i < 4 ? JAWS : LEAF, i + 1, { hunt: 2, restraint }, { scent: [1, 1, 1] }); c.pos = h.anywhere(); h.creatures.push(c) }
    const l = new Live(h)
    for (let t = 0; t < 40; t++) { for (const c of h.creatures) c.energy = c.id > 4 ? 1 : 15; l.run(1) }
    l.dispose()
    return h.creatures.reduce((s, c) => s + c.form.cells, 0)
  }
  expect(run(1)).toBe(4 * 3 + 8 * 9)
  expect(run(0)).toBeLessThan(75)
})
