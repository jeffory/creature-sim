import { TANK } from '../sim/habitat.ts'
import { SCENARIOS } from './scenarios.ts'
import type { SavedSession } from './session.ts'

/** A tank as it is kept: its settings as the page knows them, and the session itself. */
export interface Kept { kind: 'sim-engine habitat'; scenario: string; seed: number; weed: number; changed: boolean; session: SavedSession; /** When it was kept, and whether time was passing. */ at?: number; running?: boolean }
const KIND = 'sim-engine habitat'

export const keep = (t: { scenario: { id: string }; seed: number; weed: number; changed: boolean }, session: SavedSession, running = false): Kept =>
  ({ kind: KIND, at: Date.now(), running, scenario: t.scenario.id, seed: t.seed, weed: t.weed, changed: t.changed, session })

/** Reads what `keep` made, or returns null if it is anything else. */
export function readKept(text: string | null): Kept | null {
  try {
    const k = JSON.parse(text ?? 'null')
    if (k?.kind !== KIND || !k.session?.habitat?.params || !Number.isFinite(k.seed) || !Number.isFinite(k.weed)) return null
    // Every tank on the page is the same size.
    if (String(k.session.habitat.params.size) !== String(TANK.size)) return null
    return SCENARIOS.some(s => s.id === k.scenario) ? k : null
  } catch { return null }
}

/** The least time away worth playing out, and the most that is, in seconds. */
const SHORTEST = 300, LONGEST = 8 * 3600
/** Seconds to play out for a tank that was running when the page was closed. */
export function timeAway(k: Kept, now = Date.now()): number {
  const gone = (now - (k.at ?? now)) / 1000
  return k.running && k.session.habitat.creatures.length && gone >= SHORTEST ? Math.min(LONGEST, Math.round(gone)) : 0
}

/** Whether a kept tank is the one an address asks for. An address that asks for nothing takes whatever there is. */
export const matches = (k: Kept, scenario: string | null, seed: string | null): boolean =>
  (!scenario || scenario === k.scenario) && (!seed || Number(seed) === k.seed)
