import type { Body } from './growth.ts'
import { physique } from './physique.ts'
import type { Tissue } from './tissue.ts'

/** Visible traits of an adult body. Only things a player could see belong here. */
export interface Traits {
  /** Logarithm (base 2) of the number of cells. */
  size: number
  /** Share of heat-losing faces that are insulated. */
  coat: number
  /** Surface relative to a compact cube of the same size; higher is thinner or more branched. */
  sprawl: number
  flesh: number
  flagella: number
  mouths: number
  muscle: number
}

export const TRAITS = ['size', 'coat', 'sprawl', 'flesh', 'flagella', 'mouths', 'muscle'] as const satisfies readonly (keyof Traits)[]

export function bodyTraits(body: Body): Traits {
  const { cells } = body, n = cells.length
  const share = (t: Tissue) => cells.reduce((sum, c) => sum + (c.tissue === t ? 1 : 0), 0) / n
  // Insulated faces leak 0.15, so counting faces both ways recovers how many there are.
  const bare = physique({ ...body, cells: cells.filter(c => c.tissue !== 'insulation') }), full = physique(body)
  const covered = (bare.conductance - full.conductance) / 0.85
  const surface = full.parts.reduce((sum, p) => sum + p.faces.reduce((s, f) => s + f.area, 0), 0)
  return {
    size: Math.log2(n), coat: covered / Math.max(1, bare.conductance), sprawl: surface / (6 * n ** (2 / 3)),
    flesh: share('flesh'), flagella: share('flagellum'), mouths: share('mouth'), muscle: share('muscle'),
  }
}

const each = (f: (k: keyof Traits) => number): Traits => Object.fromEntries(TRAITS.map(k => [k, f(k)])) as unknown as Traits

export const mean = (xs: Traits[]): Traits => each(k => xs.reduce((s, x) => s + x[k], 0) / xs.length)

/** Standard deviation of each trait. */
export function spread(xs: Traits[]): Traits {
  const m = mean(xs)
  return each(k => Math.sqrt(xs.reduce((s, x) => s + (x[k] - m[k]) ** 2, 0) / Math.max(1, xs.length - 1)))
}

/** Difference between two sets of traits, each in units of its ordinary variation. */
export function distance(a: Traits, b: Traits, scale: Traits): number {
  return Math.hypot(...TRAITS.map(k => (scale[k] > 1e-9 ? (a[k] - b[k]) / scale[k] : 0)))
}

export function rankCorrelation(xs: number[], ys: number[]): number {
  const ranks = (v: number[]) => v.map(x => v.filter(y => y < x).length + (v.filter(y => y === x).length - 1) / 2)
  const a = ranks(xs), b = ranks(ys), m = (xs.length - 1) / 2
  let ab = 0, aa = 0, bb = 0
  a.forEach((r, i) => { ab += (r - m) * (b[i] - m); aa += (r - m) ** 2; bb += (b[i] - m) ** 2 })
  return ab / Math.sqrt(aa * bb)
}
