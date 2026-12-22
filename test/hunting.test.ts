import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, type Genome, mutate } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { canSwallow, meal, relatedness, willingness } from '../src/sim/hunting.ts'
import { born } from '../src/sim/life.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

beforeAll(initPhysics)

const gene = (g: Partial<Gene>): Gene => ({
  parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g,
})
const make = (genes: Gene[], instincts: Partial<Genome['instincts']> = {}, scent = [0, 0, 0] as [number, number, number]): Genome =>
  ({ ...ancestor(), genes, scent, instincts: { ...ancestor().instincts, ...instincts } })
const grown = (g: Genome, id = 1) => { const c = born(id, g, 15, [20, 10, 20]); while (!c.adult) c.growCell(); return c }

test('a creature can only swallow something clearly smaller, and only with an open mouth', () => {
  const one = grown(make([])), two = grown(make([gene({})])), three = grown(make([gene({ size: [2, 1, 1] })]))
  expect(canSwallow(two, one)).toBe(true)
  expect(canSwallow(one, one)).toBe(false)
  expect(canSwallow(one, two)).toBe(false)
  expect(canSwallow(three, two)).toBe(true)
  const sealed = grown(make([0, 1, 2, 3, 4, 5].map(dir => gene({ dir }))))
  expect(canSwallow(sealed, one)).toBe(false)
})

test('a meal is worth less than the prey had and cost to build', () => {
  const prey = grown(make([gene({})]))
  expect(meal(prey)).toBeGreaterThan(5)
  expect(meal(prey)).toBeLessThan(prey.energy + 4 + 1.5)
})

test('scent drifts at each birth, so distant lines smell less related than parent and child', () => {
  const rng = new Rng(1), a = ancestor()
  let near = 0, far = 0
  for (let i = 0; i < 50; i++) {
    near += relatedness(a, mutate(a, rng, 0)) / 50
    let b = a
    for (let k = 0; k < 30; k++) b = mutate(b, rng, 0)
    far += relatedness(a, b) / 50
  }
  expect(near).toBeGreaterThan(0.7)
  expect(far).toBeLessThan(0.2)
})

test('restraint spares relatives but not strangers', () => {
  const kind = make([], { restraint: 1 }), stranger = make([], {}, [5, 5, 5])
  expect(willingness(kind, kind)).toBeCloseTo(0)
  expect(willingness(kind, stranger)).toBeCloseTo(1)
  expect(willingness(make([], { restraint: 0 }), kind)).toBeCloseTo(1)
})

/** Puts five hunters among forty single cells for half a minute and counts the eaten. */
function hunt(hunter: Partial<Genome['instincts']>, prey: Partial<Genome['instincts']>, swallowing = true) {
  const h = new Habitat({ ...TANK, swallowing, founders: 0 }, 1)
  h.rules = { mortal: false, fertile: false }
  const big = make([gene({ tissue: 'mouth' }), gene({ dir: 0, tissue: 'flagellum' })], { restraint: 0, ...hunter }, [5, 5, 5])
  for (let i = 0; i < 45; i++) h.creatures.push(grown(i < 5 ? big : make([], prey), 1000 + i))
  const f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < 30; t++) f.step()
  expect(h.creatures.length + h.deaths.eaten).toBe(45)
  return h.deaths.eaten
}

test('hunters eat prey only where swallowing is possible and only if they are inclined to', () => {
  expect(hunt({ hunt: 2 }, { flee: 0 })).toBeGreaterThan(3)
  expect(hunt({ hunt: 0 }, { flee: 0 })).toBe(0)
  expect(hunt({ hunt: 2 }, { flee: 0 }, false)).toBe(0)
})

test('prey that flee are eaten less often', () => {
  expect(hunt({ hunt: 2 }, { flee: 3 })).toBeLessThan(0.7 * hunt({ hunt: 2 }, { flee: 0 }))
})

test('a hunter wastes no effort on prey too far away to sense', () => {
  const eats = (prey: number) => {
    const h = new Habitat({ ...TANK, size: [200, 20, 200], foodRate: 400, maxFood: 7500, swallowing: true, founders: 0 }, 2)
    h.rules = { mortal: false, fertile: false }
    const hunter = make([gene({ tissue: 'mouth' })], { hunt: 3, restraint: 0 }, [5, 5, 5])
    for (let i = 0; i < 20 + prey; i++) h.creatures.push(grown(i < 20 ? hunter : make([]), 1000 + i))
    const hunters = h.creatures.slice(0, 20), f = new FastForward(h, new AbilityCache())
    for (let t = 0; t < 100; t++) {
      // Replace the prey whenever it is caught, so there is always one somewhere.
      if (prey && h.creatures.length === hunters.length) h.creatures.push(grown(make([]), 5000 + t))
      for (const c of hunters) c.energy = 15
      f.step()
    }
    return h.eaten
  }
  // One creature somewhere in 800,000 cubic voxels of water is almost never within reach.
  expect(eats(1)).toBeGreaterThan(0.85 * eats(0))
})
