import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Vec3 } from '../sim/growth.ts'
import { BLAST, MOST_VENTS } from '../sim/habitat.ts'
import { type Weed } from '../sim/weed.ts'
import type { Frame } from './session.ts'

/** How large creatures and food are drawn, each about its own middle, so that a full tank does not look crowded. The simulation knows nothing of it. */
export const SIZE = 0.7

/** How far the glass stands off from the water that creatures live in, below and to each side. */
const FLOOR = -1
const MOST_PLANTS = 400, MOST_BURIED = 400, MOST_DARTERS = 400, STEMS_PER_AREA = 0.7, MOST_STEMS = 1000
/** Milliseconds a flash lasts, and the least time between two, so that storms in fast-forward do not flicker. */
const FLASH = 700, FLASH_GAP = 450
const BOLT = 7
/** Rocks round a vent, and motes rising from it. */
const ROCKS = 7, MOTES = 14, PLUME_HEIGHT = 13
/** Streaks that show a current, and how much faster than the water they are drawn, since it is slow to the eye. */
const STREAKS = 46, HASTE = 5
/** An odd number, so that no edge lies on the wall. */
const STRIPS = 21

const mix = (stops: [number, string][]) => {
  const at = stops.map(([t, c]) => [t, new THREE.Color(c)] as const)
  return (t: number, out: THREE.Color): THREE.Color => {
    const i = Math.max(1, at.findIndex(([s]) => s >= t)), [a, from] = at[i - 1], [b, to] = at[t > at.at(-1)![0] ? at.length - 1 : i]
    return out.lerpColors(from, to, b > a ? Math.min(1, Math.max(0, (t - a) / (b - a))) : 1)
  }
}
/** Colour of water by its temperature. */
const waterColour = mix([[-5, '#5468cf'], [4, '#3d86dc'], [11, '#58b0a4'], [18, '#e8933f'], [32, '#d8482c']])
const SOFT = new THREE.Color('#7fb08c'), TOUGH = new THREE.Color('#1c4f45'), SHALLOW = new THREE.Color('#e9cf94'), DEEP = new THREE.Color('#8d6236'), SOUR = new THREE.Color('#b9c22a'), SLOW = new THREE.Color('#ffd0b0'), SWIFT = new THREE.Color('#e2432a')
/** A fixed pseudo-random number from 0 to 1 for a place, so that scenery holds still between frames. */
const quirk = (x: number, z: number) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1

/** A few cubes leaning out of one root. */
function tuft(): THREE.BufferGeometry {
  const cubes = [[0, 0, 0, 0.8], [0, 0.75, 0, 0.6], [0.6, 0.45, 0.1, 0.5], [-0.55, 0.5, 0.25, 0.5], [0.05, 0.4, -0.6, 0.5], [0.95, 0.95, 0.15, 0.36], [-0.9, 1, 0.4, 0.36], [0, 1.3, 0.05, 0.4]]
  return mergeGeometries(cubes.map(([x, y, z, s]) => new THREE.BoxGeometry(s, s, s).translate(x, y - 0.4, z)))
}

/** A little fish of three cubes, heading along x. */
function fish(): THREE.BufferGeometry {
  return mergeGeometries([[0.18, 0.34, 0.34, 0.2], [-0.2, 0.42, 0.2, 0.14], [-0.52, 0.2, 0.44, 0.08]].map(([x, l, h, w]) => new THREE.BoxGeometry(l, h, w).translate(x, 0, 0)))
}

