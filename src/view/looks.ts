/**
 * How a creature looks: reads its body and genome and builds each feature, such as a fin or a leaf, from fine voxels.
 * Looks are only ever drawn. Nothing in the simulation may read them, and nothing here is random, so that the same
 * creature always looks the same.
 */
import type { Genome } from '../sim/genome.ts'
import { type Body, type Cell, DIRS, type Vec3 } from '../sim/growth.ts'
import type { Tissue } from '../sim/tissue.ts'

export type Kind = 'head' | 'belly' | 'muscle' | 'limb' | 'tail' | 'fin' | 'leaf' | 'jaws' | 'fur' | 'shell' | 'horns' | 'eye'
export type LeafKind = 'oval' | 'kelp' | 'fern' | 'fan' | 'lobed' | 'pad'
/** Touching cells of one tissue that grew the same way on one rigid part. */
export interface Feature { kind: Kind; leaf: LeafKind; tissue: Tissue; part: number; dir: number; cells: Cell[]; lo: Vec3; hi: Vec3 }
/** A mesh for one rigid part, in body coordinates. */
export interface PartMesh { position: Float32Array; normal: Float32Array; color: Float32Array; index: Uint32Array }

/** Hue in degrees, saturation and lightness of each tissue. They match the legend. */
const BASE: Record<Tissue, [number, number, number]> = {
  core: [44, 0.95, 0.60], flesh: [4, 0.72, 0.72], muscle: [6, 0.62, 0.46], flagellum: [206, 0.72, 0.56], mouth: [286, 0.42, 0.48],
  insulation: [42, 0.55, 0.94], leaf: [96, 0.58, 0.48], armour: [208, 0.13, 0.53], spike: [207, 0.22, 0.21], eye: [173, 0.8, 0.36],
}
const hash = (x: number, y: number, z: number) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
function rgb(h: number, s: number, l: number): Vec3 {
  h = ((h % 360) + 360) % 360; const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }
  return [f(0), f(8), f(4)]
}

/** Splits the first `count` cells of a body into features. What each is going to be must be settled by the grown body: see `features`. */
function split(body: Body, count: number): Feature[] {
  const cells = body.cells.slice(0, count), at = new Map(cells.map(c => [`${c.x},${c.y},${c.z}`, c])), seen = new Set<Cell>(), out: Feature[] = []
  for (const c of cells) {
    if (seen.has(c)) continue
    seen.add(c)
    const mine = [c]
    for (let i = 0; i < mine.length; i++) for (const d of DIRS) {
      const n = at.get(`${mine[i].x + d[0]},${mine[i].y + d[1]},${mine[i].z + d[2]}`)
      if (n && !seen.has(n) && n.tissue === c.tissue && n.part === c.part && n.dir === c.dir) { seen.add(n); mine.push(n) }
    }
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]
    for (const m of mine) [m.x, m.y, m.z].forEach((v, k) => { lo[k] = Math.min(lo[k], v - 0.5); hi[k] = Math.max(hi[k], v + 0.5) })
    out.push({ kind: 'head', leaf: 'oval', tissue: c.tissue, part: c.part, dir: c.dir, cells: mine, lo, hi })
  }
  return out
}

function kindOf(o: Feature, jointed: boolean): Kind {
  const a = o.dir >> 1, size = o.hi.map((h, k) => h - o.lo[k]), len = size[a], across = size.filter((_, k) => k !== a), wide = Math.max(...across)
  switch (o.tissue) {
    case 'core': return 'head'
    case 'mouth': return 'jaws'
    case 'spike': return 'horns'
    case 'eye': return 'eye'
    case 'armour': return 'shell'
    case 'insulation': return 'fur'
    case 'leaf': return 'leaf'
    case 'flagellum': return wide === 1 ? 'tail' : 'fin'
    case 'muscle': return len >= 1.5 * wide || (jointed && len >= wide) ? 'limb' : 'muscle'
    default: return len >= 2 * wide ? 'limb' : 'belly'
  }
}

/** Whether a point is inside a feature, and how its colour differs there: changes in hue, saturation and lightness, or another colour outright. */
type Paint = { inside: boolean; h?: number; s?: number; l?: number; raw?: Vec3 }
const NO: Paint = { inside: false }

