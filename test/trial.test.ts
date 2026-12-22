import { beforeAll, expect, test } from 'vitest'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache, runTrial } from '../src/sim/trial.ts'
import unsound from './fixtures/unsound-body.json' with { type: 'json' }
import { grow } from '../src/sim/growth.ts'

beforeAll(initPhysics)

const gene = (g: Partial<Gene>): Gene => ({
  parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g,
})
const make = (...genes: Gene[]) => ({ ...ancestor(), genes })

test('a trial of the same body always gives the same abilities', () => {
  const g = grow(make(gene({ tissue: 'flagellum' })))
  expect(runTrial(g)).toEqual(runTrial(g))
})

test('a flagellum makes a creature reach food faster at a higher cost', () => {
  const bare = runTrial(grow(make())), tail = runTrial(grow(make(gene({ tissue: 'flagellum' }))))
  expect(bare.speed).toBeGreaterThan(0.3)
  expect(tail.speed).toBeGreaterThan(bare.speed * 1.2)
  expect(tail.power).toBeGreaterThan(bare.power)
})

test('a creature with no exposed mouth or core cannot feed at all', () => {
  const walled = make(...[0, 1, 2, 3, 4, 5].map(dir => gene({ dir })))
  expect(runTrial(grow(walled)).speed).toBe(0)
})

test('each body design is only tried once, whatever its instincts', () => {
  const cache = new AbilityCache(), a = make(gene({})), b = { ...make(gene({})), invest: 50 }
  expect(cache.of(a)).toBe(cache.of(b))
  expect(cache.trials).toBe(1)
  cache.of(make(gene({ dir: 0 })))
  expect(cache.trials).toBe(2)
})

test('a body the solver cannot simulate honestly is good for nothing', () => {
  // A real mutant whose joints create energy.
  expect(runTrial(grow(make(...unsound as Gene[]))).speed).toBe(0)
})
