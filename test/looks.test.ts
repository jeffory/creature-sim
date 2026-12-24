import { expect, test } from 'vitest'
import { ancestor, type Gene, type Genome, mutate } from '../src/sim/genome.ts'
import { grow } from '../src/sim/growth.ts'
import { Rng } from '../src/sim/rng.ts'
import { GROWABLE, type Tissue } from '../src/sim/tissue.ts'
import { dress, features, type Kind } from '../src/view/looks.ts'

const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const joint = { axis: 0, freq: 1, amp: 0.5, phase: 0 }
const made = (...genes: Partial<Gene>[]): Genome => ({ ...ancestor(), genes: genes.map(gene) })
const kinds = (g: Genome, count?: number) => features(grow(g), g, count).map(f => f.kind)
/** Bodies as strange as mutation makes them, with nothing selecting among them. */
function drifted(n: number): Genome[] {
  const rng = new Rng(6840), out: Genome[] = []
  for (let i = 0; i < n; i++) { let g = ancestor(); for (let k = 0; k < 40; k++) g = mutate(g, rng, 1.5); out.push(g) }
  return out
}
/** Average colour of a creature. */
function colour(g: Genome): number[] {
  const all = dress(grow(g), g).flatMap(p => [...p.color])
  return [0, 1, 2].map(k => all.reduce((s, v, i) => (i % 3 === k ? s + v : s), 0) / (all.length / 3))
}

test('every kind of feature comes from the shapes that bodies grow', () => {
  const cases: [Kind, Partial<Gene>][] = [
    ['belly', { size: [2, 2, 2] }], ['limb', { size: [3, 1, 1], tissue: 'muscle' }], ['muscle', { size: [1, 2, 2], tissue: 'muscle' }], ['tail', { size: [2, 1, 1], tissue: 'flagellum' }],
    ['fin', { size: [2, 3, 1], tissue: 'flagellum' }], ['leaf', { size: [3, 1, 2], tissue: 'leaf' }], ['jaws', { tissue: 'mouth' }], ['fur', { tissue: 'insulation' }], ['shell', { tissue: 'armour' }], ['horns', { tissue: 'spike' }], ['eye', { tissue: 'eye' }],
  ]
  for (const [kind, g] of cases) expect(kinds(made(g))).toEqual(['head', kind])
  expect(kinds(made({ size: [2, 2, 2], tissue: 'muscle' }))).toContain('muscle')
  expect(kinds(made({ size: [2, 2, 2], tissue: 'muscle', joint }))).toContain('limb')
})

test('a feature is drawn only where there are cells of its tissue', () => {
  const needs: Partial<Record<Kind, Tissue>> = { jaws: 'mouth', leaf: 'leaf', fur: 'insulation', shell: 'armour', horns: 'spike', eye: 'eye', tail: 'flagellum', fin: 'flagellum', head: 'core', belly: 'flesh', muscle: 'muscle' }
  for (const g of drifted(60)) {
    const body = grow(g), list = features(body, g)
    for (const f of list) expect(f.cells.every(c => c.tissue === (needs[f.kind] ?? f.tissue))).toBe(true)
    // Nothing is left out and nothing is drawn twice.
    expect(list.reduce((n, f) => n + f.cells.length, 0)).toBe(body.cells.length)
  }
})

test('features keep their kind while a creature grows, and every stage can be drawn', () => {
  const tissues = new Set<Tissue>()
  for (const g of drifted(25)) {
    const body = grow(g), grown = features(body, g)
    body.cells.forEach(c => tissues.add(c.tissue))
    for (let n = 1; n <= body.cells.length; n += 1 + Math.floor(body.cells.length / 8)) {
      for (const f of features(body, g, n)) {
        const later = grown.find(o => o.cells.includes(f.cells[0]))!
        expect([f.kind, f.leaf]).toEqual([later.kind, later.leaf])
      }
      const parts = dress(body, g, n, 3)
      expect(parts).toHaveLength(1 + Math.max(...body.cells.slice(0, n).map(c => c.part)))
      for (const p of parts) {
        expect(p.index.length).toBeGreaterThan(0)
        expect(p.position.every(Number.isFinite) && p.color.every(v => v >= 0 && v <= 1)).toBe(true)
        expect(Math.max(...p.index)).toBeLessThan(p.position.length / 3)
      }
    }
  }
  expect(tissues.size).toBe(GROWABLE.length + 1)
})

test('the same creature always looks the same', () => {
  const g = drifted(3)[2]
  expect(dress(grow(g), g)).toEqual(dress(grow(structuredClone(g)), structuredClone(g)))
})

test('relatives are coloured alike, and strangers may not be', () => {
  const apart = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
  const one: Genome = { ...made({ size: [2, 2, 2] }), scent: [0.4, 0.1, 0] }, child: Genome = { ...one, scent: [0.42, 0.08, 0.01] }, stranger: Genome = { ...one, scent: [-0.5, -0.4, 0] }
  expect(apart(colour(one), colour(child))).toBeLessThan(0.25 * apart(colour(one), colour(stranger)))
})

test('a wide gape opens the jaws further, and wariness widens the eyes', () => {
  const g = made({ size: [3, 3, 3], tissue: 'mouth', dir: 0 })
  // How far the lips are apart, a little behind the tip.
  const gap = (gape: number) => {
    const w = { ...g, gape }, p = dress(grow(w), w)[0].position
    let least = Infinity
    for (let i = 0; i < p.length; i += 3) if (p[i] > 2.5 && p[i] < 3 && Math.abs(p[i + 2]) < 0.35) least = Math.min(least, Math.abs(p[i + 1]))
    return least
  }
  expect(gap(1)).toBeGreaterThan(gap(0) + 0.3)
  const black = (flee: number) => { const w = { ...ancestor(), instincts: { ...ancestor().instincts, flee } }, c = dress(grow(w), w)[0].color; let n = 0; for (let i = 0; i < c.length; i += 3) if (c[i] < 0.01 && c[i + 2] < 0.01) n++; return n }
  expect(black(3)).toBeGreaterThan(black(0))
})

test('eyes have pupils however coarsely they are drawn, and the pair match', () => {
  for (const detail of [3, 5]) for (const g of [ancestor(), ...drifted(15)]) {
    const { position, color } = dress(grow(g), g, undefined, detail)[0]
    // The core is at the middle, so eyes to either side of it have opposite z.
    const sides = [0, 0]
    for (let i = 0; i < color.length; i += 12) if (color[i] < 0.004 && color[i + 1] < 0.006 && color[i + 2] < 0.009) sides[position[i + 2] + position[i + 5] + position[i + 8] + position[i + 11] > 0 ? 0 : 1]++
    expect(Math.min(...sides)).toBeGreaterThan(0)
  }
})

test('every kind of leaf spreads as wide as its cells', () => {
  const seen = new Set<string>()
  for (const size of [[4, 1, 2], [2, 1, 2], [2, 1, 4]] as [number, number, number][]) for (let k = 0; k < 40; k++) {
    const g: Genome = { ...made({ size, tissue: 'leaf' }), scent: [Math.sin(k), Math.sin(2.3 * k), Math.sin(4.1 * k)] }, body = grow(g), kind = features(body, g)[1].leaf
    if (seen.has(kind)) continue
    seen.add(kind)
    const z = dress(body, g)[0].position.filter((_, i, p) => i % 3 === 2 && p[i - 2] < -0.7)
    expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(0.7 * size[2])
  }
  expect(seen.size).toBe(6)
})
