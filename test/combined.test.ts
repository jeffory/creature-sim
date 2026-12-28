/** Settings that combine, or change while time runs. Each of these once went wrong. */
import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, type Genome } from '../src/sim/genome.ts'
import type { Vec3 } from '../src/sim/growth.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { chewing } from '../src/sim/hunting.ts'
import { born, type Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const idle = { food: 0, comfort: 0, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0 }
const MOUTH = gene({ dir: 0, tissue: 'mouth' }), BIG = gene({ size: [2, 2, 2] })
function water(p: Partial<HabitatParams> = {}, seed = 5): Habitat {
  const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, ...p }, seed)
  h.food = []
  h.rules = { ...h.rules, mortal: false, fertile: false }
  Object.assign(h, { nextId: 1000 })
  return h
}
function put(h: Habitat, id: number, pos: Vec3, instincts: Partial<Genome['instincts']>, genes: Gene[] = [], more: Partial<Genome> = {}): Creature {
  const c = born(id, { ...ancestor(), scent: [id, 0, 0], ...more, genes, instincts: { ...idle, ...instincts } }, 10, pos)
  while (!c.adult) c.growCell()
  h.creatures.push(c)
  return c
}
/** Moves time on, keeping everyone at the same energy. */
function mover(h: Habitat, live: boolean, energy = 8) {
  const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  return { run: (seconds: number) => { for (let t = 0; t < seconds; t++) { for (const c of h.creatures) c.energy = energy; if (l) l.run(1); else f.step() } }, stop: () => l?.dispose() }
}
const MODES = [['fast-forward', false], ['live', true]] as const

for (const [name, live] of MODES) {
  test(`a wall stops the current altogether, so nothing is swept away or washed in, in ${name}`, () => {
    const h = water({ wall: true, current: 0.5, foodRate: 6, maxFood: 1e6 })
    for (let i = 0; i < 6; i++) put(h, i + 1, [39.9, 3 + 2 * i, 20], { upstream: 1 }).pos[0] = 40
    const m = mover(h, live)
    m.run(10)
    m.stop()
    expect(h.deaths.swept).toBe(0)
    h.addFood(500)
    expect(h.food.filter(p => p[0] > 20).length / h.food.length).toBeGreaterThan(0.45)
  })

  test(`weed never pushes a creature through the wall, in ${name}`, () => {
    for (const [x, side] of [[19.5, false], [20.5, true]] as const) {
      const h = water({ wall: true, weed: [{ x: side ? 22 : 18, z: 20, r: 5 }] }), c = put(h, 1, [x, 10, 20], {}, [BIG]), m = mover(h, live)
      m.run(3)
      m.stop()
      expect(h.rightOf(c.pos)).toBe(side)
      expect(Math.hypot(c.pos[0] - (side ? 22 : 18), c.pos[2] - 20)).toBeGreaterThan(4.9)
    }
  })
}

test('in fast-forward a hunter lets go of prey that is no longer near', () => {
  const h = water({ biting: true }), hunter = put(h, 1, [10, 10, 10], { hunt: 3 }, [MOUTH, BIG])
  const far = put(h, 2, [11.5, 10, 10], {}, [BIG, gene({ dir: 2, size: [3, 3, 3] })]), m = mover(h, false)
  for (let t = 0; t < 40 && !far.hurt; t++) m.run(1)
  expect(far.hurt).toBeGreaterThan(0)
  far.pos = [30, 10, 30]; hunter.pos = [10, 10, 10]; hunter.chewing = 0
  const near = put(h, 3, [11.5, 10, 10], {}, [BIG])
  m.run(20)
  expect(near.hurt + h.deaths.eaten).toBeGreaterThan(0)
})

test('hunters turn to prey they can swallow when biting is switched off', () => {
  const h = water({ biting: true, swallowing: true }), hunter = put(h, 1, [10, 10, 10], { hunt: 3 }, [MOUTH, BIG], { gape: 1 })
  const big = put(h, 2, [11.5, 10, 10], {}, [BIG, gene({ dir: 2, size: [4, 4, 4] })]), m = mover(h, false)
  for (let t = 0; t < 40 && !big.hurt; t++) m.run(1)
  expect(big.hurt).toBeGreaterThan(0)
  h.change({ biting: false })
  hunter.chewing = 0; big.pos = [...hunter.pos]
  put(h, 3, [hunter.pos[0] + 1.5, 10, 10], {})
  m.run(30)
  expect(h.creatures.some(c => c.id === 3)).toBe(false)
})

test('in live, creatures calm down once hunting is switched off', () => {
  const h = water({ swallowing: true })
  put(h, 1, [20, 10, 20], {}, [MOUTH, BIG], { gape: 1 })
  const small = put(h, 2, [23, 10, 20], { flee: 1 }), m = mover(h, true, 1000)
  m.run(2)
  h.change({ swallowing: false })
  m.run(3)
  const before = small.spent
  m.run(10)
  const settled = small.spent - before
  m.stop()
  const calm = water(), alone = put(calm, 2, [23, 10, 20], { flee: 1 }), n = mover(calm, true, 1000)
  n.run(5)
  const start = alone.spent
  n.run(10)
  n.stop()
  expect(settled).toBeLessThan(1.05 * (alone.spent - start))
})

test('losing its only mouth in a bite does not leave a creature chewing for ever', () => {
  const sealed = put(water(), 1, [0, 0, 0], {}, [0, 1, 2, 3, 4, 5].map(dir => gene({ dir })))
  expect(sealed.form.mouths).toHaveLength(0)
  expect(chewing(sealed, 5, 5)).toBeLessThan(60)
})

test('time without food in live leaves no store of chewing to spend later', () => {
  const h = water(), c = put(h, 1, [20, 10, 20], {}), m = mover(h, true)
  m.run(10)
  m.stop()
  expect(c.chewing).toBe(0)
})

test('a creature struck by hand in live is out of the water at once', () => {
  const h = water({ biting: true })
  put(h, 1, [20, 10, 20], { hunt: 3 }, [MOUTH]); put(h, 2, [20, 10, 21.5], {})
  const l = new Live(h)
  h.smite([20, 10, 20])
  l.step()
  l.dispose()
  expect(h.creatures).toHaveLength(0)
  expect(h.deaths).toMatchObject({ struck: 2, eaten: 0 })
})

test('the season is told apart from a passing cold snap', () => {
  const h = water({ season: 6, seasonLength: 400 })
  h.time = 100
  h.upheave('cold snap', 100)
  h.time = 150
  h.weather(0)
  expect(h.waterAt(10)).toBeLessThan(18)
  expect(h.seasonal()).toBeGreaterThan(4)
})

test('young that cost more to build than their parent paid for start with less', () => {
  const h = water(), c = put(h, 1, [20, 10, 20], {}, [], { invest: 12 })
  const child = h.apply(c, { offspring: { ...ancestor(), hatch: 9, genes: [BIG] } })!
  expect(child.form.cells).toBeLessThan(9)
  expect(child.energy).toBeGreaterThan(3)
  expect(child.energy + child.form.build).toBeCloseTo(12 + c.birthCost())
})
