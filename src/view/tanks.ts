import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Vec3 } from '../sim/growth.ts'
import { BLAST, SPRINKLE } from '../sim/habitat.ts'
import type { Tissue } from '../sim/tissue.ts'
import { FINE, Pace } from './pace.ts'
import { lights, Portrait, type Sitter } from './portrait.ts'
import { Scenery, SIZE } from './scenery.ts'
import { HUES } from './families.ts'
import type { FromTailor } from './tailor.ts'
import { nearestTo } from './tap.ts'
import { Wardrobe } from './wardrobe.ts'
import { CELL_STRIDE, type Frame, TISSUE_ORDER } from './session.ts'

export const TISSUE_COLOUR: Record<Tissue, string> = {
  core: '#ffc928', flesh: '#f08a8a', muscle: '#b8322a', flagellum: '#3f9be0', mouth: '#8e44ad', insulation: '#fbf6ea', leaf: '#6cc936', armour: '#7a8691', spike: '#26313a', eye: '#12a594',
}
const COLOURS = TISSUE_ORDER.map(t => new THREE.Color(TISSUE_COLOUR[t]))
const KINDS = HUES.map(h => new THREE.Color(h))
/** How creatures are drawn: with their looks, or as cubes coloured by tissue or by species. */
export type Dress = 'creatures' | 'cubes' | 'species'
/** Room for 150 creatures of the largest size, 200 cells. */
const MOST_CELLS = 30000, MOST_FOOD = 700, GAP = 9

/** Sends the first `n` items to the graphics card, not room for the most. None are skipped, since sending nothing would send it all. */
function send(a: THREE.InstancedBufferAttribute, n: number): void {
  if (!n) return
  a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true
}

/** One tank: its scenery, its creatures and its food. */
class Tank {
  readonly group = new THREE.Group()
  readonly cells: THREE.InstancedMesh
  readonly scenery: Scenery
  readonly wardrobe = new Wardrobe(SIZE)
  /** The cubes of creatures whose looks are not ready. `cells` still holds everyone, unseen, to be clicked on. */
  private bare: THREE.InstancedMesh
  owners: Int32Array = new Int32Array(0)
  watched = 0
  private food: THREE.InstancedMesh
  private ring: THREE.Mesh
  private aim: THREE.Mesh
  private size: Vec3
  /** Height of the water. */
  surface: number

