import { expect, test } from 'vitest'
import { Rng } from '../src/sim/rng.ts'
import { ancestor, mutate, prune, type Gene, type Genome } from '../src/sim/genome.ts'
import { grow, MAX_CELLS, MAX_PARTS, type Body } from '../src/sim/growth.ts'

const gene = (g: Partial<Gene>): Gene => ({
  parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g,
})
const joint = { axis: 0, freq: 1, amp: 0.5, phase: 0 }
const genome = (...genes: Gene[]): Genome => ({ ...ancestor(), genes })
const at = (b: Body, x: number, y: number, z: number) => b.cells.find(c => c.x === x && c.y === y && c.z === z)

/** Every prefix of the growth order must be one connected lump with no doubled cells. */
function checkValid(b: Body) {
  const seen = new Set<string>()
  b.cells.forEach((c, i) => {
    const key = `${c.x},${c.y},${c.z}`
    if (seen.has(key)) throw new Error('doubled cell ' + key)
    const touches = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
      .some(([x, y, z]) => seen.has(`${c.x + x},${c.y + y},${c.z + z}`))
    if (i > 0 && !touches) throw new Error('disconnected cell ' + key)
    seen.add(key)
  })
}

test('the ancestor is a single core cell', () => {
  const b = grow(ancestor())
  expect(b.cells).toEqual([{ x: 0, y: 0, z: 0, tissue: 'core', part: 0, dir: 0 }])
  expect(b.parts).toHaveLength(1)
})

test('a gene extends the body from its parent in the given direction', () => {
  const b = grow(genome(gene({ dir: 1, size: [3, 1, 1], tissue: 'flagellum' })))
  expect(b.cells).toHaveLength(4)
  expect([1, 2, 3].every(d => at(b, -d, 0, 0)?.tissue === 'flagellum')).toBe(true)
})

test('repeat chains copies, and children grow on every copy', () => {
  const b = grow(genome(gene({ dir: 0, repeat: 3 }), gene({ parent: 1, dir: 2, tissue: 'mouth' })))
  expect(b.cells.filter(c => c.tissue === 'flesh').map(c => c.x).sort()).toEqual([1, 2, 3])
  expect(b.cells.filter(c => c.tissue === 'mouth').map(c => c.x).sort()).toEqual([1, 2, 3])
})

test('mirror reflects a whole limb from left to right', () => {
  const b = grow(genome(gene({ dir: 4, mirror: true }), gene({ parent: 1, dir: 4, tissue: 'muscle' })))
  for (const z of [1, -1]) expect(at(b, 0, 0, z)?.tissue).toBe('flesh')
  for (const z of [2, -2]) expect(at(b, 0, 0, z)?.tissue).toBe('muscle')
})

test('a joint starts a new part hinged where it touches its parent', () => {
  const b = grow(genome(gene({ dir: 1, size: [2, 1, 1], joint })))
  expect(b.parts).toHaveLength(2)
  expect(b.parts[1]).toMatchObject({ parent: 0, anchor: [-0.5, 0, 0], joint })
  expect(at(b, -1, 0, 0)?.part).toBe(1)
})

test('cells never overlap: a blocked gene is skipped along with its children', () => {
  const b = grow(genome(gene({ dir: 0 }), gene({ dir: 0 }), gene({ parent: 2, dir: 2 })))
  expect(b.cells).toHaveLength(2)
})

test('a sideways shift slides a limb along its parent but never off it', () => {
  for (const shift of [[2, 2], [-2, -2]] as [number, number][]) {
    expect(grow(genome(gene({ shift }))).cells).toHaveLength(2)
  }
  expect(at(grow(genome(gene({ dir: 0, size: [1, 3, 1] }), gene({ parent: 1, dir: 0, shift: [1, 0] }))), 2, 1, 0)).toBeDefined()
})

test('thousands of random mutants all grow into valid connected bodies within limits', () => {
  const rng = new Rng(42)
  let biggest = 0
  for (let line = 0; line < 100; line++) {
    let g = ancestor()
    for (let i = 0; i < 50; i++) {
      g = mutate(g, rng, 1.5)
      const b = grow(g)
      checkValid(b)
      expect(b.cells[0].tissue).toBe('core')
      expect(b.cells.length).toBeLessThanOrEqual(MAX_CELLS)
      expect(b.parts.length).toBeLessThanOrEqual(MAX_PARTS)
      biggest = Math.max(biggest, b.cells.length)
    }
  }
  expect(biggest).toBeGreaterThan(20)
})

test('pruning removes rules that grow nothing and leaves the body as it was', () => {
  const g = genome(gene({ dir: 0 }), gene({ dir: 0 }), gene({ parent: 2, dir: 2 }), gene({ parent: 1, dir: 2, tissue: 'mouth' }))
  const pruned = prune(g)
  expect(pruned.genes.map(x => x.tissue)).toEqual(['flesh', 'mouth'])
  expect(pruned.genes[1].parent).toBe(1)
  expect(grow(pruned).cells).toEqual(grow(g).cells)
})

test('long lineages carry no dead rules and stay as changeable as young ones', () => {
  const rng = new Rng(8)
  const changed = (depth: number) => {
    let hits = 0
    for (let line = 0; line < 40; line++) {
      let g = ancestor()
      for (let i = 0; i < depth; i++) g = mutate(g, rng, 0.7)
      expect(prune(g)).toEqual(g)
      const body = JSON.stringify(grow(g))
      for (let i = 0; i < 25; i++) if (JSON.stringify(grow(mutate(g, rng, 0.7))) !== body) hits++
    }
    return hits / 1000
  }
  const young = changed(3), old = changed(150)
  expect(old).toBeGreaterThan(0.75 * young)
})

test('mutation leaves the parent untouched and is repeatable', () => {
  const a = ancestor(), before = JSON.stringify(a)
  const run = () => { const r = new Rng(5); let g = a; for (let i = 0; i < 30; i++) g = mutate(g, r, 1); return g }
  expect(run()).toEqual(run())
  expect(JSON.stringify(a)).toBe(before)
})
