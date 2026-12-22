import { expect, test } from 'vitest'
import { ancestor, type Gene, type Genome } from '../src/sim/genome.ts'
import { Rng } from '../src/sim/rng.ts'
import { born, live, type Creature, type Death } from '../src/sim/life.ts'

const gene = (g: Partial<Gene>): Gene => ({
  parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g,
})
const make = (...genes: Gene[]): Genome => ({ ...ancestor(), genes })
const REST = { thrust: 0, muscle: 0 }

/** Keeps a creature alive in water of one temperature, topping up its energy, and returns its running costs. */
function settle(genome: Genome, water: number, seconds = 60) {
  const c = born(1, genome, 1000, [0, 0, 0]), rng = new Rng(1)
  c.adult = true
  while (c.form.cells < c.body.cells.length) c.growCell()
  let spent = 0
  for (let t = 0; t < seconds; t++) {
    c.energy = 30
    live(c, 1, water, REST, 0, rng, { mortal: false, fertile: false })
    if (t >= seconds / 2) spent += 30 - c.energy
  }
  return { temp: c.temp, cost: spent / (seconds / 2) }
}

test('a bare cell is comfortable in warm water and must burn energy to stay warm in cold', () => {
  const warm = settle(make(), 18), cold = settle(make(), 4)
  expect(warm.temp).toBeGreaterThan(32)
  expect(warm.temp).toBeLessThan(42)
  expect(cold.temp).toBeGreaterThan(30)
  expect(cold.cost).toBeGreaterThan(warm.cost * 1.4)
})

test('insulation lowers the cost of cold water but overheats in warm water', () => {
  const coat = make(gene({ dir: 2, tissue: 'insulation' }), gene({ dir: 3, tissue: 'insulation' }), gene({ dir: 4, tissue: 'insulation', mirror: true }))
  expect(settle(coat, 4).cost).toBeLessThan(settle(make(), 4).cost)
  expect(settle(coat, 18).temp).toBeGreaterThan(44)
})

function until(c: Creature, water: number, eat: number): Death {
  const rng = new Rng(2)
  for (let t = 0; t < 2000; t++) { const r = live(c, 1, water, REST, eat, rng); if (r.death) return r.death }
  throw new Error('still alive')
}

test('death without food is recorded as starving in warm water and freezing in cold', () => {
  expect(until(born(1, make(), 12, [0, 0, 0]), 18, 0)).toBe('starved')
  expect(until(born(1, make(), 12, [0, 0, 0]), 0, 0)).toBe('froze')
})

test('a well-fed creature eventually dies of old age', () => {
  expect(until(born(1, { ...make(), invest: 1e6 }, 12, [0, 0, 0]), 18, 1)).toBe('old age')
})

test('a creature grows from one cell to its adult body before it breeds, paying for both', () => {
  const c = born(1, make(gene({ size: [2, 1, 1] })), 12, [0, 0, 0]), rng = new Rng(3)
  expect(c.form.cells).toBe(1)
  let births = 0
  for (let t = 0; t < 100 && !births; t++) {
    const before = c.energy, cells = c.form.cells, r = live(c, 1, 18, REST, 2, rng, { mortal: false, fertile: true })
    if (r.offspring) {
      births++
      expect(cells).toBe(3)
      expect(before + 2 - c.energy).toBeGreaterThan(c.genome.invest)
    }
  }
  expect(births).toBe(1)
})

test('parents can bear bigger young, and pay for every cell of them', () => {
  const genes = [{ parent: 0, dir: 1, size: [4, 1, 1] as [number, number, number], tissue: 'flesh' as const, repeat: 1, mirror: false, shift: [0, 0] as [number, number], joint: null }]
  const bear = (hatch: number) => {
    const g = { ...ancestor(), genes, hatch }, c = born(1, g, 100, [0, 0, 0])
    while (!c.adult) c.growCell()
    const before = c.energy, out = live(c, 0.001, 30, { thrust: 0, muscle: 0 }, 0, new Rng(1), { mortal: false, fertile: true, mutation: 0 })
    return { child: born(2, out.offspring!, g.invest, [0, 0, 0]), paid: before - c.energy }
  }
  const small = bear(1), big = bear(4), most = bear(99)
  expect(small.child.form.cells).toBe(1)
  expect(big.child.form.cells).toBe(4)
  expect(big.child.adult).toBe(false)
  expect(most.child.form.cells).toBe(5)
  expect(most.child.adult).toBe(true)
  expect(big.paid - small.paid).toBeCloseTo(3 * 1.5, 1)
})

/** An eight-celled block after a minute in one temperature of water. */
function block(warmth: number, water: number, coldBlood: boolean) {
  const c = born(1, { ...make(gene({ size: [3, 1, 1] }), gene({ dir: 2, size: [2, 2, 1] })), warmth, hatch: 200 }, 100, [0, 0, 0]), rng = new Rng(1)
  let spent = 0
  for (let t = 0; t < 120; t++) { c.energy = 100; live(c, 1, water, REST, 0, rng, { mortal: false, fertile: false, coldBlood }); if (t >= 60) spent += 100 - c.energy }
  return { temp: c.temp, cost: spent / 60, vigour: c.vigour }
}

test('where cold blood is possible, a creature that keeps itself cooler lives cheaper and slower', () => {
  const hot = block(35, 18, true), cool = block(15, 18, true)
  expect(hot.temp).toBeGreaterThan(33)
  expect(cool.temp).toBeLessThan(26)
  expect(cool.cost).toBeLessThan(0.5 * hot.cost)
  expect(cool.vigour).toBeLessThan(0.6)
  expect(hot.vigour).toBeGreaterThan(0.85)
})

test('without cold blood, warmth is ignored and nothing slows down', () => {
  expect(block(15, 18, false)).toEqual(block(35, 18, false))
  expect(block(15, 18, false).vigour).toBe(1)
})

test('slow living delays old age', () => {
  const span = (warmth: number) => {
    let total = 0
    for (let i = 0; i < 40; i++) {
      const c = born(1, { ...make(gene({ size: [3, 1, 1] }), gene({ dir: 2, size: [2, 2, 1] })), warmth, hatch: 200 }, 100, [0, 0, 0]), rng = new Rng(i)
      for (let t = 0; t < 3000; t++) { c.energy = 100; if (live(c, 1, 18, REST, 0, rng, { mortal: true, fertile: false, coldBlood: true }).death) break; total++ }
    }
    return total
  }
  expect(span(16)).toBeGreaterThan(1.3 * span(35))
})

test('where cold blood is possible, an active ancestor near a warm surface gets no hotter than it would without', () => {
  const heat = (coldBlood: boolean) => {
    const c = born(1, ancestor(), 20, [0, 0, 0]), rng = new Rng(1)
    for (let t = 0; t < 200; t++) { c.energy = 20; live(c, 1, 20, { thrust: 0.5, muscle: 0 }, 0, rng, { mortal: false, fertile: false, coldBlood }) }
    return c.temp
  }
  expect(heat(true)).toBeLessThanOrEqual(heat(false) + 0.01)
})
