import type { Genome, JointGene } from './genome.ts'
import type { Tissue } from './tissue.ts'

export type Vec3 = [number, number, number]

export const MAX_CELLS = 200
export const MAX_PARTS = 12

/** The six directions of growth. Pairs differ only in sign, so `dir ^ 1` is the opposite. */
export const DIRS: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]

export interface Cell {
  x: number
  y: number
  z: number
  tissue: Tissue
  /** Index of the rigid part this cell belongs to. */
  part: number
  /** The direction this cell grew in. A flagellum pushes the body the opposite way. */
  dir: number
}

export interface Part {
  /** Parent part, or -1 for the part holding the core. */
  parent: number
  /** Where the joint sits, in body coordinates. */
  anchor: Vec3
  /** Unit hinge axis, in body coordinates. */
  axis: Vec3
  joint: JointGene | null
  /** Timing offset after accounting for position in a repeated chain. */
  phase: number
}

/** An adult body. Cells are in growth order: every prefix is a connected younger body. */
export interface Body {
  cells: Cell[]
  parts: Part[]
  /** For each gene, whether it grew anything. */
  expressed: boolean[]
}

/** One grown copy of a gene. Boxes are in unmirrored coordinates; `flip` reflects them in z. */
interface Copy { lo: Vec3; size: Vec3; flip: boolean; part: number; cells: number[] }

const key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512)

export function grow(genome: Genome): Body {
  const cells: Cell[] = [{ x: 0, y: 0, z: 0, tissue: 'core', part: 0, dir: 0 }]
  const parts: Part[] = [{ parent: -1, anchor: [0, 0, 0], axis: [0, 0, 1], joint: null, phase: 0 }]
  const taken = new Map<number, number>([[key(0, 0, 0), 0]])
  const copies: Copy[][] = [[{ lo: [0, 0, 0], size: [1, 1, 1], flip: false, part: 0, cells: [0] }]]

  for (const gene of genome.genes) {
    const mine: Copy[] = []
    copies.push(mine)
    for (const root of copies[gene.parent]) {
      for (const flip of gene.mirror ? [root.flip, !root.flip] : [root.flip]) {
        let from = root
        for (let n = 0; n < gene.repeat; n++) {
          const copy = place(from, flip, n)
          if (!copy) break
          mine.push(copy)
          from = copy
        }
      }
    }

    function place(from: Copy, flip: boolean, n: number): Copy | null {
      if (gene.joint && parts.length >= MAX_PARTS) return null
      const along = gene.dir >> 1, sign = gene.dir & 1 ? -1 : 1
      const across = [0, 1, 2].filter(k => k !== along)
      const lo: Vec3 = [0, 0, 0]
      lo[along] = sign > 0 ? from.lo[along] + from.size[along] : from.lo[along] - gene.size[along]
      across.forEach((k, i) => {
        const middle = Math.floor(from.lo[k] + (from.size[k] - gene.size[k]) / 2)
        lo[k] = Math.min(from.lo[k] + from.size[k] - 1, Math.max(from.lo[k] - gene.size[k] + 1, middle + (n === 0 ? gene.shift[i] : 0)))
      })

      const free = new Map<number, Vec3>()
      for (let x = 0; x < gene.size[0]; x++) for (let y = 0; y < gene.size[1]; y++) for (let z = 0; z < gene.size[2]; z++) {
        const p: Vec3 = [lo[0] + x, lo[1] + y, flip ? -(lo[2] + z) : lo[2] + z]
        const k = key(...p)
        if (!taken.has(k)) free.set(k, p)
      }

      // Start from the free cells touching the parent copy, then spread; unreachable cells are dropped.
      const queue: Vec3[] = [], anchor: Vec3 = [0, 0, 0]
      let contacts = 0
      for (const c of from.cells) for (const d of DIRS) {
        const { x, y, z } = cells[c]
        const k = key(x + d[0], y + d[1], z + d[2]), p = free.get(k)
        const queued = queue.find(q => key(...q) === k)
        if (!p && !queued) continue
        anchor[0] += x + d[0] / 2; anchor[1] += y + d[1] / 2; anchor[2] += z + d[2] / 2
        contacts++
        if (p) { queue.push(p); free.delete(k) }
      }
      if (!contacts) return null

      const dir = flip && along === 2 ? gene.dir ^ 1 : gene.dir
      let part = from.part
      if (gene.joint) {
        part = parts.length
        const axis: Vec3 = [0, 0, 0], k = across[gene.joint.axis]
        // A reflected hinge turns the other way unless it lies along the reflected axis.
        axis[k] = flip && k !== 2 ? -1 : 1
        parts.push({
          parent: from.part, axis, joint: gene.joint, phase: gene.joint.phase * (n + 1),
          anchor: [anchor[0] / contacts, anchor[1] / contacts, anchor[2] / contacts],
        })
      }
      const grown: number[] = []
      for (let i = 0; i < queue.length && cells.length < MAX_CELLS; i++) {
        const [x, y, z] = queue[i]
        taken.set(key(x, y, z), cells.length)
        grown.push(cells.length)
        cells.push({ x, y, z, tissue: gene.tissue, part, dir })
        for (const d of DIRS) {
          const k = key(x + d[0], y + d[1], z + d[2]), p = free.get(k)
          if (p) { queue.push(p); free.delete(k) }
        }
      }
      if (!grown.length) { if (gene.joint) parts.pop(); return null }
      return { lo, size: gene.size, flip, part, cells: grown }
    }
  }
  return { cells, parts, expressed: copies.slice(1).map(c => c.length > 0) }
}
