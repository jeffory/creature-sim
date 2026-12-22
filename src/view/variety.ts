import type { Body } from '../sim/growth.ts'

/** A coarse kind of body: how big it is, and which tissue it has most of besides its core. */
function kind(b: Body): string {
  const n = new Map<string, number>()
  for (const c of b.cells) if (c.tissue !== 'core') n.set(c.tissue, (n.get(c.tissue) ?? 0) + 1)
  return `${Math.round(Math.log2(b.cells.length))}${[...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'bare'}`
}

/** Number of equally common kinds that would be as varied as these bodies. */
export function variety(bodies: Body[]): number {
  const n = new Map<string, number>()
  for (const b of bodies) { const k = kind(b); n.set(k, (n.get(k) ?? 0) + 1) }
  return Math.exp(-[...n.values()].reduce((s, v) => s + v / bodies.length * Math.log(v / bodies.length), 0))
}

/** Average share of a body that is leaf. */
export const leafShare = (bodies: Body[]): number =>
  bodies.reduce((s, b) => s + b.cells.filter(c => c.tissue === 'leaf').length / b.cells.length, 0) / Math.max(1, bodies.length)