/** How each kind of leaf differs in colour from a plain one. */
const LEAF: Record<LeafKind, { h: number; s: number; l: number }> = { oval: { h: 0, s: 0, l: 0 }, kelp: { h: -38, s: -0.08, l: -0.06 }, fern: { h: 34, s: -0.1, l: -0.08 }, fan: { h: -22, s: 0.1, l: 0.06 }, lobed: { h: 12, s: 0, l: -0.03 }, pad: { h: 52, s: -0.12, l: 0.02 } }
const halves = (o: Feature) => o.hi.map((v, k) => (v - o.lo[k]) / 2)
/** How a leaf lies: `n` is the way its blades face, its thinnest, or upwards where there is a choice. Its spine runs along its growth if it can. */
function lie(o: Feature, half: number[]): { n: number; spine: number; side: number } {
  const n = [1, 0, 2].reduce((b, k) => (half[k] < half[b] ? k : b), 1), [i, j] = [0, 1, 2].filter(k => k !== n)
  const spine = n === o.dir >> 1 ? (half[i] >= half[j] ? i : j) : o.dir >> 1
  return { n, spine, side: spine === i ? j : i }
}
/** Its proportions and the creature's scent settle the kind of leaf, so relatives grow alike ones. */
function leafKind(o: Feature, g: Genome): LeafKind {
  const half = halves(o), { spine, side } = lie(o, half), aspect = half[spine] / half[side]
  const mark = Math.sin(4 * g.scent[0] + 5 * g.scent[1]), other = Math.sin(5 * g.scent[2] - 3 * g.scent[0])
  if (aspect >= 1.9) return mark > 0.1 ? 'fern' : other > 0.2 ? 'oval' : 'kelp'
  if (aspect <= 0.8) return mark > 0 ? 'fan' : 'lobed'
  return mark > 0.35 ? 'lobed' : mark < -0.35 ? 'fan' : other > 0 ? 'pad' : 'oval'
}