  constructor(size: Vec3, edge: string) {
    this.size = size
    this.surface = size[1]
    this.scenery = new Scenery(size, edge)
    this.cells = new THREE.InstancedMesh(new THREE.BoxGeometry(0.96, 0.96, 0.96), new THREE.MeshLambertMaterial(), MOST_CELLS)
    this.cells.setColorAt(0, COLOURS[0])
    this.bare = new THREE.InstancedMesh(this.cells.geometry, this.cells.material, MOST_CELLS)
    this.bare.setColorAt(0, COLOURS[0])
    this.food = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshLambertMaterial({ color: '#5a9a4a' }), MOST_FOOD)
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: '#17302f' }))
    this.aim = new THREE.Mesh(new THREE.SphereGeometry(BLAST, 24, 16), new THREE.MeshBasicMaterial({ color: '#17302f', transparent: true, opacity: 0.12, depthWrite: false }))
    // The marker shows through plants and creatures, or it would be hard to find among them.
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshBasicMaterial({ color: '#17302f', transparent: true, depthTest: false }))
    marker.renderOrder = 1
    this.aim.add(marker)
    this.cells.count = this.food.count = this.bare.count = 0
    for (const m of [this.cells, this.bare, this.food]) m.frustumCulled = false
    this.ring.visible = this.aim.visible = false
    this.group.add(this.scenery.group, this.bare, this.wardrobe.group, this.cells, this.food, this.ring, this.aim)
  }

  /** Shows a frame, with looks or as cubes. Returns whether somebody in it has never been described. */
  show(f: Frame, camera: THREE.Camera, dress: Dress): boolean {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(SIZE, SIZE, SIZE), core = new THREE.Vector3()
    this.surface = f.surface
    this.scenery.settle(f)
    const lifts = this.lifts(f)
    const n = Math.min(MOST_CELLS, f.owners.length)
    for (let i = 0, o = 0; i < n; i++, o += CELL_STRIDE) {
      p.fromArray(f.cells, o); q.fromArray(f.cells, o + 3)
      // A creature's first cell is its core.
      if (i === 0 || f.owners[i] !== f.owners[i - 1]) core.copy(p)
      p.sub(core).multiplyScalar(SIZE).add(core)
      p.y += lifts.get(f.owners[i]) ?? 0
      this.cells.setMatrixAt(i, m.compose(p, q, one))
      this.cells.setColorAt(i, dress === 'species' ? KINDS[f.hues[i]] : COLOURS[f.cells[o + 7]])
    }
    this.cells.count = n
    send(this.cells.instanceMatrix, n); send(this.cells.instanceColor!, n)
    this.cells.boundingSphere = null
    // Bodies change too often to dress in fast-forward, and nobody could follow it.
    const looks = dress === 'creatures' && f.mode !== 'fast'
    let unknown = false
    this.cells.visible = !looks
    this.bare.visible = this.wardrobe.group.visible = looks
    if (f.mode !== 'fast') {
      const { bare, unknown: missed } = this.wardrobe.pose(f.bodies, lifts)
      unknown = missed
      let k = 0
      for (let i = 0; i < n; i++) if (bare.has(f.owners[i])) { this.cells.getMatrixAt(i, m); this.bare.setMatrixAt(k, m); this.bare.setColorAt(k++, COLOURS[f.cells[i * CELL_STRIDE + 7]]) }
      this.bare.count = k
      send(this.bare.instanceMatrix, k); send(this.bare.instanceColor!, k)
    }
    this.owners = f.owners
    this.food.count = Math.min(MOST_FOOD, f.food.length / 3)
    for (let i = 0; i < this.food.count; i++) this.food.setMatrixAt(i, m.makeScale(SIZE, SIZE, SIZE).setPosition(f.food[3 * i], f.land ? Math.max(f.food[3 * i + 1], this.scenery.floor(f.food[3 * i]) + 0.2) : f.food[3 * i + 1], f.food[3 * i + 2]))
    this.food.instanceMatrix.needsUpdate = true
    this.ring.visible = !!f.selected
    if (f.selected) {
      this.ring.position.fromArray(f.selected.pos)
      this.ring.position.y += lifts.get(f.selected.id) ?? 0
      this.ring.quaternion.copy(camera.quaternion)
      this.ring.scale.setScalar(SIZE * (1.8 + Math.cbrt(f.selected.cells)))
    }
    this.watched = f.selected?.id ?? 0
    return unknown
  }

  /** How much higher to draw those on land. Drawn smaller about their cores, they would hover; in fast-forward, which does not know how they lie, they would sink in. */
  private lifts(f: Frame): Map<number, number> {
    const lifts = new Map<number, number>()
    if (!f.land) return lifts
    for (let i = 0; i < f.owners.length;) {
      const id = f.owners[i], x = f.cells[i * CELL_STRIDE], y = f.cells[i * CELL_STRIDE + 1], near = Math.min(1, (x - f.land.waterline) / 2 + 1)
      let gap = Infinity, drawn = Infinity
      for (; i < f.owners.length && f.owners[i] === id; i++) {
        const o = i * CELL_STRIDE, cx = f.cells[o], cy = f.cells[o + 1]
        gap = Math.min(gap, cy - 0.5 - this.scenery.floor(cx))
        drawn = Math.min(drawn, y + SIZE * (cy - 0.5 - y) - this.scenery.floor(x + SIZE * (cx - x)))
      }
      if (near > 0) lifts.set(id, near * (Math.max(0, gap) - drawn))
    }
    return lifts
  }

  /** Brings a point into the water, or onto the ground. */
  reachable([x, y, z]: Vec3): Vec3 {
    const floor = Math.max(0, this.scenery.floor(x))
    return [x, Math.max(floor, Math.min(this.surface, y)), z]
  }

  /** The ground that a line of sight meets, or the middle of the water it passes through, or null if it misses both. */
  within(ray: THREE.Ray): Vec3 | null {
    const local = ray.clone().applyMatrix4(this.group.matrixWorld.clone().invert()), box = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(this.size[0], this.surface, this.size[2]))
    if (this.scenery.landed) return this.overLand(local)
    const near = local.intersectBox(box, new THREE.Vector3())
    if (!near) return null
    const back = new THREE.Ray(local.at(1000, new THREE.Vector3()), local.direction.clone().negate()), far = back.intersectBox(box, new THREE.Vector3())
    return near.add(far ?? near).multiplyScalar(0.5).toArray() as Vec3
  }

  private overLand(ray: THREE.Ray): Vec3 | null {
    const p = new THREE.Vector3(), [w, h, d] = this.size, water: Vec3[] = []
    // Steps short enough that no ground is missed.
    for (let t = 0; t < 600; t += 0.4) {
      ray.at(t, p)
      if (p.x < 0 || p.x > w || p.z < 0 || p.z > d || p.y > h) continue
      if (p.y < this.scenery.floor(p.x)) { if (!water.length) return this.reachable(p.toArray() as Vec3); break }
      if (p.y <= this.surface) water.push(p.toArray() as Vec3)
    }
    return water[water.length >> 1] ?? null
  }

  aimAt(pos: Vec3 | null, tool: Tool): void {
    this.aim.visible = !!pos
    if (pos) this.aim.position.set(...pos)
    // The ball shows how far it reaches; the marker inside keeps its size.
    const reach = tool === 'feed' ? 2 * SPRINKLE / BLAST : 1
    this.aim.scale.setScalar(reach); this.aim.children[0].scale.setScalar(1 / reach)
    for (const m of [this.aim, this.aim.children[0] as THREE.Mesh]) (m.material as THREE.MeshBasicMaterial).color.set(tool === 'feed' ? '#3f7d32' : '#17302f')
  }

  /** Just above the back rim, where its name goes. */
  crown(): THREE.Vector3 { return this.group.localToWorld(new THREE.Vector3(this.size[0] / 2, this.size[1] + 2.5, -1)) }
}

