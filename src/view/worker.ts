import type { HabitatParams } from '../sim/habitat.ts'
import { initPhysics } from '../sim/swim.ts'
import { type Mode, Session } from './session.ts'

export type ToWorker =
  | { type: 'start'; params: HabitatParams; seed: number }
  | { type: 'mode'; mode: Mode }
  | { type: 'select'; id: number }

const FRAME_MS = 33
let session: Session | null = null
const waiting: ToWorker[] = []

function handle(m: ToWorker): void {
  if (m.type === 'start') session = new Session(m.params, m.seed)
  else if (m.type === 'mode') session?.setMode(m.mode)
  else session?.select(m.id)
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
    postMessage(f, { transfer: [f.cells.buffer, f.owners.buffer, f.food.buffer] })
  }
  last = now
  setTimeout(loop, Math.max(0, FRAME_MS - (performance.now() - now)))
}
loop()
