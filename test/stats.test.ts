import { expect, test } from 'vitest'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { grow } from '../src/sim/growth.ts'
import { bodyTraits, distance, rankCorrelation, spread } from '../src/sim/stats.ts'

const gene = (g: Partial<Gene>): Gene => ({
  parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g,
})
const traits = (...genes: Gene[]) => bodyTraits(grow({ ...ancestor(), genes }))

test('body traits describe what a player would see', () => {
  const bare = traits(), coated = traits(gene({ tissue: 'insulation' })), big = traits(gene({ size: [3, 3, 3] }))
  expect(bare.coat).toBe(0)
  expect(coated.coat).toBeCloseTo(1 / 6)
  expect(big.size).toBeGreaterThan(bare.size)
  expect(traits(gene({ tissue: 'flagellum' })).flagella).toBeCloseTo(0.5)
})

test('distance is measured in units of ordinary variation and ignores traits that never vary', () => {
  const t = traits(), shifted = { ...t, coat: t.coat + 0.4 }, scale = { ...spread([t, t]), coat: 0.2 }
  expect(distance(t, t, scale)).toBe(0)
  expect(distance(t, shifted, scale)).toBeCloseTo(2)
})

test('rank correlation runs from 1 for the same order to -1 for the reverse', () => {
  expect(rankCorrelation([1, 2, 3, 4], [10, 20, 25, 90])).toBeCloseTo(1)
  expect(rankCorrelation([1, 2, 3, 4], [9, 7, 5, 1])).toBeCloseTo(-1)
})
