import { DIRS, type Body, type Vec3 } from './growth.ts'
import type { JointGene } from './genome.ts'
import { TISSUES } from './tissue.ts'

/** How much of a bare face's heat an insulated face lets through. */
const INSULATED = 0.15
/** How much of what a bare face loses in drying air gets out through armour and through insulation. */
const SHELL = 0.1, COAT = 0.4
/**
 * Turning inertia of the water carried along by every part. Without it, heavy limbs hinged on a
 * single light cell make the joint solver create energy from nothing.
 */
const CARRIED_WATER = 1

/** The exposed faces of one part that point one way. */
export interface FaceGroup { dir: number; area: number; centre: Vec3 }
/** The flagella of one part that push one way. `amount` counts cells, reduced for buried ones. */
export interface ThrustGroup { push: Vec3; amount: number; centre: Vec3 }

export interface PartPhysique {
  parent: number
  anchor: Vec3
  axis: Vec3
  joint: JointGene | null
  phase: number
  mass: number
  /** Centre of mass, in body coordinates. Face and thrust centres are relative to it. */
  com: Vec3
  inertia: Vec3
  faces: FaceGroup[]
  /** Sum over exposed faces of squared distance from the centre of mass; resists turning. */
  spread: number
  thrusts: ThrustGroup[]
  /** Where its outer cells are: what touches the ground. */
  shell: Vec3[]
  muscle: number
}

/** Everything the simulation needs to know about a body at one stage of growth. */
export interface Physique {
  cells: number
  parts: PartPhysique[]
  /** Heat-loss area in units of bare cell faces. */
  conductance: number
  upkeep: number
  store: number
  /** Energy that went into growing it. */
  build: number
  /** Cells that can eat: exposed mouths, and the core if exposed. */
  /** Leaf cells, each counted by the share of its faces that are exposed. */
  leaves: number
  /** Shares of the outer surface that are armour and spikes. */
  armour: number
  spikes: number
  mouths: { part: number; pos: Vec3; core: boolean }[]
  /** Eyes that can see out. */
  eyes: number
  /** Outer faces through which it dries, out of the water. Armour and insulation hold water in. */
  skin: number
}

export function physique(body: Body, count = body.cells.length): Physique {
  const cells = body.cells.slice(0, count)
  const at = new Map(cells.map((c, i) => [`${c.x},${c.y},${c.z}`, i]))
  const partCount = 1 + cells.reduce((m, c) => Math.max(m, c.part), 0)
  const parts: PartPhysique[] = body.parts.slice(0, partCount).map(p => ({
    ...p, mass: 0, com: [0, 0, 0], inertia: [CARRIED_WATER, CARRIED_WATER, CARRIED_WATER], faces: [], spread: 0, thrusts: [], shell: [], muscle: 0,
  }))
  for (const c of cells) {
    const p = parts[c.part], m = TISSUES[c.tissue].mass
    p.mass += m
    p.com[0] += m * c.x; p.com[1] += m * c.y; p.com[2] += m * c.z
    if (c.tissue === 'muscle') p.muscle++
  }
  for (const p of parts) p.com = p.com.map(v => v / p.mass) as Vec3

  const out: Physique = { cells: count, parts, conductance: 0, upkeep: 0, store: 0, build: 0, leaves: 0, armour: 0, spikes: 0, mouths: [], eyes: 0, skin: 0 }
  let surface = 0
  for (const c of cells) {
    const p = parts[c.part], info = TISSUES[c.tissue]
    const r: Vec3 = [c.x - p.com[0], c.y - p.com[1], c.z - p.com[2]]
    const sq = r.map(v => v * v)
    p.inertia[0] += info.mass * (1 / 6 + sq[1] + sq[2])
    p.inertia[1] += info.mass * (1 / 6 + sq[0] + sq[2])
    p.inertia[2] += info.mass * (1 / 6 + sq[0] + sq[1])
    out.upkeep += info.upkeep
    out.store += info.store
    out.build += info.build

    let exposed = 0
    DIRS.forEach((d, dir) => {
      const next = at.get(`${c.x + d[0]},${c.y + d[1]},${c.z + d[2]}`)
      if (next === undefined) {
        exposed++
        if (c.tissue !== 'insulation') out.conductance += 1
        const f: Vec3 = [r[0] + d[0] / 2, r[1] + d[1] / 2, r[2] + d[2] / 2]
        let group = p.faces.find(g => g.dir === dir)
        if (!group) p.faces.push(group = { dir, area: 0, centre: [0, 0, 0] })
        group.area++
        f.forEach((v, k) => { group.centre[k] += v })
        p.spread += f[0] ** 2 + f[1] ** 2 + f[2] ** 2
      } else if (c.tissue !== 'insulation' && cells[next].tissue === 'insulation') out.conductance += INSULATED
    })
    if (exposed && (c.tissue === 'mouth' || c.tissue === 'core')) {
      out.mouths.push({ part: c.part, pos: [c.x, c.y, c.z], core: c.tissue === 'core' })
    }
    if (exposed) p.shell.push([c.x, c.y, c.z])
    surface += exposed
    out.skin += exposed * (c.tissue === 'armour' ? SHELL : c.tissue === 'insulation' ? COAT : 1)
    if (c.tissue === 'eye' && exposed) out.eyes++
    if (c.tissue === 'armour') out.armour += exposed
    if (c.tissue === 'spike') out.spikes += exposed
    if (c.tissue === 'leaf') out.leaves += exposed / 6
    if (c.tissue === 'flagellum' && exposed) {
      const push = DIRS[c.dir ^ 1], amount = exposed / 6
      let group = p.thrusts.find(g => g.push === push)
      if (!group) p.thrusts.push(group = { push, amount: 0, centre: [0, 0, 0] })
      group.amount += amount
      r.forEach((v, k) => { group.centre[k] += v * amount })
    }
  }
  out.armour /= Math.max(1, surface); out.spikes /= Math.max(1, surface)
  for (const p of parts) {
    for (const g of p.faces) g.centre = g.centre.map(v => v / g.area) as Vec3
    for (const g of p.thrusts) g.centre = g.centre.map(v => v / g.amount) as Vec3
  }
  return out
}
