/** Draws bodies as an isometric SVG contact sheet. Usage: node --experimental-strip-types experiments/sheet.ts out.svg */
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { ancestor, mutate } from '../src/sim/genome.ts'
import { grow, type Body } from '../src/sim/growth.ts'
import { Rng } from '../src/sim/rng.ts'
import type { Tissue } from '../src/sim/tissue.ts'

const COLOUR: Record<Tissue, string> = {
  core: '#ffd23f', flesh: '#f08a8a', muscle: '#c0392b', flagellum: '#5dade2', mouth: '#8e44ad', insulation: '#ece5d8', leaf: '#4fa83d', armour: '#7a8691', spike: '#26313a', eye: '#12a594',
}

function drawBody(b: Body, cx: number, cy: number, box: number): string {
  const xs = (k: 'x' | 'y' | 'z') => b.cells.map(c => c[k])
  const mid = (k: 'x' | 'y' | 'z') => (Math.min(...xs(k)) + Math.max(...xs(k))) / 2
  const span = Math.max(...(['x', 'y', 'z'] as const).map(k => Math.max(...xs(k)) - Math.min(...xs(k)))) + 1
  const s = Math.min(14, box / (span * 1.9))
  const P = (x: number, y: number, z: number) =>
    `${(cx + (x - mid('x') - z + mid('z')) * 0.866 * s).toFixed(1)},${(cy + ((x - mid('x') + z - mid('z')) * 0.5 - (y - mid('y'))) * s).toFixed(1)}`
  return [...b.cells].sort((p, q) => p.x + p.y + p.z - q.x - q.y - q.z).map(({ x, y, z, tissue }) => {
    const h = 0.5, face = (pts: number[][], shade: number) =>
      `<polygon points="${pts.map(([a, c, d]) => P(x + a * h, y + c * h, z + d * h)).join(' ')}" fill="${COLOUR[tissue]}" stroke="#222" stroke-width=".6"/>` +
      `<polygon points="${pts.map(([a, c, d]) => P(x + a * h, y + c * h, z + d * h)).join(' ')}" fill="#000" opacity="${shade}"/>`
    return face([[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], 0)
      + face([[1, 1, -1], [1, 1, 1], [1, -1, 1], [1, -1, -1]], 0.28)
      + face([[-1, 1, 1], [1, 1, 1], [1, -1, 1], [-1, -1, 1]], 0.14)
  }).join('')
}

export function sheet(items: { body: Body; label: string }[], columns: number, box = 150): string {
  const rows = Math.ceil(items.length / columns)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${columns * box}" height="${rows * box}"><rect width="100%" height="100%" fill="#dfeaf0"/>`
    + items.map(({ body, label }, i) => {
      const x = (i % columns) * box, y = Math.floor(i / columns) * box
      return drawBody(body, x + box / 2, y + box / 2, box) + `<text x="${x + 6}" y="${y + box - 6}" font-size="11" font-family="sans-serif">${label}</text>`
    }).join('') + '</svg>'
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rng = new Rng(11)
  const items = Array.from({ length: 40 }, () => {
    let g = ancestor()
    for (let i = 0; i < 25; i++) g = mutate(g, rng, 1)
    const body = grow(g)
    return { body, label: `${body.cells.length} cells, ${body.parts.length} parts` }
  })
  writeFileSync(process.argv[2], sheet(items, 8))
}
