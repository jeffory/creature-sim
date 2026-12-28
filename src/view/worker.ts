import type { Upheaval } from '../sim/upheaval.ts'
import type { Vec3 } from '../sim/growth.ts'
import type { Genome } from '../sim/genome.ts'
import type { Touch } from '../sim/handling.ts'
import type { HabitatParams, Meal } from '../sim/habitat.ts'
import { initPhysics } from '../sim/swim.ts'
import type { Pass } from './families.ts'
import { type Frame, type Mode, type SavedSession, Session, type Traveller } from './session.ts'

export type ToWorker =
  /** `run` comes back with every frame, so that late frames of an earlier start can be told apart. */
  | { type: 'start'; params: HabitatParams; seed: number; mode: Mode; run: number }
  /** Takes up a saved session. If it cannot, the present one goes on. */
  | { type: 'resume'; saved: SavedSession; mode: Mode; run: number }
  /** Asks for the session as plain data. */
  | { type: 'save' }
  /** Takes out a creature, perhaps with relatives, and hands them over; and lets them in at the other side. */
  | { type: 'send'; id: number; relatives: boolean }
  | { type: 'receive'; creatures: Traveller[] }
  | { type: 'handle'; id: number; touch: Touch }
  | { type: 'mode'; mode: Mode }
  | { type: 'select'; id: number }
  /** Picks out one of a species. */
  | { type: 'find'; kind: number }
  | { type: 'change'; params: Partial<HabitatParams>; weed?: number }
  | { type: 'strike'; pos: Vec3 }
  | { type: 'feed'; pos: Vec3; meal: Meal }
  | { type: 'upheave'; kind: Upheaval }
  /** Brings back some of a species from the fossil record. */
  | { type: 'revive'; genome: Genome; species: Pass }
  /** Plays out seconds during which nobody was watching. */
  | { type: 'away'; seconds: number }
  /** Asks for the genomes of everyone again. */
  | { type: 'describe' }

const FRAME_MS = 33
/** What a worker sends, and the start it belongs to. */
export type FromWorker =
  | { type: 'frame'; run: number; frame: Frame }
  | { type: 'saved'; run: number; saved: SavedSession }
  | { type: 'sent'; run: number; creatures: Traveller[] }
  | { type: 'arrived'; run: number; id: number }
  | { type: 'resumed'; run: number; ok: boolean }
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
    case 'resume': {
      let next: Session | null = null
      try { next = Session.resume(m.saved); next.probe() } catch (e) { console.warn('Could not open a saved habitat', e); next = null }
      if (next) { session?.dispose(); session = next; session.setMode(m.mode); run = m.run }
      postMessage({ type: 'resumed', run: m.run, ok: !!next } satisfies FromWorker)
      break
    }
    case 'save': if (session) postMessage({ type: 'saved', run, saved: session.save() } satisfies FromWorker); break
    case 'send': if (session) postMessage({ type: 'sent', run, creatures: session.send(m.id, m.relatives) } satisfies FromWorker); break
    case 'receive': if (session) postMessage({ type: 'arrived', run, id: session.receive(m.creatures) } satisfies FromWorker); break
    case 'revive': if (session) postMessage({ type: 'arrived', run, id: session.revive(m.genome, m.species) } satisfies FromWorker); break
    case 'away': session?.playOut(m.seconds); break
    case 'handle': session?.handle(m.id, m.touch); break
    case 'mode': session?.setMode(m.mode); break
    case 'select': session?.select(m.id); break
    case 'find': session?.selectKind(m.kind); break
    case 'change': session?.change(m.params, m.weed); break
    case 'describe': session?.describe(); break
    case 'upheave': session?.upheave(m.kind); break
    case 'strike': session?.strike(m.pos); break
    case 'feed': session?.feed(m.pos, m.meal)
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
    postMessage({ type: 'frame', run, frame: f } satisfies FromWorker, { transfer: [f.cells.buffer, f.hues.buffer, f.bodies.buffer, f.owners.buffer, f.kin.buffer, f.food.buffer, f.plants.buffer, f.buried.buffer, f.darters.buffer] })
  }
  last = now
  setTimeout(loop, Math.max(0, FRAME_MS - (performance.now() - now)))
}
loop()
