import type { Upheaval } from '../sim/upheaval.ts'
import type { Vec3 } from '../sim/growth.ts'
import type { HabitatParams } from '../sim/habitat.ts'
import { initPhysics } from '../sim/swim.ts'
import { type Frame, type Mode, Session } from './session.ts'

export type ToWorker =
  /** `run` comes back with every frame, so that late frames of an earlier start can be told apart. */
  | { type: 'start'; params: HabitatParams; seed: number; mode: Mode; run: number }
  | { type: 'mode'; mode: Mode }
  | { type: 'select'; id: number }
  | { type: 'change'; params: Partial<HabitatParams>; weed?: number }
  | { type: 'strike'; pos: Vec3 }
  | { type: 'upheave'; kind: Upheaval }

const FRAME_MS = 33
/** A frame and the start it belongs to. */
export interface FromWorker { run: number; frame: Frame }
let session: Session | null = null, run = 0
const waiting: ToWorker[] = []

function handle(m: ToWorker): void {
  switch (m.type) {
    case 'start':
      session?.dispose()
      session = new Session(m.params, m.seed)
      session.setMode(m.mode)
      run = m.run
      break
    case 'mode': session?.setMode(m.mode); break
    case 'select': session?.select(m.id); break
    case 'change': session?.change(m.params, m.weed); break
    case 'upheave': session?.upheave(m.kind); break
    case 'strike': session?.strike(m.pos)
  }
}

let ready = false
self.onmessage = (e: MessageEvent<ToWorker>) => { if (ready) handle(e.data); else waiting.push(e.data) }

await initPhysics()
ready = true
waiting.forEach(handle)

let last = performance.now()
function loop(): void {
  const now = performance.now()
  if (session) {
    session.tick(now - last)
    const f = session.frame()
    postMessage({ run, frame: f } satisfies FromWorker, { transfer: [f.cells.buffer, f.owners.buffer, f.food.buffer, f.plants.buffer, f.darters.buffer] })
  }
  last = now
  setTimeout(loop, Math.max(0, FRAME_MS - (performance.now() - now)))
}
loop()
