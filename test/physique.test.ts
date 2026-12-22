import { expect, test } from 'vitest'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { grow } from '../src/sim/growth.ts'
import { physique } from '../src/sim/physique.ts'

const gene = (g: Partial<Gene>): Gene => ({
  parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g,
})
const make = (...genes: Gene[]) => grow({ ...ancestor(), genes })

test('heat escapes through exposed faces, and insulation slows it', () => {
  const bare = physique(make()), plugged = physique(make(gene({ tissue: 'insulation' })))
  expect(bare.conductance).toBeCloseTo(6)
  expect(plugged.conductance).toBeCloseTo(5.15)
})

test('a compact body loses less heat than the same cells in a line', () => {
  const block = physique(make(gene({ size: [2, 2, 2] }))), line = physique(make(gene({ size: [4, 1, 1], repeat: 2 })))
  expect(block.cells).toBe(line.cells)
  expect(block.conductance).toBeLessThan(line.conductance)
})

test('only exposed mouths and an exposed core can eat', () => {
  expect(physique(make()).mouths).toHaveLength(1)
  expect(physique(make(gene({ tissue: 'mouth' }))).mouths).toHaveLength(2)
  const buried = make(...[0, 1, 2, 3, 4, 5].map(dir => gene({ dir })))
  expect(physique(buried).mouths).toHaveLength(0)
})

test('a younger body is measured from its first cells only', () => {
  const b = make(gene({ size: [3, 1, 1] }))
  expect(physique(b, 1).conductance).toBeCloseTo(6)
  expect(physique(b, 1).cells).toBe(1)
  expect(physique(b).cells).toBe(4)
  expect(physique(b).upkeep).toBeGreaterThan(physique(b, 1).upkeep)
})
