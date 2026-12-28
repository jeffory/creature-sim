import * as THREE from 'three'
import type { Vec3 } from '../sim/growth.ts'
import type { Genome } from '../sim/genome.ts'
import type { PartMesh } from './looks.ts'
import type { Frame } from './session.ts'

/** A shape to be made: a creature with this genome, grown to this many cells. */
export interface Job { token: number; genome: Genome; count: number; detail: number }
/** What a creature wears. `asked` is the last job sent off for it, as cells and detail. */
interface Dressed { token: number; genome: Genome; wanted: number; bare: boolean; asked: string; meshes: THREE.Mesh[] }

const SKIN = new THREE.MeshLambertMaterial({ vertexColors: true })
/** What everyone else wears while one creature is watched. */
const FAINT = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false })
/** Those drawn smaller than this are not drawn. */
export const HIDDEN = 0.03
let tokens = 0

/** The looks of the creatures in one tank: which are needed, and where each part of each creature is. */
export class Wardrobe {
  readonly group = new THREE.Group()
  private all = new Map<number, Dressed>()
  private size: number

  /** `size` is how large creatures are drawn, each about its own core. */
  constructor(size: number) { this.size = size }

  /** How many creatures it has heard of. */
  get known(): number { return this.all.size }

  /** Takes in those described in a frame, and forgets those no longer in it, since a hidden page draws nothing for hours. */
  meet(fresh: Frame['fresh'], bodies: Float32Array = new Float32Array(0)): void {
    for (const { id, genome } of fresh) {
      const d = this.all.get(id)
      // Described again, it keeps what it wears. With another genome, the number now belongs to someone new.
      if (d && JSON.stringify(d.genome) === JSON.stringify(genome)) continue
      this.drop(id)
      this.all.set(id, { token: ++tokens, genome, wanted: 0, bare: true, asked: '', meshes: [] })
    }
    // Fast-forward lists nobody.
    if (!bodies.length) return
    const here = new Set<number>()
    for (let o = 0; o < bodies.length; o += 3 + 7 * bodies[o + 2]) here.add(bodies[o])
    this.keep(here)
  }

  private keep(here: Set<number>): void { for (const id of [...this.all.keys()]) if (!here.has(id)) this.drop(id) }

  private strip(d: Dressed): void { for (const m of d.meshes) { m.geometry.dispose(); this.group.remove(m) } d.meshes = [] }
  private drop(id: number): void { const d = this.all.get(id); if (d) { this.strip(d); this.all.delete(id) } }

  /** Moves everyone to where they are in a frame. Returns who has nothing to wear yet, and whether anyone is unheard of. `shifts` is how far from there some are drawn. While one is `watched`, the rest fade. */
  pose(bodies: Float32Array, shifts: Map<number, Vec3> = new Map(), watched = 0, sizes: Map<number, number> = new Map()): { bare: Set<number>; unknown: boolean } {
    const here = new Set<number>(), bare = new Set<number>(), core = new THREE.Vector3()
    let unknown = false
    for (let o = 0; o < bodies.length;) {
      const id = bodies[o], parts = bodies[o + 2], d = this.all.get(id)
      here.add(id)
      core.fromArray(bodies, o + 3)
      if (d) d.wanted = bodies[o + 1]; else unknown = true
      const by = shifts.get(id), shift = by && new THREE.Vector3(...by), scale = sizes.get(id) ?? 1
      if (!d || d.bare) bare.add(id)
      else d.meshes.forEach((m, i) => {
        // Between losing a part and getting a new shape, the lost one is hidden.
        m.visible = i < parts && scale > HIDDEN
        if (!m.visible) return
        m.position.fromArray(bodies, o + 3 + 7 * i).sub(core).multiplyScalar(this.size * scale).add(core)
        if (shift) m.position.add(shift)
        m.scale.setScalar(this.size * scale)
        m.material = watched && id !== watched ? FAINT : SKIN
        m.quaternion.fromArray(bodies, o + 6 + 7 * i)
      })
      o += 3 + 7 * parts
    }
    this.keep(here)
    return { bare, unknown }
  }

  /** The shape needed most, which then counts as asked for, or null: the watched creature's, then those of the bare, then the largest. */
  next(detail: number, watched: number): Job | null {
    let best: Dressed | null = null, most = -1
    for (const [id, d] of this.all) {
      if (!d.wanted || d.asked === `${d.wanted} ${detail}`) continue
      const need = (id === watched ? 2e6 : 0) + (d.bare ? 1e6 : 0) + d.wanted
      if (need > most) { most = need; best = d }
    }
    if (!best) return null
    best.asked = `${best.wanted} ${detail}`
    return { token: best.token, genome: best.genome, count: best.wanted, detail }
  }

  /** Puts a finished shape on whoever it was made for, if they are still here. True if it was for someone in this tank. */
  fit(job: Pick<Job, 'token'>, parts: PartMesh[]): boolean {
    const d = [...this.all.values()].find(d => d.token === job.token)
    if (!d) return false
    const old = d.meshes, next = parts.map((p, i) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(p.position, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3))
      g.setAttribute('color', new THREE.BufferAttribute(p.color, 3))
      g.setIndex(new THREE.BufferAttribute(p.index, 1))
      const m = new THREE.Mesh(g, SKIN)
      m.scale.setScalar(this.size)
      // Hidden until the next frame says where a part that was not there before is.
      if (old[i]) { m.position.copy(old[i].position); m.quaternion.copy(old[i].quaternion); m.visible = old[i].visible } else m.visible = false
      return m
    })
    this.strip(d)
    d.meshes = next
    d.bare = false
    this.group.add(...next)
    return true
  }
}
