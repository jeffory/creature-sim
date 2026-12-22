import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Vec3 } from '../sim/growth.ts'
import type { Tissue } from '../sim/tissue.ts'
import { CELL_STRIDE, type Frame, TISSUE_ORDER } from './session.ts'

export const TISSUE_COLOUR: Record<Tissue, string> = {
  core: '#ffc928', flesh: '#f08a8a', muscle: '#b8322a', flagellum: '#3f9be0', mouth: '#8e44ad', insulation: '#fbf6ea', leaf: '#4fa83d', armour: '#7a8691', spike: '#26313a',
}
const COLOURS = TISSUE_ORDER.map(t => new THREE.Color(TISSUE_COLOUR[t]))
const MOST_CELLS = 30000, GAP = 9

/** One tank of water, its creatures and its food. */
class Tank {
  readonly group = new THREE.Group()
  readonly cells: THREE.InstancedMesh
  owners: Int32Array = new Int32Array(0)
  private food: THREE.InstancedMesh
  private ring: THREE.Mesh
  private size: Vec3

  constructor(size: Vec3, tint: string) {
    this.size = size
    const [w, h, d] = size, margin = 2
    const box = new THREE.BoxGeometry(w + margin, h + margin, d + margin)
    const water = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false }))
    water.position.set(w / 2, h / 2, d / 2)
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: tint, transparent: true, opacity: 0.6 }))
    edges.position.copy(water.position)
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 5, 1.6, d + 5), new THREE.MeshLambertMaterial({ color: '#b9c9c9' }))
    base.position.set(w / 2, -margin / 2 - 0.9, d / 2)
    this.cells = new THREE.InstancedMesh(new THREE.BoxGeometry(0.96, 0.96, 0.96), new THREE.MeshLambertMaterial(), MOST_CELLS)
    this.cells.setColorAt(0, COLOURS[0])
    this.food = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshLambertMaterial({ color: '#5a9a4a' }), 400)
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: '#17302f' }))
    this.cells.count = this.food.count = 0
    for (const m of [this.cells, this.food]) m.frustumCulled = false
    this.ring.visible = false
    this.group.add(water, edges, base, this.cells, this.food, this.ring)
  }

  show(f: Frame, camera: THREE.Camera): void {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1)
    const n = Math.min(MOST_CELLS, f.owners.length)
    for (let i = 0, o = 0; i < n; i++, o += CELL_STRIDE) {
      p.fromArray(f.cells, o); q.fromArray(f.cells, o + 3)
      this.cells.setMatrixAt(i, m.compose(p, q, one))
      this.cells.setColorAt(i, COLOURS[f.cells[o + 7]])
    }
    this.cells.count = n
    this.cells.instanceMatrix.needsUpdate = true
    this.cells.instanceColor!.needsUpdate = true
    this.cells.boundingSphere = null
    this.owners = f.owners
    this.food.count = Math.min(400, f.food.length / 3)
    for (let i = 0; i < this.food.count; i++) this.food.setMatrixAt(i, m.makeTranslation(f.food[3 * i], f.food[3 * i + 1], f.food[3 * i + 2]))
    this.food.instanceMatrix.needsUpdate = true
    this.ring.visible = !!f.selected
    if (f.selected) {
      this.ring.position.fromArray(f.selected.pos)
      this.ring.quaternion.copy(camera.quaternion)
      this.ring.scale.setScalar(1.8 + Math.cbrt(f.selected.cells))
    }
  }

  /** Just above the back rim, where its name goes. */
  crown(): THREE.Vector3 { return this.group.localToWorld(new THREE.Vector3(this.size[0] / 2, this.size[1] + 2.5, -1)) }
}

/** The tabletop: draws every tank and turns clicks into creatures. */
export class Tabletop {
  readonly tanks: Tank[]
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(32, 1, 1, 600)
  private controls: OrbitControls
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, size: Vec3, tints: string[], picked: (tank: number, creature: number) => void) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.scene.background = new THREE.Color('#dfe9ea')
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#9fb3b3', 2.1))
    const sun = new THREE.DirectionalLight('#fff6e4', 1.9)
    sun.position.set(-30, 60, 45)
    this.scene.add(sun)
    this.tanks = tints.map((tint, i) => {
      const t = new Tank(size, tint)
      t.group.position.set((i - tints.length / 2) * (size[0] + GAP) + GAP / 2, 0, -size[2] / 2)
      this.scene.add(t.group)
      return t
    })
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.target.set(0, size[1] / 2 - 2, 0)
    this.controls.maxPolarAngle = Math.PI * 0.55
    this.controls.minDistance = 12
    this.controls.maxDistance = 320
    new ResizeObserver(() => this.resize(false)).observe(canvas.parentElement!)
    this.resize(true)

    let down = [0, 0]
    canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY] })
    canvas.addEventListener('pointerup', e => {
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
      const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera)
      const hits = this.tanks.flatMap((t, tank) => ray.intersectObject(t.cells).map(h => ({ tank, distance: h.distance, id: t.owners[h.instanceId!] })))
      hits.sort((a, b) => a.distance - b.distance)
      picked(hits[0]?.tank ?? -1, hits[0]?.id ?? 0)
    })
  }

  private resize(frame: boolean): void {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    // Back off until both tanks fit the width and the height.
    if (frame) {
      const half = Math.tan(this.camera.fov * Math.PI / 360), away = Math.max(56 / (half * this.camera.aspect), 24 / half) + 22
      this.camera.position.copy(this.controls.target).add(new THREE.Vector3(0, 0.42, 1).normalize().multiplyScalar(away))
    }
  }

  show(tank: number, f: Frame): void { this.tanks[tank].show(f, this.camera) }

  draw(tags: HTMLElement[]): void {
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
    this.tanks.forEach((t, i) => {
      const p = t.crown().project(this.camera)
      tags[i].style.left = `${(p.x + 1) / 2 * this.canvas.clientWidth}px`
      tags[i].style.top = `${Math.max(26, (1 - p.y) / 2 * this.canvas.clientHeight)}px`
    })
  }
}