/** Decides whether a point is inside a feature, and how it is coloured there. */
function shape(o: Feature, g: Genome): (p: Vec3) => Paint {
  const a = o.dir >> 1, sign = o.dir & 1 ? -1 : 1, across = [0, 1, 2].filter(k => k !== a)
  const mid = o.lo.map((v, k) => (v + o.hi[k]) / 2), half = halves(o), len = 2 * half[a]
  const own = new Set(o.cells.map(c => `${c.x},${c.y},${c.z}`))
  const near = (p: Vec3) => own.has(`${Math.round(p[0])},${Math.round(p[1])},${Math.round(p[2])}`)
  const full = o.cells.length === Math.round(8 * half[0] * half[1] * half[2])
  // Along the growth from 0 at the base; across from -1 to 1.
  const along = (p: Vec3) => (p[a] - mid[a]) * sign + half[a]
  const u = (p: Vec3) => (p[across[0]] - mid[across[0]]) / half[across[0]], v = (p: Vec3) => (p[across[1]] - mid[across[1]]) / half[across[1]]
  /** A box with rounded corners, reaching a little into whatever it grew from. */
  const round = (p: Vec3, grow: number, r: number, power = 2.6) => {
    let d = 0
    for (let k = 0; k < 3; k++) {
      let q = p[k] - mid[k]
      if (k === a && o.tissue !== 'core' && q * sign < 0) q = Math.max(0, Math.abs(q) - 0.45)
      const inner = Math.max(0, half[k] - r)
      d += (Math.max(0, Math.abs(q) - inner) / (r + grow)) ** power
    }
    return d <= 1
  }
  const whole = (p: Vec3) => full || near(p) || along(p) < 0.1
  switch (o.kind) {
    case 'head': return (p: Vec3): Paint => ({ inside: round(p, 0.08, 0.5, 2.8), l: p[1] < -0.15 ? 0.1 : 0 })
    case 'belly': return (p: Vec3): Paint => ({ inside: whole(p) && round(p, 0.04, Math.min(...half, 0.9), 2.4), l: 0.09 * clamp((mid[1] - p[1]) / half[1], -0.5, 1) })
    case 'fur': return (p: Vec3): Paint => {
      const n = hash(Math.round(p[0] * 5), Math.round(p[1] * 5), Math.round(p[2] * 5))
      return { inside: whole(p) && round(p, n > 0.7 ? 0.14 : 0.0, Math.min(...half, 0.7)), l: -0.055 * n }
    }
    case 'shell': return (p: Vec3): Paint => {
      // Overlapping plates: each is widest at its back edge, with a dark seam before the next.
      const f = along(p) - Math.floor(along(p)), seam = f < 0.2 && along(p) > 0.3
      return { inside: whole(p) && round(p, seam ? -0.06 : 0.02 + 0.12 * f, 0.42, 3), l: seam ? -0.16 : 0.1 * f }
    }
    case 'muscle': return (p: Vec3): Paint => {
      // A bulging cushion, rounded from edge to edge however flat it is, with bands across it.
      const t = along(p), back = t < half[a] ? Math.max(0, (half[a] - t - 0.45) / half[a]) : (t - half[a]) / half[a]
      const d = (back / 1.06) ** 2.6 + (Math.abs(u(p)) / 1.06) ** 2.6 + (Math.abs(v(p)) / 1.06) ** 2.6
      return { inside: whole(p) && d <= 1, l: (Math.sin(t * 6.3) > 0.72 ? -0.05 : 0) + 0.08 * clamp((mid[1] - p[1]) / half[1], -0.4, 1) }
    }
    case 'limb': return (p: Vec3): Paint => {
      // A thick upper arm, a bony elbow, a thinner forearm and a webbed hand, bent a little so that it never looks like a post.
      const k = across.includes(1) ? 1 : across[0], q = across.find(c => c !== k)!, w = Math.min(half[k], half[q])
      const t = along(p), s = t / len, reach = 0.25 + 0.4 * w, end = len + reach
      if (t < -0.45 || t > end) return NO
      const bend = 0.17 * Math.sin(Math.PI * clamp(s)), y = p[k] - mid[k] - bend, x = p[q] - mid[q], hand = len - reach
      // Never thinner than a voxel or two, and never wider than its cells.
      const elbow = 0.1 * Math.exp(-(((s - 0.55) / 0.09) ** 2)), r = Math.max(0.3 / w, (s < 0.55 ? 0.98 - 0.62 * Math.max(0, s) ** 1.2 : 0.68 - 0.4 * (s - 0.55)) + elbow)
      if (t < hand) return { inside: (Math.abs(x) / half[q]) ** 2.2 + (Math.abs(y) / half[k]) ** 2.2 < r ** 2.2, l: y < -0.1 * w ? 0.09 : elbow > 0.05 ? 0.05 : 0 }
      const f = (t - hand) / (end - hand), spread = half[q] * (0.52 + 0.6 * f), toe = Math.cos(x / spread * Math.PI * 2) > -0.1
      return { inside: Math.abs(x) < spread && Math.abs(y) < Math.max(0.12, w * (0.5 - 0.3 * f)) && (toe || f < 0.45), l: toe ? 0.13 : 0.2 }
    }
    case 'tail': return (p: Vec3): Paint => {
      const t = along(p), s = t / len, x = p[across[0]] - mid[across[0]], y = p[across[1]] - mid[across[1]]
      if (t < -0.4 || t > len + 0.6) return NO
      const [w, h] = across[0] === 1 ? [y, x] : [x, y] // the fluke stands upright where it can
      const start = len - 0.35, whip = t < start + 0.2 && Math.hypot(x, y) < 0.34 * (1 - 0.55 * clamp(s))
      const q = (t - start) / 0.95, fluke = q > 0 && Math.abs(w) < 0.12 && Math.abs(h) < 0.12 + 0.62 * q && Math.abs(h) > (q - 0.55) * 1.0
      return { inside: whip || fluke, l: fluke ? 0.12 + (Math.round(h * 10) % 2 ? 0.05 : 0) : 0 }
    }
    case 'fin': return (p: Vec3): Paint => {
      const flatAxis = half[across[0]] <= half[across[1]] ? 0 : 1, w = flatAxis ? u(p) : v(p), tAxis = across[flatAxis], t = along(p), s = t / len
      if (t < -0.4 || t > len + 0.45) return NO
      // One blade for each layer of cells, with rays, a wide end and a notched edge.
      const layer = p[tAxis] - Math.floor(p[tAxis] + 0.5), wide = 0.5 + 0.62 * clamp(s), edge = len + 0.42 - 0.35 * (1 - Math.abs(w)) , ray = Math.abs(Math.sin(w * half[across[1 - flatAxis]] * 7)) < 0.35
      const root = t < 0.1 && Math.abs(w) < 0.4 && Math.abs(p[tAxis] - mid[tAxis]) < half[tAxis] * 0.8
      return { inside: root || (Math.abs(w) < wide && t < edge - (ray ? 0 : 0.18) && Math.abs(p[tAxis] - mid[tAxis]) < half[tAxis] && Math.abs(layer) < (ray ? 0.21 : 0.11)), l: ray ? -0.1 : 0.12 }
    }
    case 'leaf': {
      // One blade for each layer of cells.
      const { n, spine, side } = lie(o, half), flatOn = n === a, form = o.leaf, layers = Math.round(2 * half[n])
      return (p: Vec3): Paint => {
        const depth = p[n] - (mid[n] - half[n]), level = Math.min(layers - 1, Math.max(0, Math.floor(depth))), layer = depth - level - 0.5
        if (Math.abs(p[n] - mid[n]) > half[n]) return NO
        // In a stack, each blade is a little smaller than the one below and turned, like a rosette.
        const shrink = 1 - 0.16 * (n === 1 ? level : Math.abs(level - (layers - 1) / 2)), across1 = p[side] - mid[side], raw = (p[spine] - mid[spine]) * (flatOn ? 1 : sign)
        const x = across1 / half[side] / shrink, s = raw / half[spine] / (flatOn ? shrink : 1), out = clamp((s + 1) / 2)
        const stem = Math.abs(across1) < 0.16 && (flatOn ? Math.abs(raw) < 0.16 && along(p) > -0.4 : raw > -half[spine] - 0.4 && Math.abs(layer) < 0.2 && raw < half[spine] * 0.8)
        const joins = Math.abs(across1) < 0.18 && Math.abs(raw + (flatOn ? 0 : half[spine] * 0.55)) < 0.18
        let e = 0, wave = 0, notch = false
        if (form === 'kelp') { e = s > 1.2 || s < -1.05 ? 0 : 0.95 * Math.min(1, (1.25 - s) * 1.6); wave = 0.2 * Math.sin(raw * 3.4); notch = Math.abs(x) > 0.55 && Math.sin(raw * 6) > 0.5 }
        else if (form === 'fern') { e = s > 1.15 || s < -1.05 ? 0 : 1.35 * (1 - 0.75 * out) + 0.12; notch = Math.abs(across1) > 0.13 && Math.floor((raw - Math.abs(across1) * 0.6) * 5 + 50) % 3 === 0 }
        else if (form === 'fan') { e = Math.hypot(x * 0.85, (s + 1) / 2.15) > 1 ? 0 : 0.22 + 1.15 * out; notch = Math.abs(Math.sin(Math.atan2(x, s + 1.15) * 5)) < 0.24 && out > 0.45 }
        else if (form === 'lobed') { const r = Math.hypot(x, s), an = Math.atan2(x, s); e = r < 1.14 - 0.34 * (0.5 + 0.5 * Math.cos(an * 5)) ? 9 : 0 }
        else if (form === 'pad') { e = Math.hypot(x, s) < 1.08 ? 9 : 0; notch = Math.abs(across1) < 0.3 * (s - 0.1) }
        else e = s > 1.12 || s < -1 ? 0 : 1.12 * Math.sin(Math.PI * clamp((s + 1.06) / 2.2) ** 0.8) ** 0.7
        const droop = (form === 'pad' ? -0.14 : form === 'fern' ? 0.3 : 0.2) * Math.min(1.4, x * x), blade = !notch && Math.abs(x) < e && Math.abs(layer + droop + wave - 0.05) < 0.13
        const vein = Math.abs(across1) < 0.12 || (form === 'fan' || form === 'lobed' ? Math.abs(Math.sin(Math.atan2(x, s + 1.15) * 5)) > 0.93 : form === 'oval' && Math.abs(Math.sin((raw - Math.abs(across1)) * 4.5)) < 0.22)
        const rim = form === 'pad' && Math.hypot(x, s) > 0.88
        return { inside: stem || joins || blade, l: (vein ? 0.12 : -0.05 * Math.abs(Math.min(1, x))) + LEAF[form].l + (rim ? 0.08 : 0), h: LEAF[form].h - 12 * Math.max(0, s) + (rim ? -40 : 0), s: LEAF[form].s }
      }
    }
    case 'horns': return (p: Vec3): Paint => {
      // One horn for each column of cells.
      const t = along(p), x = p[across[0]] - Math.floor(p[across[0]] + 0.5), y = p[across[1]] - Math.floor(p[across[1]] + 0.5), s = t / (len + 0.7)
      if (t < -0.4 || s > 1 || Math.abs(u(p)) > 1 || Math.abs(v(p)) > 1) return NO
      return { inside: Math.hypot(x, y) < Math.max(0.1, 0.5 * (1 - Math.max(0, s))), l: 0.5 * Math.max(0, s - 0.45) }
    }
    case 'eye': return (p: Vec3): Paint => {
      // A globe for each cell, coloured like its tissue, looking the way it grew, with a pale ring round its pupil, on a short stalk.
      const c = p.map((v, k) => (k === a ? v : Math.round(v))), cell = Math.round(p[a]), d = [p[0] - (a === 0 ? cell : c[0]), p[1] - (a === 1 ? cell : c[1]), p[2] - (a === 2 ? cell : c[2])], r = Math.hypot(...d), t = along(p)
      if (t < -0.45 || Math.abs(u(p)) > 1.15 || Math.abs(v(p)) > 1.15) return NO
      if (t < 0.15) return { inside: Math.hypot(...d.filter((_, k) => k !== a)) < 0.22, l: 0.2 }
      const ahead = d[a] * sign / Math.max(r, 1e-6)
      return { inside: r < 0.54, ...(ahead > 0.88 ? { raw: PUPIL } : ahead > 0.7 ? { raw: [0.97, 0.97, 0.94] as Vec3 } : {}) }
    }
    case 'jaws': return (p: Vec3): Paint => {
      // A rounded snout split from the hinge forwards, opening wider with an inherited wide gape. The upper jaw overhangs.
      const t = along(p), k = across.includes(1) ? 1 : across[0], q = across.find(c => c !== k)!, y = p[k] - mid[k], x = p[q] - mid[q], up = y > 0, reach = len + (up ? 0.5 : 0.3)
      if (t < -0.45 || t > reach) return NO
      const s = clamp(t / reach), H = half[k], W = half[q], open = Math.max(0, t - 0.12) / reach * H * (0.3 + 0.75 * g.gape)
      const dome = Math.sqrt(Math.max(0, 1 - (0.93 * s) ** 2.6)), top = open + (H * 1.05) * dome * (up ? 1 : 0.72), side = W * 1.05 * Math.sqrt(Math.max(0, 1 - (0.86 * s) ** 3))
      const yy = (Math.abs(y) - open) / Math.max(0.05, top - open), xx = Math.abs(x) / Math.max(0.05, side), flesh = yy > 0 && yy ** 2.2 + xx ** 2.6 < 1
      const edge = xx > 1 - 0.3 / Math.max(0.3, side) || s > 0.84
      // Teeth are little triangles hanging from the lip into the opening.
      const run = s > 0.84 ? x : t, tri = Math.abs(((run * 1.7) % 1 + 1) % 1 - 0.5) * 2, bite = Math.min(open * 0.9, 0.42), tooth = !flesh && edge && xx < 1 && Math.abs(y) <= open && Math.abs(y) > open - bite * tri && open > 0.12
      const inner = t < 0.45 && xx < 0.9 && Math.abs(y) <= open
      if (tooth) return { inside: true, raw: [0.97, 0.95, 0.88] }
      if (inner) return { inside: true, raw: [0.36, 0.08, 0.16] }
      const lip = Math.abs(y) - open < 0.17, nostril = up && s > 0.62 && s < 0.78 && yy > 0.62 && Math.abs(Math.abs(x) - 0.3 * W) < 0.11
      return { inside: flesh, ...(lip && !edge ? { raw: [0.55, 0.16, 0.24] as Vec3 } : {}), l: nostril ? -0.25 : lip ? -0.12 : up ? 0.02 : 0.12 }
    }
  }
}