/** Shapes ordered but not yet made. A few keep the tailor busy; more would hold up whatever is wanted next. */
const ORDERS = 3

/** What the player's hand does where it points: strikes with lightning, or drops food. */
export type Tool = 'strike' | 'feed'
interface Aim { tank: number; pos: Vec3 }
export interface Handlers {
  picked: (tank: number, creature: number) => void
  used: (tool: Tool, tank: number, pos: Vec3) => void
  /** Escape was pressed while aiming. */
  dropped: () => void
}

/** The tabletop: draws every tank and turns clicks into creatures picked or tools used. */
export class Tabletop {
  readonly tanks: Tank[]
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(32, 1, 1, 900)
  private controls: OrbitControls
  private canvas: HTMLCanvasElement
  private size: Vec3
  private handlers: Handlers
  private away = 0
  dress: Dress = 'creatures'
  private tailor = new Worker(new URL('./tailor.ts', import.meta.url), { type: 'module' })
  private orders = 0
  private detail = FINE
  private pace = new Pace()
  private portrait = new Portrait()
  private frame: HTMLCanvasElement | null = null
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private describedAt = -Infinity
  private aiming: Tool | null = null
  private aim: Aim | null = null
  /** Where the pointer is, if it moved since the last drawing. */
  private pointer: [number, number] | null = null

