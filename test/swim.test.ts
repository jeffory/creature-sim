import { beforeAll, expect, test } from 'vitest'
import { ancestor, mutate, type Gene } from '../src/sim/genome.ts'
import { grow, type Body } from '../src/sim/growth.ts'
import { physique } from '../src/sim/physique.ts'
import { Rng } from '../src/sim/rng.ts'
import swimmer from './fixtures/muscle-swimmer.json' with { type: 'json' }
import { DT, initPhysics, newWorld, Swimmer } from '../src/sim/swim.ts'

beforeAll(initPhysics)

const gene = (g: Partial<Gene>): Gene => ({
  parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g,
})
const make = (...genes: Gene[]) => grow({ ...ancestor(), genes })

/** Swims towards +x for some seconds; returns the distance covered and the work done. */
function swim(body: Body, seconds: number, drive = 1) {
  const world = newWorld(), s = new Swimmer(world, physique(body), [0, 0, 0])
  for (let t = 0; t < seconds; t += DT) { s.act([1, 0, 0], drive, t); world.step() }
  const out = { x: s.position()[0], work: s.work, stable: s.stable() }
  world.free()
  return out
}

test('a single cell can swim where it wants to go', () => {
  const r = swim(make(), 10)
  expect(r.x).toBeGreaterThan(4)
  expect(r.work).toBeGreaterThan(0)
})

test('a creature that makes no effort goes nowhere and spends nothing', () => {
  const r = swim(make(gene({ tissue: 'flagellum' })), 5, 0)
  expect(Math.abs(r.x)).toBeLessThan(0.01)
  expect(r.work).toBe(0)
})

test('a flagellum behind the core adds speed and costs energy', () => {
  const bare = swim(make(), 10), tail = swim(make(gene({ dir: 1, tissue: 'flagellum' })), 10)
  expect(tail.x).toBeGreaterThan(bare.x * 1.2)
  expect(tail.work).toBeGreaterThan(bare.work)
})

test('muscle moves an evolved swimmer at least twice as far as the same body gone limp', () => {
  // Found by blind mutation and selection for muscle-only swimming.
  const genes = swimmer as Gene[]
  const limp = genes.map(g => (g.tissue === 'muscle' ? { ...g, tissue: 'flesh' as const } : g))
  expect(swim(make(...genes), 8).x).toBeGreaterThan(2 * swim(make(...limp), 8).x)
})

test('muscled bodies pass the energy audit when they stop and start swimming', () => {
  const rng = new Rng(12)
  let tried = 0, failed = 0
  while (tried < 120) {
    let g = ancestor()
    for (let k = 0; k < 25; k++) g = mutate(g, rng, 1)
    const form = physique(grow(g))
    if (!form.parts.some(p => p.parent >= 0 && p.muscle > 0)) continue
    const audit = (drive: (t: number) => number) => {
      const world = newWorld(), s = new Swimmer(world, form, [0, 0, 0])
      let ok = true
      for (let i = 0; i < 660 && ok; i++) { s.act([1, 0, 0], drive(i * DT), i * DT); world.step(); if (i % 30 === 29) ok = s.audit() }
      world.free()
      return ok
    }
    if (!audit(() => 1)) continue
    tried++
    if (!audit(t => (Math.floor(t / 5) % 2 ? 0 : 1))) failed++
  }
  expect(failed).toBe(0)
}, 20000)

test('no random body gains more motion than it paid for, or becomes unstable', () => {
  const rng = new Rng(9)
  let worst = 0
  for (let i = 0; i < 150; i++) {
    let g = ancestor()
    for (let k = 0; k < 25; k++) g = mutate(g, rng, 1)
    const world = newWorld(), s = new Swimmer(world, physique(grow(g)), [0, 0, 0])
    let energy = 0, work = 0
    for (let step = 0; step < 300; step++) {
      s.act([1, 0, 0], 1, step * DT)
      world.step()
      if (step % 30 === 29) {
        const now = s.motion()
        worst = Math.max(worst, now - energy - (s.work - work) * 1.02)
        energy = now; work = s.work
      }
    }
    expect(s.stable()).toBe(true)
    world.free()
  }
  expect(worst).toBeLessThan(0.02)
})
