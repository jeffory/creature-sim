import RAPIER from '@dimforge/rapier3d-compat'
import { DIRS, type Vec3 } from './growth.ts'
import type { PartPhysique, Physique } from './physique.ts'

export const DT = 1 / 60

/** Water. Pressure drag acts on leading faces, skin drag on all of them. */
const PRESSURE = 2, SKIN = 0.01
/** Turning resistance within a face, beyond what its centre feels: the share of PRESSURE that faces meet head-on. */
const SPIN = 0.25
/** Every core cell can push itself along weakly and turn its body. */
const CORE_PUSH = 2, CORE_SPEED = 2.5, CORE_TURN = 3, CORE_SPIN = 3
const FLAGELLUM_PUSH = 4, FLAGELLUM_SPEED = 5
const MUSCLE_TORQUE = 15, MUSCLE_STIFFNESS = 45, MUSCLE_DAMPING = 1.5
/** Share of braking energy that tendons store for the next stroke. */
const TENDON = 0.8
/** A joint without muscle is a weak spring. */
const LIMP_STIFFNESS = 1, LIMP_DAMPING = 0.15
/** Bodies faster than this have broken the solver. */
const MAX_SPEED = 40

export async function initPhysics(): Promise<void> {
  // Rapier's own loader triggers a deprecation notice; it is not ours to act on.
  const warn = console.warn
  console.warn = () => {}
  try { await RAPIER.init() } finally { console.warn = warn }
}

export type World = RAPIER.World

export function newWorld(): World {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  world.timestep = DT
  return world
}

type Q = { x: number; y: number; z: number; w: number }
export type Pose = { pos: Vec3; rot: Q }

function rotate(q: Q, v: Vec3, inverse: boolean, out: Vec3): Vec3 {
  const s = inverse ? -1 : 1, x = q.x * s, y = q.y * s, z = q.z * s, w = q.w
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0])
  const a = v[0] + w * tx + y * tz - z * ty, b = v[1] + w * ty + z * tx - x * tz, c = v[2] + w * tz + x * ty - y * tx
  out[0] = a; out[1] = b; out[2] = c
  return out
}

/** Moving state of one part, in the part's own frame unless noted. */
interface PartState {
  q: Q; v: Vec3; w: Vec3
  /** Accumulated impulse and torque impulse for this step. */
  f: Vec3; t: Vec3
}

const vec = (v: Vec3) => ({ x: v[0], y: v[1], z: v[2] })
const tmpV = { x: 0, y: 0, z: 0 }

/** A creature's body moving through water: articulated parts, drag, thrust and muscle. */
export class Swimmer {
  readonly body: Physique
  /** Mechanical work done by the creature so far. */
  work = 0
  /** The share of `work` done by muscle; the rest is thrust from the core and flagella. */
  muscleWork = 0
  private world: World
  private auditedMotion = 0
  private auditedWork = 0
  private parts: RAPIER.RigidBody[]
  private state: PartState[]
  private strength: number[]
  /** Highest joint stiffness that stays numerically stable. */
  private limit: number[]
  private lastTorque: number[]
  private lastRate: number[]