/** Everything in one tank that is not alive: water, plants, weed, light and lightning. */
export class Scenery {
  readonly group = new THREE.Group()
  private water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private wall: THREE.Group
  private top: THREE.Mesh
  private surface = Infinity
  private glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private tufts = new THREE.InstancedMesh(tuft(), new THREE.MeshLambertMaterial(), MOST_PLANTS)
  private stalks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 1, 0.13).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#4f7f68', transparent: true, opacity: 0.45 }), MOST_PLANTS)
  private bed: THREE.Mesh
  private mounds = new THREE.InstancedMesh(mergeGeometries([new THREE.BoxGeometry(1.5, 0.4, 1.5).translate(0, 0.2, 0), new THREE.BoxGeometry(0.8, 0.4, 0.8).translate(0.1, 0.6, 0)]), new THREE.MeshLambertMaterial(), MOST_BURIED)
  private darters = new THREE.InstancedMesh(fish(), new THREE.MeshLambertMaterial(), MOST_DARTERS)
  private weed = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 1, 0.34).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#93b04a', transparent: true, opacity: 0.38, depthWrite: false }), MOST_STEMS)
  private blast = new THREE.Mesh(new THREE.SphereGeometry(BLAST, 24, 16), new THREE.MeshBasicMaterial({ color: '#fffbe0', transparent: true, depthWrite: false }))
  private bolt = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 1, 0.4), new THREE.MeshBasicMaterial({ color: '#fffdf0', transparent: true }), BOLT)
  private rocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#6b5a52' }), MOST_VENTS * ROCKS)
  private motes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#fff1d6', transparent: true, opacity: 0.8, depthWrite: false }), MOST_VENTS * MOTES)
  private streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }), STREAKS)
  private current = 0
  private vents: readonly Vec3[] = []
  private size: Vec3
  private planted = ''
  private seen: Set<string> | null = null
  private flashAt = -Infinity
  private calm = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(size: Vec3, edge: string) {
    this.size = size
    const [w, h, d] = size, box = new THREE.BoxGeometry(w - 2 * FLOOR, h - 2 * FLOOR, d - 2 * FLOOR)
    // Cut into strips along its length, so that warm and cold sides can differ in colour.
    const strips = new THREE.BoxGeometry(w - 2 * FLOOR, h - 2 * FLOOR, d - 2 * FLOOR, STRIPS, 1, 1)
    strips.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * strips.getAttribute('position').count), 3))
    this.water = new THREE.Mesh(strips, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false }))
    // Only a moving surface needs showing: a full tank ends at its rim.
    this.top = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * FLOOR, d - 2 * FLOOR).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }))
    this.top.visible = false
    const pane = new THREE.PlaneGeometry(d - 2 * FLOOR, h - 2 * FLOOR).rotateY(Math.PI / 2)
    this.wall = new THREE.Group().add(
      new THREE.Mesh(pane, new THREE.MeshBasicMaterial({ color: '#dff3f5', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })),
      new THREE.LineSegments(new THREE.EdgesGeometry(pane), new THREE.LineBasicMaterial({ color: '#4d6b70' })),
    )
    this.wall.visible = false
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: 0.6 }))
    // Light is a glow on the glass that fades with depth.
    const shine = box.clone(), y = shine.getAttribute('position'), rgba = new Float32Array(4 * y.count)
    for (let i = 0; i < y.count; i++) rgba.set([1, 0.95, 0.62, y.getY(i) > 0 ? 1 : 0], 4 * i)
    shine.setAttribute('color', new THREE.BufferAttribute(rgba, 4))
    this.glow = new THREE.Mesh(shine, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.BackSide, depthWrite: false }))
    for (const m of [this.water, edges, this.glow, this.wall]) m.position.set(w / 2, h / 2, d / 2)
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 5, 1.6, d + 5), new THREE.MeshLambertMaterial({ color: '#b9c9c9' }))
    base.position.set(w / 2, FLOOR - 0.9, d / 2)
    this.bed = new THREE.Mesh(new THREE.BoxGeometry(w - 2 * FLOOR, 0.5, d - 2 * FLOOR), new THREE.MeshLambertMaterial({ color: '#dcc08a' }))
    this.bed.position.set(w / 2, FLOOR + 0.2, d / 2)
    for (const m of [this.mounds, this.tufts, this.stalks, this.darters, this.weed, this.bolt, this.rocks, this.motes, this.streaks]) { m.count = 0; m.frustumCulled = false }
    this.tufts.setColorAt(0, SOFT)
    this.mounds.setColorAt(0, SHALLOW)
    this.darters.setColorAt(0, SLOW)
    this.blast.visible = false
    this.group.add(this.top, this.water, this.wall, this.glow, edges, base, this.bed, this.mounds, this.darters, this.tufts, this.stalks, this.weed, this.blast, this.bolt, this.rocks, this.motes, this.streaks)
  }

  /** Forgets which strikes were already shown, for a tank that starts over. */
  reset(): void { this.seen = null }

  show(f: Frame, light: number, acid: number, now: number): void {
    this.wall.visible = f.wall
    const [w, h, d] = this.size
    for (const m of [this.water, this.glow]) { m.scale.y = f.surface / h; m.position.y = f.surface / 2 }
    if (f.surface !== this.surface) { this.surface = f.surface; if (this.calm.matches) { this.rise(0); this.flow(0) } }
    this.top.visible = f.surface < h - 0.05
    this.top.position.set(w / 2, f.surface, d / 2)
    this.tint(f, acid)
    this.glow.visible = light > 0
    this.glow.material.opacity = Math.min(0.75, 0.2 + light * 1.8)
    this.plant(f.plants)
    this.shoal(f.darters)
    this.bed.visible = f.sand
    this.heap(f.buried)
    const planted = JSON.stringify(f.weed)
    if (f.current !== this.current) { this.current = f.current; this.streaks.count = f.current ? STREAKS : 0; this.flow(0) }
    if (f.vents.length !== this.vents.length || f.vents.some((v, i) => v[0] !== this.vents[i][0])) this.open(f.vents)
    if (planted !== this.planted) { this.planted = planted; this.sow(f.weed) }
    const keys = f.scars.map(s => `${s.time} ${s.pos}`), fresh = this.seen ? keys.findLastIndex(k => !this.seen!.has(k)) : -1
    this.seen = new Set(keys)
    if (fresh >= 0 && now - this.flashAt > FLASH_GAP) { this.flashAt = now; this.strike(f.scars[fresh].pos) }
  }

  private plant(plants: Float32Array): void {
    const n = this.tufts.count = this.stalks.count = Math.min(MOST_PLANTS, plants.length / 4)
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const [x, y, z, tough] = plants.subarray(4 * i, 4 * i + 4)
      q.setFromAxisAngle(up, quirk(x, z) * Math.PI * 2)
      this.tufts.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.setScalar(SIZE * (0.35 + 0.22 * Math.sqrt(tough)))))
      this.tufts.setColorAt(i, c.lerpColors(SOFT, TOUGH, Math.min(1, Math.log(tough / 1.5) / Math.log(20))))
      this.stalks.setMatrixAt(i, m.compose(p.set(x, FLOOR, z), q, s.set(SIZE, y - FLOOR, SIZE)))
    }
    this.tufts.instanceMatrix.needsUpdate = this.stalks.instanceMatrix.needsUpdate = this.tufts.instanceColor!.needsUpdate = true
  }

  /** A mound marks each thing buried. The deeper it lies, the bigger and darker the mound. */
  private heap(buried: Float32Array): void {
    const n = this.mounds.count = Math.min(MOST_BURIED, buried.length / 3), m = new THREE.Matrix4(), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const [x, z, depth] = buried.subarray(3 * i, 3 * i + 3), s = SIZE * (0.5 + 0.18 * Math.sqrt(depth))
      this.mounds.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, FLOOR + 0.45, z))
      this.mounds.setColorAt(i, c.lerpColors(SHALLOW, DEEP, Math.min(1, Math.log(depth / 1.5) / Math.log(20))))
    }
    this.mounds.instanceMatrix.needsUpdate = this.mounds.instanceColor!.needsUpdate = true
  }

  /** Fast darters are longer and redder. */
  private shoal(darters: Float32Array): void {
    const n = this.darters.count = Math.min(MOST_DARTERS, darters.length / 7)
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), ahead = new THREE.Vector3(1, 0, 0), way = new THREE.Vector3(), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const [x, y, z, speed, a, b, d] = darters.subarray(7 * i, 7 * i + 7), t = Math.min(1, Math.max(0, (speed - 0.35) / 0.75))
      this.darters.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromUnitVectors(ahead, way.set(a, b, d).normalize()), s.set(1 + 0.8 * t, 1, 1).multiplyScalar(SIZE * (0.9 + 0.3 * t))))
      this.darters.setColorAt(i, c.lerpColors(SLOW, SWIFT, t))
    }
    this.darters.instanceMatrix.needsUpdate = this.darters.instanceColor!.needsUpdate = true
  }

  /** Colours the water by its temperature, from the warm side to the cold. */
  private tint({ water, contrast, wall }: Frame, acid: number): void {
    const at = this.water.geometry.getAttribute('position'), colour = this.water.geometry.getAttribute('color'), c = new THREE.Color()
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), cold = wall ? Math.sign(x) : Math.tanh(x / 4)
      waterColour(water - contrast / 2 * cold, c).lerp(SOUR, Math.min(0.6, acid * 20))
      colour.setXYZ(i, c.r, c.g, c.b)
    }
    colour.needsUpdate = true
  }

  private open(vents: readonly Vec3[]): void {
    this.vents = vents
    this.rocks.count = vents.length * ROCKS
    this.motes.count = vents.length * MOTES
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    vents.forEach(([x, , z], v) => {
      for (let i = 0; i < ROCKS; i++) {
        const a = i / ROCKS * 2 * Math.PI, k = quirk(x + i, z), tall = 1.2 + 1.8 * k
        q.setFromAxisAngle(up, a + k)
        this.rocks.setMatrixAt(v * ROCKS + i, m.compose(new THREE.Vector3(x + 1.5 * Math.cos(a), FLOOR + tall / 2, z + 1.5 * Math.sin(a)), q, new THREE.Vector3(1.1, tall, 1.1)))
      }
    })
    this.rocks.instanceMatrix.needsUpdate = true
    this.rise(0)
  }

  /** Motes drift up each vent, spreading and shrinking as they go. */
  private rise(now: number): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion()
    this.vents.forEach(([x, , z], v) => {
      for (let i = 0; i < MOTES; i++) {
        const k = quirk(x + i, z), t = (i / MOTES + now / 9000) % 1, a = k * 2 * Math.PI + 2 * t, r = 0.5 + 2.6 * t * k
        this.motes.setMatrixAt(v * MOTES + i, m.compose(new THREE.Vector3(x + r * Math.cos(a), Math.min(PLUME_HEIGHT, this.surface) * t, z + r * Math.sin(a)), q, new THREE.Vector3().setScalar(0.65 * (1 - t) + 0.15)))
      }
    })
    this.motes.instanceMatrix.needsUpdate = true
  }

  /** Streaks run with the current, longer and faster towards the surface. */
  private flow(now: number): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), [w, h, d] = this.size, top = Math.min(h, this.surface)
    for (let i = 0; i < this.streaks.count; i++) {
      const up = (i + 0.5) / STREAKS, speed = this.current * up, x = (quirk(i, 1) * w + speed * HASTE * now / 1000) % w
      // They fade in and out by width, so that none pops up at the edges.
      const long = (0.6 + 5 * speed) * Math.min(1, x / 4, (w - x) / 4)
      this.streaks.setMatrixAt(i, m.compose(new THREE.Vector3(x, up * top, quirk(1, i) * d), q, new THREE.Vector3(Math.max(0.01, long), 1, 1)))
    }
    this.streaks.instanceMatrix.needsUpdate = true
  }

  private sow(weed: Weed[]): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), axis = new THREE.Vector3()
    let n = 0
    for (const w of weed) {
      const stems = Math.round(STEMS_PER_AREA * Math.PI * w.r ** 2)
      for (let i = 0; i < stems && n < MOST_STEMS; i++) {
        // The golden angle spreads stems evenly over a disc.
        const r = w.r * Math.sqrt((i + 0.5) / stems), a = i * 2.39996, x = w.x + r * Math.cos(a), z = w.z + r * Math.sin(a), k = quirk(x, z)
        q.setFromAxisAngle(axis.set(Math.cos(a * 3), 0, Math.sin(a * 3)), 0.05 * k)
        this.weed.setMatrixAt(n++, m.compose(p.set(x, FLOOR, z), q, s.set(1, (this.size[1] - FLOOR) * (0.82 + 0.18 * k), 1)))
      }
    }
    this.weed.count = n
    this.weed.instanceMatrix.needsUpdate = true
  }

  private strike([x, y, z]: Vec3): void {
    this.blast.position.set(x, y, z)
    this.bolt.count = this.calm.matches ? 0 : BOLT
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3()
    const top = this.size[1] + 9, joint = (i: number) => {
      const t = i / BOLT, bend = i % BOLT ? 2.4 : 0
      return new THREE.Vector3(x + bend * (quirk(x + i, z) - 0.5), top + (y - top) * t, z + bend * (quirk(x, z + i) - 0.5))
    }
    for (let i = 0; i < BOLT; i++) {
      const a = joint(i), b = joint(i + 1), along = b.clone().sub(a), long = along.length()
      this.bolt.setMatrixAt(i, m.compose(a.add(b).multiplyScalar(0.5), q.setFromUnitVectors(up, along.normalize()), s.set(1, long * 1.05, 1)))
    }
    this.bolt.instanceMatrix.needsUpdate = true
  }

  /** Moves what rises from vents, and fades the last flash. */
  animate(now: number): void {
    if (this.vents.length && !this.calm.matches) this.rise(now)
    if (this.current && !this.calm.matches) this.flow(now)
    const t = (now - this.flashAt) / FLASH, on = t < 1
    this.blast.visible = this.bolt.visible = on
    if (!on) return
    this.blast.material.opacity = (this.calm.matches ? 0.25 : 0.55) * (1 - t) ** 2
    ;(this.bolt.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - 1.6 * t)
  }
}
