import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import type { Vec3 } from '../src/sim/growth.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born, type Creature } from '../src/sim/life.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

// What fast-forward makes of two urges at once. The figures to match are from live: see `docs/design.md`.
let cache: AbilityCache
beforeAll(async () => { await initPhysics(); cache = new AbilityCache() })
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const STILL = { food: 0, comfort: 0, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0 }
const HUNTER = [gene({ dir: 0, tissue: 'mouth' }), gene({ tissue: 'flagellum', size: [2, 2, 1] })]
function creature(id: number, genes: Gene[], instincts: Partial<typeof STILL>, pos: Vec3): Creature {
  const c = born(id, { ...ancestor(), genes, instincts: { ...STILL, ...instincts } }, 1e4, pos)
  while (!c.adult) c.growCell()
  c.energy = 8
  return c
}
function tank(params: Partial<HabitatParams>, seed: number): Habitat {
  const h = new Habitat({ ...TANK, founders: 0, ...params }, seed)
  h.rules = { ...h.rules, mortal: false, fertile: false }
  return h
}

test('hunters held at the surface by light still catch prey held there too', () => {
  let caught = 0
  for (const seed of [1, 2]) {
    const h = tank({ biting: true, foodRate: 0 }, seed), f = new FastForward(h, cache), all: Creature[] = []
    let id = 1
    const prey = () => creature(id++, [gene({ size: [2, 2, 2] })], { light: 1.2 }, h.anywhere())
    for (let i = 0; i < 8; i++) all.push(creature(id++, HUNTER, { hunt: 1, light: 1.2 }, h.anywhere()))
    h.creatures = [...all, ...Array.from({ length: 25 }, prey)]
    for (let t = 0; t < 100; t++) {
      for (const c of h.creatures) c.energy = 8
      f.step()
      while (h.creatures.length < 33) h.creatures.push(prey())
    }
    caught += all.reduce((s, c) => s + c.hunted, 0) / 8 / 100 / 2
  }
  expect(caught).toBeGreaterThan(0.6) // Live: 0.94.
})

test('one drawn to the light still flees', () => {
  let gap = 0
  for (let seed = 1; seed <= 6; seed++) {
    const h = tank({ swallowing: true, foodRate: 0 }, seed), f = new FastForward(h, cache)
    h.food = []
    const big = creature(1, [gene({ size: [2, 2, 2] })], {}, [20, 19.5, 20]), small = creature(2, [], { flee: 0.3, light: 1 }, [22.5, 19.5, 20])
    big.genome.gape = 1
    h.creatures = [big, small]
    for (let t = 0; t < 6; t++) { big.energy = big.form.store; small.energy = 8; f.step() }
    gap += Math.hypot(...small.pos.map((v, k) => v - big.pos[k])) / 6
  }
  expect(gap).toBeGreaterThan(4.5) // Live: 5.4, from 2.5 at the start.
})

test('a hurt creature flees even where nothing hunts', () => {
  const h = tank({ foodRate: 0 }, 1), f = new FastForward(h, cache)
  h.food = []
  h.creatures = Array.from({ length: 20 }, (_, i) => creature(i + 1, [], { flee: 1 }, [20, 10, 20]))
  for (const c of h.creatures) { c.hurt = 1; c.energy = c.form.store }
  for (let t = 0; t < 8; t++) f.step()
  expect(h.creatures.reduce((s, c) => s + Math.hypot(c.pos[0] - 20, c.pos[1] - 10, c.pos[2] - 20), 0) / 20).toBeGreaterThan(2) // Live: 5.2.
})

test('a second urge almost as strong as hunger costs little food', () => {
  const found = (light: number) => {
    const h = tank({}, 31), f = new FastForward(h, cache)
    h.creatures = Array.from({ length: 15 }, (_, i) => creature(i + 1, [], { food: 1, light }, h.anywhere()))
    let from = 0
    for (let t = 0; t < 160; t++) {
      if (t === 40) from = h.creatures.reduce((s, c) => s + c.eaten, 0)
      for (const c of h.creatures) c.energy = 8
      f.step()
    }
    return h.creatures.reduce((s, c) => s + c.eaten, 0) - from
  }
  const alone = found(0)
  expect(found(0.9) / alone).toBeGreaterThan(0.5) // Live: 0.62.
  expect(found(1.05) / alone).toBeLessThan(0.1)
})

test('food too hot to reach holds a creature up, as long as it minds the heat', () => {
  const found = (comfort: number, seed: number) => {
    const h = tank({ temp: 18, vents: 3, ventHeat: 30, foodRate: 8 }, seed), f = new FastForward(h, cache)
    h.creatures = Array.from({ length: 15 }, (_, i) => creature(i + 1, [], { food: 1, comfort }, h.anywhere()))
    for (let t = 0; t < 120; t++) { for (const c of h.creatures) c.energy = 8; f.step() }
    return h.creatures.reduce((s, c) => s + c.eaten, 0)
  }
  // Live: about a third, for 0.6 against 0.2.
  // Over eight seeds this is 0.14 to 0.22. Without the rule it is 0.35 to 0.52.
  for (const seed of [41, 42, 43]) expect(found(0.6, seed) / found(0, seed)).toBeLessThan(0.28)
})