  constructor(world: World, body: Physique, pos: Vec3, rot: Q = { x: 0, y: 0, z: 0, w: 1 }) {
    this.world = world
    this.body = body
    this.parts = body.parts.map(p => world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(...pos).setRotation(rot).setCanSleep(false)
        .setAdditionalMassProperties(p.mass, vec(p.com), vec(p.inertia), { x: 0, y: 0, z: 0, w: 1 })))
    const joints = body.parts.map((_, i) => body.parts.filter(p => p.parent === i).length + (body.parts[i].parent >= 0 ? 1 : 0))
    this.strength = body.parts.map((p, i) =>
      p.parent < 0 ? 0 : p.muscle / joints[i] + body.parts[p.parent].muscle / joints[p.parent])
    this.lastTorque = body.parts.map(() => 0)
    this.lastRate = body.parts.map(() => 0)
    this.limit = body.parts.map(p => {
      if (p.parent < 0) return 0
      const least = (b: PartPhysique) => Math.min(...b.inertia)
      return 0.1 * Math.min(least(p), least(body.parts[p.parent])) / (DT * DT)
    })
    body.parts.forEach((p, i) => {
      if (p.parent < 0) return
      world.createImpulseJoint(
        RAPIER.JointData.revolute(vec(p.anchor), vec(p.anchor), vec(p.axis)), this.parts[p.parent], this.parts[i], true)
    })
    this.state = body.parts.map(() => ({ q: { ...rot }, v: [0, 0, 0], w: [0, 0, 0], f: [0, 0, 0], t: [0, 0, 0] }))
    this.read()
  }

  private read(): void {
    this.parts.forEach((b, i) => {
      const s = this.state[i]
      b.rotation(s.q)
      b.linvel(tmpV); s.v[0] = tmpV.x; s.v[1] = tmpV.y; s.v[2] = tmpV.z
      rotate(s.q, s.v, true, s.v)
      b.angvel(tmpV); s.w[0] = tmpV.x; s.w[1] = tmpV.y; s.w[2] = tmpV.z
      rotate(s.q, s.w, true, s.w)
    })
  }

  /**
   * Applies one step of water and effort; call before each world step.
   * `want` is the unit direction the creature wants to go, `drive` its effort from 0 to 1.
   */
  act(want: Vec3, drive: number, time: number): void {
    this.read()
    const { state, body } = this
    for (let i = 0; i < state.length; i++) {
      const s = state[i], p = body.parts[i]
      s.f.fill(0); s.t.fill(0)
      this.drag(s, p)
      if (drive > 0) {
        const local = rotate(s.q, want, true, [0, 0, 0])
        for (const g of p.thrusts) {
          const aim = g.push[0] * local[0] + g.push[1] * local[1] + g.push[2] * local[2]
          if (aim > 0) this.push(s, g.push, g.centre, FLAGELLUM_PUSH * g.amount * aim * drive, FLAGELLUM_SPEED)
        }
        if (i === 0) this.coreEffort(s, p, local, drive)
      }
      if (p.parent >= 0) this.flex(i, drive, time)
    }
    for (let i = 0; i < state.length; i++) {
      const s = state[i], b = this.parts[i]
      b.resetForces(false); b.resetTorques(false)
      rotate(s.q, s.f, false, s.f); tmpV.x = s.f[0] / DT; tmpV.y = s.f[1] / DT; tmpV.z = s.f[2] / DT
      b.addForce(tmpV, false)
      rotate(s.q, s.t, false, s.t); tmpV.x = s.t[0] / DT; tmpV.y = s.t[1] / DT; tmpV.z = s.t[2] / DT
      b.addTorque(tmpV, false)
    }
  }

  private drag(s: PartState, p: PartPhysique): void {
    const { v, w, f, t } = s
    let area = 0
    for (const g of p.faces) {
      area += g.area
      const n = DIRS[g.dir], r = g.centre, k = g.dir >> 1, sign = n[k]
      const a = (k + 1) % 3, b = (k + 2) % 3
      const vn = sign * (v[k] + w[a] * r[b] - w[b] * r[a])
      if (vn <= 0) continue
      // Never take more than a quarter of the approach speed in one step, so drag cannot add motion.
      const give = 1 / p.mass + r[b] ** 2 / p.inertia[a] + r[a] ** 2 / p.inertia[b]
      const j = -sign * Math.min(PRESSURE * g.area * vn * vn * DT, 0.25 * vn / give)
      f[k] += j
      t[a] += r[b] * j
      t[b] -= r[a] * j
    }
    const speed = Math.hypot(w[0], w[1], w[2]), slow = Math.min(SKIN * area * DT, 0.25 * p.mass)
    for (let k = 0; k < 3; k++) {
      f[k] -= slow * v[k]
      t[k] -= w[k] * Math.min(SPIN * p.spread * (0.3 + speed) * DT, 0.25 * p.inertia[k])
    }
  }

  /** Pushes along a local direction, fading to nothing as the water it pushes on is outrun. */
  private push(s: PartState, dir: Vec3, r: Vec3, force: number, fade: number): void {
    const { v, w } = s
    const along = dir[0] * (v[0] + w[1] * r[2] - w[2] * r[1]) + dir[1] * (v[1] + w[2] * r[0] - w[0] * r[2])
      + dir[2] * (v[2] + w[0] * r[1] - w[1] * r[0])
    const j = force * Math.min(1, Math.max(0, 1 - along / fade)) * DT
    for (let k = 0; k < 3; k++) {
      const a = (k + 1) % 3, b = (k + 2) % 3
      s.f[k] += dir[k] * j
      s.t[k] += (r[a] * dir[b] - r[b] * dir[a]) * j
    }
    this.work += j * fade
  }

  private coreEffort(s: PartState, p: PartPhysique, want: Vec3, drive: number): void {
    this.push(s, want, [-p.com[0], -p.com[1], -p.com[2]], CORE_PUSH * drive, CORE_SPEED)
    // Turn the front of the body, +x, towards where it wants to go. Facing backwards, turn either way.
    let ty = -want[2], tz = want[1]
    if (want[0] < -0.99) ty = 1
    const size = Math.hypot(ty, tz)
    if (size < 1e-6) return
    const wanted = want[0] < 0 ? 1 : Math.min(1, size * 2)
    ty /= size; tz /= size
    const rate = s.w[1] * ty + s.w[2] * tz
    const j = CORE_TURN * drive * wanted * Math.min(1, Math.max(0, 1 - rate / CORE_SPIN)) * DT
    s.t[1] += ty * j; s.t[2] += tz * j
    this.work += j * CORE_SPIN
  }

  private hinge(i: number): { angle: number; rate: number } {
    const p = this.body.parts[i], a = this.state[p.parent], b = this.state[i], [x, y, z] = p.axis
    const qa = a.q, qb = b.q
    // Relative rotation conj(qa) * qb, projected on the hinge axis.
    const w = qa.w * qb.w + qa.x * qb.x + qa.y * qb.y + qa.z * qb.z
    const rx = qa.w * qb.x - qa.x * qb.w - qa.y * qb.z + qa.z * qb.y
    const ry = qa.w * qb.y + qa.x * qb.z - qa.y * qb.w - qa.z * qb.x
    const rz = qa.w * qb.z - qa.x * qb.y + qa.y * qb.x - qa.z * qb.w
    let angle = 2 * Math.atan2(rx * x + ry * y + rz * z, w)
    if (angle > Math.PI) angle -= 2 * Math.PI
    else if (angle < -Math.PI) angle += 2 * Math.PI
    // The hinge axis is the same in both frames.
    const rate = (b.w[0] - a.w[0]) * x + (b.w[1] - a.w[1]) * y + (b.w[2] - a.w[2]) * z
    return { angle, rate }
  }

  private flex(i: number, drive: number, time: number): void {
    const p = this.body.parts[i], a = this.state[p.parent], b = this.state[i]
    const { angle, rate } = this.hinge(i)
    const strength = this.strength[i] * drive
    this.chargeMuscle(i, rate)
    let torque: number
    if (strength > 0 && p.joint) {
      const target = p.joint.amp * Math.sin(2 * Math.PI * p.joint.freq * time + p.phase)
      const k = Math.min(MUSCLE_STIFFNESS * strength, this.limit[i])
      const d = Math.min(MUSCLE_DAMPING * strength, 0.2 * this.limit[i] * DT)
      const most = MUSCLE_TORQUE * strength
      torque = Math.min(most, Math.max(-most, k * (target - angle) - d * rate))
      this.lastTorque[i] = torque
    } else {
      // Relaxed muscle goes slack: if it sprang back, its release would be motion nobody paid for.
      const spring = this.strength[i] > 0 ? 0 : Math.min(LIMP_STIFFNESS, this.limit[i])
      torque = -spring * angle - LIMP_DAMPING * rate
    }
    for (let k = 0; k < 3; k++) {
      const j = p.axis[k] * torque * DT
      b.t[k] += j
      a.t[k] -= j
    }
  }

  /** Pays for the last step's stroke, using the joint's average speed while the torque acted. */
  private chargeMuscle(i: number, rate: number): void {
    const torque = this.lastTorque[i], power = torque * (rate + this.lastRate[i]) / 2
    // Holding still costs a little; braking returns less than it absorbs.
    const work = ((power > 0 ? power : TENDON * power) + 0.02 * Math.abs(torque)) * DT
    this.work += work
    this.muscleWork += work
    this.lastTorque[i] = 0
    this.lastRate[i] = rate
  }

  /** Energy of motion, including what limp joints have stored by bending. */
  motion(): number {
    this.read()
    for (let i = 1; i < this.parts.length; i++) this.chargeMuscle(i, this.hinge(i).rate)
    return this.state.reduce((sum, s, i) => {
      const p = this.body.parts[i]
      let e = 0.5 * p.mass * (s.v[0] ** 2 + s.v[1] ** 2 + s.v[2] ** 2)
      for (let k = 0; k < 3; k++) e += 0.5 * p.inertia[k] * s.w[k] ** 2
      if (p.parent >= 0 && this.strength[i] === 0) e += 0.5 * LIMP_STIFFNESS * this.hinge(i).angle ** 2
      return sum + e
    }, 0)
  }

  /** Position of the core. */
  position(): Vec3 { const t = this.parts[0].translation(); return [t.x, t.y, t.z] }

  /** World position of a point given in body coordinates on some part. */
  point(part: number, local: Vec3, out: Vec3 = [0, 0, 0]): Vec3 {
    const b = this.parts[part]
    b.rotation(this.state[part].q); b.translation(tmpV)
    rotate(this.state[part].q, local, false, out)
    out[0] += tmpV.x; out[1] += tmpV.y; out[2] += tmpV.z
    return out
  }

  poses(): Pose[] {
    return this.parts.map(b => { const t = b.translation(), q = b.rotation(); return { pos: [t.x, t.y, t.z], rot: { x: q.x, y: q.y, z: q.z, w: q.w } } })
  }

  stable(): boolean {
    return this.parts.every(b => { const v = b.linvel(), s = Math.hypot(v.x, v.y, v.z); return s < MAX_SPEED && Number.isFinite(s) })
  }

  /**
   * Whether the body has gained no more motion since the last audit than it worked for. Rare bodies,
   * mostly with many limbs on one part, defeat the joint solver; evolution must never profit from them.
   */
  audit(): boolean {
    const motion = this.motion(), paid = this.work - this.auditedWork
    const honest = motion - this.auditedMotion <= paid * 1.05 + 0.5
    this.auditedMotion = motion
    this.auditedWork = this.work
    return honest && this.stable()
  }

  /** Shifts the whole body, keeping its motion. */
  shift(by: Vec3): void {
    for (const b of this.parts) { const t = b.translation(); b.setTranslation({ x: t.x + by[0], y: t.y + by[1], z: t.z + by[2] }, false) }
  }

  remove(): void { for (const b of this.parts) this.world.removeRigidBody(b) }
}