/** Solid features are built before thin ones, so that thin ones never cut into them. */
const ORDER: readonly Kind[] = ['head', 'jaws', 'shell', 'belly', 'muscle', 'limb', 'fur', 'horns', 'eye', 'tail', 'fin', 'leaf']

/** The features a body shows at a stage of growth. The grown body settles what each is, so that nothing changes kind while it grows or heals. */
export function features(body: Body, genome: Genome, count = body.cells.length): Feature[] {
  const grown = split(body, body.cells.length)
  for (const o of grown) { o.kind = kindOf(o, !!body.parts[o.part].joint); if (o.kind === 'leaf') o.leaf = leafKind(o, genome) }
  if (count >= body.cells.length) return grown
  return split(body, count).map(o => { const { kind, leaf } = grown.find(g => g.cells.includes(o.cells[0]))!; return { ...o, kind, leaf } })
}

/** Builds a mesh for each rigid part that has grown. `detail` is how many fine voxels make the side of a cell; it must be odd. */
export function dress(body: Body, genome: Genome, count = body.cells.length, detail = 5): PartMesh[] {
  const list = features(body, genome, count), D = detail, parts = 1 + list.reduce((m, o) => Math.max(m, o.part), 0)
  type Vox = { part: number; c: Vec3 }
  const grid = new Map<number, Vox>(), K = 2048, key = (x: number, y: number, z: number) => ((x + K / 2) * K + (y + K / 2)) * K + (z + K / 2)
  const [s0, s1, s2] = genome.scent, tint = 16 * Math.sin(3 * s0), dark = 0.05 * Math.sin(3 * s1), kind = Math.sin(3 * s2)
  const colour = (o: Feature, p: Vec3, q: Paint): Vec3 => {
    if (q.raw) return q.raw
    let [h, s, l] = BASE[o.tissue]
    // Relatives share a tint and markings, since both come from scent.
    if (o.tissue === 'flesh' || o.tissue === 'muscle' || o.tissue === 'core' || o.tissue === 'armour' || o.tissue === 'mouth') {
      const z = Math.abs(p[2])
      const mark = kind > 0.12 ? Math.sin(p[0] * 5.2 + z * 1.5 + 4 * s1) > 1 - 0.9 * kind && p[1] > -0.2 : kind < -0.12 ? Math.sin(p[0] * 4.7 + 3 * s0) * Math.sin(p[1] * 4.3 + 1) * Math.sin(z * 4.9 + 1.3) > 0.75 + 0.45 * kind : false
      if (mark) { l -= 0.17; h -= 8 }
    }
    const hue = h + tint + (q.h ?? 0)
    if (o.tissue === 'insulation') return rgb(BASE.insulation[0] + tint / 2, s, clamp(l + dark / 3 + (q.l ?? 0)))
    return rgb(o.tissue === 'leaf' ? Math.min(150, Math.max(78, hue)) : hue, clamp(s + (q.s ?? 0)), clamp(l + dark + (q.l ?? 0), 0.05, 0.97))
  }
  const put = (o: Feature, reach: number) => {
    const inside = shape(o, genome)
    for (let x = Math.floor((o.lo[0] - reach) * D); x <= Math.ceil((o.hi[0] + reach) * D); x++)
      for (let y = Math.floor((o.lo[1] - reach) * D); y <= Math.ceil((o.hi[1] + reach) * D); y++)
        for (let z = Math.floor((o.lo[2] - reach) * D); z <= Math.ceil((o.hi[2] + reach) * D); z++) {
          const p: Vec3 = [x / D, y / D, z / D], q = inside(p)
          if (!q.inside) continue
          const k = key(x, y, z)
          if (!grid.has(k)) grid.set(k, { part: o.part, c: colour(o, p, q) })
        }
  }
  for (const o of [...list].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))) put(o, 1.1)
  // A knuckle at each hinge hides the gap when it bends.
  for (let i = 1; i < parts; i++) {
    const a = body.parts[i].anchor, o = list.find(o => o.part === i)!, r = 0.36
    for (let x = Math.floor((a[0] - r) * D); x <= (a[0] + r) * D + 1; x++) for (let y = Math.floor((a[1] - r) * D); y <= (a[1] + r) * D + 1; y++) for (let z = Math.floor((a[2] - r) * D); z <= (a[2] + r) * D + 1; z++) {
      const p: Vec3 = [x / D, y / D, z / D], k = key(x, y, z)
      if (Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) < r && !grid.has(k)) grid.set(k, { part: i, c: colour(o, p, { inside: true, l: -0.08 }) })
    }
  }
  eyes(grid, key, D, genome)

  // Faces between a voxel and empty water, or another part that may swing away.
  const acc = Array.from({ length: parts }, () => ({ p: [] as number[], n: [] as number[], c: [] as number[], i: [] as number[] }))
  for (const [k, v] of grid) {
    const z = k % K - K / 2, y = Math.floor(k / K) % K - K / 2, x = Math.floor(k / K / K) - K / 2, m = acc[v.part]
    DIRS.forEach((d, dir) => {
      const n = grid.get(key(x + d[0], y + d[1], z + d[2]))
      if (n && n.part === v.part) return
      const ax = dir >> 1, b = (ax + 1) % 3, c = (ax + 2) % 3
      // Corners in a crease are darker, which gives the shapes depth.
      const base = m.p.length / 3, flip = d[ax] < 0
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const at = [x + d[0], y + d[1], z + d[2]], side = (bi: number, cj: number) => { const q = [...at]; q[b] += bi; q[c] += cj; return grid.has(key(q[0], q[1], q[2])) ? 1 : 0 }
        const s1 = side(i, 0), s2 = side(0, j), shade = 1 - 0.13 * (s1 && s2 ? 3 : s1 + s2 + side(i, j))
        const q = [x, y, z]; q[ax] += d[ax] / 2; q[b] += i / 2; q[c] += j / 2
        m.p.push(q[0] / D, q[1] / D, q[2] / D); m.n.push(d[0], d[1], d[2])
        for (const w of v.c) m.c.push((w * shade) ** 2.2)
      }
      m.i.push(...(flip ? [base, base + 2, base + 1, base, base + 3, base + 2] : [base, base + 1, base + 2, base, base + 2, base + 3]))
    })
  }
  return acc.map(m => ({ position: new Float32Array(m.p), normal: new Float32Array(m.n), color: new Float32Array(m.c), index: new Uint32Array(m.i) }))
}