  constructor(canvas: HTMLCanvasElement, size: Vec3, edges: string[], handlers: Handlers) {
    this.canvas = canvas
    this.size = size
    this.handlers = handlers
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.scene.background = new THREE.Color('#dfe9ea')
    this.scene.add(...lights())
    this.tanks = edges.map((edge, i) => {
      const t = new Tank(size, edge)
      t.group.position.set((i - edges.length / 2) * (size[0] + GAP) + GAP / 2, 0, -size[2] / 2)
      this.scene.add(t.group)
      return t
    })
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.target.set(0, size[1] / 2 - 2, 0)
    this.controls.maxPolarAngle = Math.PI * 0.55
    this.controls.minDistance = 12
    this.controls.maxDistance = 500
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3(0, 0.42, 1).normalize())
    this.tailor.onmessage = ({ data }: MessageEvent<FromTailor>) => { this.orders--; this.portrait.fit(data, data.parts) || this.tanks.some(t => t.wardrobe.fit(data, data.parts)); this.order() }
    // Without it creatures are still drawn, as cubes.
    this.tailor.onerror = e => { console.warn('Could not make a creature\'s looks', e.message); this.orders-- }
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!)
    this.resize()

    let down = [0, 0]
    canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY] })
    canvas.addEventListener('pointermove', e => { this.pointer = [e.clientX, e.clientY] })
    canvas.addEventListener('pointerleave', () => { if (document.activeElement !== canvas) { this.pointer = null; this.setAim(null) } })
    canvas.addEventListener('pointerup', e => {
      const finger = e.pointerType === 'touch'
      // A finger rolls a little as it taps.
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > (finger ? 10 : 5)) return
      if (this.aiming) {
        this.setAim(this.target(e.clientX, e.clientY))
        this.fire()
        return
      }
      const hit = this.touched(this.sight(e.clientX, e.clientY)) ?? (finger ? this.nearby(e.clientX, e.clientY) : null)
      handlers.picked(hit?.tank ?? -1, hit?.id ?? 0)
    })
    canvas.addEventListener('focus', () => { if (this.aiming && !this.aim) this.setAim({ tank: 0, pos: this.tanks[0].reachable([size[0] / 2, this.tanks[0].surface / 2, size[2] / 2]) }) })
    canvas.addEventListener('keydown', e => { if (this.aiming && this.steer(e.key)) e.preventDefault() })
  }

  /** Takes up a tool, or none, to pick creatures. */
  setAiming(on: Tool | null): void {
    this.aiming = on
    this.canvas.tabIndex = on ? 0 : -1
    this.canvas.style.cursor = on ? 'crosshair' : ''
    this.setAim(on && this.aim)
  }

  private setAim(aim: Aim | null): void { this.aim = aim; this.tanks.forEach((t, i) => t.aimAt(aim?.tank === i ? aim.pos : null, this.aiming ?? 'strike')) }
  private fire(): void { if (this.aim && this.aiming) this.handlers.used(this.aiming, this.aim.tank, this.aim.pos) }

  /** Moves the aim by keyboard. Going off the side leads into the next tank. */
  private steer(key: string): boolean {
    if (key === 'Escape') { this.handlers.dropped(); return true }
    if (key === 'Enter' || key === ' ') { this.fire(); return true }
    const step = ({ ArrowLeft: [0, -2], ArrowRight: [0, 2], PageUp: [1, 2], PageDown: [1, -2], ArrowUp: [2, -2], ArrowDown: [2, 2] } as Record<string, [number, number]>)[key]
    if (!step || !this.aim) return false
    const pos = [...this.aim.pos] as Vec3, [axis, by] = step
    let { tank } = this.aim
    pos[axis] += by
    if (axis === 0 && pos[0] < 0 && tank > 0) { tank--; pos[0] = this.size[0] }
    if (axis === 0 && pos[0] > this.size[0] && tank < this.tanks.length - 1) { tank++; pos[0] = 0 }
    pos[axis] = Math.min(this.size[axis], Math.max(0, pos[axis]))
    this.setAim({ tank, pos: this.tanks[tank].reachable(pos) })
    return true
  }

  private sight(x: number, y: number): THREE.Raycaster {
    const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), this.camera)
    return ray
  }

  /** The nearest creature along a line of sight. */
  private touched(ray: THREE.Raycaster): { tank: number; id: number; distance: number; point: THREE.Vector3 } | null {
    const hits = this.tanks.flatMap((t, tank) => ray.intersectObject(t.cells).map(h => ({ tank, distance: h.distance, point: h.point, id: t.owners[h.instanceId!] })))
    return hits.sort((a, b) => a.distance - b.distance)[0] ?? null
  }

  /** The creature drawn nearest a finger, since on a phone they are too small to hit exactly. */
  private nearby(x: number, y: number): { tank: number; id: number } | null {
    const r = this.canvas.getBoundingClientRect(), m = new THREE.Matrix4(), p = new THREE.Vector3(), spots: number[] = [], whose: { tank: number; id: number }[] = []
    this.tanks.forEach((t, tank) => {
      for (let i = 0; i < t.cells.count; i++) {
        t.cells.getMatrixAt(i, m)
        t.group.localToWorld(p.setFromMatrixPosition(m)).project(this.camera)
        const seen = Math.abs(p.z) <= 1
        spots.push(seen ? r.left + (p.x + 1) / 2 * r.width : NaN, seen ? r.top + (1 - p.y) / 2 * r.height : NaN)
        whose.push({ tank, id: t.owners[i] })
      }
    })
    return whose[nearestTo(x, y, spots)] ?? null
  }

  /** Where a tool would be used: on the creature pointed at, or midway through the water. */
  private target(x: number, y: number): Aim | null {
    const ray = this.sight(x, y), hit = this.touched(ray)
    if (hit) return { tank: hit.tank, pos: this.tanks[hit.tank].group.worldToLocal(hit.point).toArray() as Vec3 }
    const through = this.tanks.map((t, tank) => ({ tank, pos: t.within(ray.ray), far: t.group.position.clone().setX(t.group.position.x + this.size[0] / 2).distanceTo(this.camera.position) }))
    const best = through.filter(t => t.pos).sort((a, b) => a.far - b.far)[0]
    return best ? { tank: best.tank, pos: best.pos! } : null
  }

  /** Fits the drawing to its space, moving the camera so that as much of the tanks stays in view as before. */
  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!
    if (!w || !h) return
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const half = Math.tan(this.camera.fov * Math.PI / 360), away = Math.max(56 / (half * this.camera.aspect), 24 / half) + 22
    this.camera.position.sub(this.controls.target).multiplyScalar(this.away ? away / this.away : away).add(this.controls.target)
    this.away = away
  }

  /** The tanks whose creatures now show their looks. */
  private get showing(): Tank[] { return this.tanks.filter(t => t.wardrobe.group.visible) }

  /** Sends off for the shapes needed most, from each tank in turn. */
  private order(): void {
    const tanks = this.showing
    for (let i = 0, idle = 0; this.orders < ORDERS && idle < tanks.length; i++) {
      const t = tanks[i % tanks.length], job = t.wardrobe.next(this.detail, t.watched)
      if (job) { this.orders++; idle = 0; this.tailor.postMessage(job) } else idle++
    }
  }

  /** Portrays a creature in a canvas for as long as the canvas shows, or nobody. */
  portray(sitter: Sitter | null, canvas: HTMLCanvasElement): void {
    this.portrait.show(sitter)
    this.frame = sitter && canvas
    // The player is waiting for this one, so it does not wait its turn.
    const job = this.portrait.next()
    if (job) { this.orders++; this.tailor.postMessage(job) }
  }

  /** Shows a tank's frame. Returns whether to ask for its creatures to be described again. */
  show(tank: number, f: Frame, light: number, acid: number, now: number): boolean {
    const unknown = this.tanks[tank].show(f, this.camera, this.dress) && now - this.describedAt > 1000
    if (unknown) this.describedAt = now
    this.order()
    // The aim follows a falling tide down.
    if (this.aim?.tank === tank) { const pos = this.tanks[tank].reachable(this.aim.pos); if (pos[1] !== this.aim.pos[1]) this.setAim({ tank, pos }) }
    this.tanks[tank].scenery.show(f, light, acid, performance.now())
    return unknown
  }

  draw(tags: HTMLElement[], now: number): void {
    // Slowness with nothing dressed says nothing about looks.
    if (this.showing.length) this.detail = this.pace.beat(now)
    if (this.aiming && this.pointer) { this.setAim(this.target(...this.pointer)); this.pointer = null }
    this.controls.update()
    for (const t of this.tanks) t.scenery.animate(performance.now())
    if (this.frame) this.portrait.draw(this.renderer, this.frame, now, this.calm.matches)
    this.renderer.render(this.scene, this.camera)
    this.tanks.forEach((t, i) => {
      const p = t.crown().project(this.camera)
      tags[i].style.left = `${(p.x + 1) / 2 * this.canvas.clientWidth}px`
      tags[i].style.top = `${Math.max(46, (1 - p.y) / 2 * this.canvas.clientHeight)}px`
    })
  }
}
