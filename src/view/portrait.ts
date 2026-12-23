import * as THREE from 'three'
import type { Genome } from '../sim/genome.ts'
import { grow } from '../sim/growth.ts'
import type { PartMesh } from './looks.ts'
import { FINE } from './pace.ts'
import { type Job, Wardrobe } from './wardrobe.ts'

/** Whom a portrait is of, grown to so many cells. */
export interface Sitter { id: number; genome: Genome; cells: number }

/** The lights of the tabletop, which a portrait shares. */
export function lights(): THREE.Light[] {
  const sun = new THREE.DirectionalLight('#fff6e4', 1.9)
  sun.position.set(-30, 60, 45)
  return [new THREE.HemisphereLight('#ffffff', '#9fb3b3', 2.1), sun]
}

/** How far down the camera looks, how far to its side the sitter faces, and how far the sitter turns each way. */
const DOWN = 0.3, ASIDE = -0.75, SWING = 0.6
/** Smaller bodies than this, from the middle, are not brought any closer. */
const LEAST = 0.9

/** One creature on its own, with its joints at rest, turning gently. */
export class Portrait {
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(24, 1, 0.1, 500)
  private wardrobe = new Wardrobe(1)
  private turned = new THREE.Group()
  private box = new THREE.Box3()
  private sitter = ''

  constructor() {
    this.scene.background = new THREE.Color('#dfe9ea')
    this.scene.add(...lights(), this.turned)
    this.turned.add(this.wardrobe.group)
  }

  /** Sets whom to portray, or nobody. */
  show(s: Sitter | null): void {
    const sitter = s ? JSON.stringify([s.id, s.cells, s.genome]) : ''
    if (sitter === this.sitter) return
    this.sitter = sitter
    if (!s) { this.wardrobe.pose(new Float32Array(0)); return }
    const parts = 1 + Math.max(...grow(s.genome).cells.slice(0, s.cells).map(c => c.part))
    const rest = new Float32Array([s.id, s.cells, parts, ...Array.from({ length: parts }, () => [0, 0, 0, 0, 0, 0, 1]).flat()])
    this.wardrobe.meet([{ id: s.id, genome: s.genome }], rest)
    this.wardrobe.pose(rest)
  }

  /** The shape it needs, or null. */
  next(): Job | null { return this.wardrobe.next(FINE, 0) }

  /** Takes a finished shape. True if it was for this portrait. */
  fit(job: Pick<Job, 'token'>, parts: PartMesh[]): boolean {
    if (!this.wardrobe.fit(job, parts)) return false
    for (const m of this.wardrobe.group.children) { m.visible = true; m.position.set(0, 0, 0); m.quaternion.identity() }
    // Measured where it stands unturned, not where the last sitter stood.
    this.turned.rotation.y = 0
    this.wardrobe.group.position.set(0, 0, 0)
    this.scene.updateMatrixWorld()
    this.box.setFromObject(this.wardrobe.group)
    this.box.getCenter(this.wardrobe.group.position).negate()
    return true
  }

  private aim(turn: number, aspect: number): void {
    const size = this.box.getSize(new THREE.Vector3()).multiplyScalar(0.5), round = Math.max(LEAST, Math.hypot(size.x, size.z)), tall = Math.max(LEAST, size.y * Math.cos(DOWN) + round * Math.sin(DOWN))
    const half = Math.tan(this.camera.fov * Math.PI / 360), away = 1.08 * Math.max(tall / half, round / half / aspect) + round
    this.turned.rotation.y = turn
    this.camera.aspect = aspect
    this.camera.position.set(0, away * Math.sin(DOWN), away * Math.cos(DOWN))
    this.camera.lookAt(0, 0, 0)
    this.camera.updateProjectionMatrix()
    this.scene.updateMatrixWorld()
    this.camera.updateMatrixWorld()
  }

  /** Where the corners of each part's own box fall in the picture, whose edges are at 1 and -1. */
  outline(turn: number, aspect: number): [number, number][] {
    this.aim(turn, aspect)
    return (this.wardrobe.group.children as THREE.Mesh[]).flatMap(m => {
      m.geometry.computeBoundingBox()
      const { min, max } = m.geometry.boundingBox!
      return [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y => [min.z, max.z].map((z): [number, number] => {
        const p = m.localToWorld(new THREE.Vector3(x, y, z)).project(this.camera)
        return [p.x, p.y]
      })))
    })
  }

  /** Draws it into a canvas by way of a corner of the tabletop's own, which must be drawn over afterwards. A second WebGL page would cost far more. */
  draw(renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement, now: number, still: boolean): void {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const ratio = renderer.getPixelRatio(), full = renderer.getSize(new THREE.Vector2()), W = Math.floor(w * ratio), H = Math.floor(h * ratio)
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
    this.aim(ASIDE + (still ? 0 : SWING * Math.sin(now / 1800)), w / h)
    renderer.setViewport(0, 0, w, h)
    renderer.setScissor(0, 0, w, h)
    renderer.setScissorTest(true)
    renderer.render(this.scene, this.camera)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, full.x, full.y)
    canvas.getContext('2d')!.drawImage(renderer.domElement, 0, renderer.domElement.height - H, W, H, 0, 0, W, H)
  }
}