const PUPIL: Vec3 = [0.05, 0.06, 0.09]
/** Puts a pair of eyes where the head shows, looking forwards if it can. Wary and hunting creatures have bigger ones. */
function eyes(grid: Map<number, { part: number; c: Vec3 }>, key: (x: number, y: number, z: number) => number, D: number, g: Genome): void {
  const size = clamp(0.17 + 0.07 * Math.max(g.instincts.hunt, g.instincts.flee), 0.17, 0.36)
  const places: Vec3[] = [[0.85, 0.35, 0.55], [0.4, 0.45, 0.9], [0.1, 0.9, 0.5], [-0.3, 0.5, 0.9], [0.5, -0.4, 0.8], [0.9, 0.1, 0.3], [-0.85, 0.35, 0.55]]
  const surface = (d: Vec3) => { const l = Math.hypot(...d); for (let r = 0.3; r < 3; r += 0.5 / D) { const p = d.map(v => v / l * r); if (!grid.has(key(Math.round(p[0] * D), Math.round(p[1] * D), Math.round(p[2] * D)))) return r } return 3 }
  const best = places.map(d => ({ d, r: Math.max(surface(d), surface([d[0], d[1], -d[2]])) })), chosen = best.find(b => b.r < 0.95) ?? best.reduce((a, b) => (b.r < a.r ? b : a))
  for (const side of [1, -1]) {
    const d: Vec3 = [chosen.d[0], chosen.d[1], chosen.d[2] * side], l = Math.hypot(...d), n = d.map(v => v / l) as Vec3, r = surface(d) - 0.5 * size, c = n.map(v => v * r)
    let front = -1, most = -Infinity, seen = false
    for (let x = Math.floor((c[0] - 0.5) * D); x <= (c[0] + 0.5) * D + 1; x++) for (let y = Math.floor((c[1] - 0.5) * D); y <= (c[1] + 0.5) * D + 1; y++) for (let z = Math.floor((c[2] - 0.5) * D); z <= (c[2] + 0.5) * D + 1; z++) {
      const p = [x / D - c[0], y / D - c[1], z / D - c[2]]
      if (Math.hypot(...p) > size + 0.06) continue
      const out = (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / size
      if (out + 0.01 * p[1] > most) { most = out + 0.01 * p[1]; front = key(x, y, z) }
      const pupil = out > 0.35 && Math.hypot(p[0] - n[0] * size, p[1] - n[1] * size, p[2] - n[2] * size) < size * 0.95
      seen ||= pupil
      grid.set(key(x, y, z), { part: 0, c: pupil ? PUPIL : [0.98, 0.98, 0.95] })
    }
    // Too coarse for a round pupil, the foremost voxel is one.
    if (!seen && front >= 0) grid.set(front, { part: 0, c: PUPIL })
  }
}
