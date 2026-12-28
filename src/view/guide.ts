import type { Genome } from '../sim/genome.ts'
import type { Living } from './chronicle.ts'
import { DISCOVERIES } from './discoveries.ts'
import type { SavedFamilies } from './families.ts'

/** Where and when something was first seen. */
export interface Seen { scenario: string; time: number }
/** A species as the fossil record keeps it. Times are of the habitat it lived in. */
export interface Fossil { uid: string; name: string; hue: number; genome: Genome; cells: number; living: Living; most: number; scenario: string; from: number; until: number }

/** Seconds a species must last to leave a fossil, and how many are kept. */
const LASTING = 900
export const MOST_FOSSILS = 60

/** What the player has seen in every habitat so far. Outlives restarts and extinctions. */
export class Guide {
  readonly seen = new Map<string, Seen>()
  fossils: Fossil[] = []

  /** Takes in what a habitat has done. Returns the names of discoveries nobody had made before. */
  note(found: readonly [string, number][], scenario: string): string[] {
    const fresh: string[] = []
    for (const [id, time] of found) {
      const d = DISCOVERIES.find(d => d.id === id)
      if (!d || this.seen.has(id)) continue
      this.seen.set(id, { scenario, time })
      fresh.push(d.name)
    }
    return fresh
  }

  /** Takes in the species of a habitat. Returns whether the record changed. */
  dig(families: SavedFamilies | undefined, scenario: string, now: number): boolean {
    let changed = false
    for (const s of families?.species ?? []) {
      const until = s.gone ?? now, old = this.fossils.find(f => f.uid === s.uid)
      if (!s.specimen || until - s.at < LASTING) continue
      // One sent across lives on elsewhere; its record stays with where it lasted longest.
      if (old && old.until - old.from >= until - s.at) continue
      const f: Fossil = { uid: s.uid, name: s.name, hue: s.hue, genome: s.specimen, cells: s.cells, living: s.living, most: s.most ?? s.alive, scenario, from: s.at, until }
      if (old) this.fossils[this.fossils.indexOf(old)] = f; else this.fossils.unshift(f)
      changed = true
    }
    // The shortest-lived make way.
    while (this.fossils.length > MOST_FOSSILS) {
      const brief = this.fossils.reduce((a, b) => (b.until - b.from < a.until - a.from ? b : a))
      this.fossils = this.fossils.filter(f => f !== brief)
    }
    return changed
  }

  save(): string { return JSON.stringify({ seen: [...this.seen], fossils: this.fossils }) }
  /** Reads what `save` made, or starts afresh from anything else. */
  static read(text: string | null): Guide {
    const g = new Guide()
    try {
      const { seen, fossils } = JSON.parse(text ?? '{}')
      for (const [id, at] of seen ?? []) if (typeof id === 'string' && Number.isFinite(at?.time)) g.seen.set(id, at)
      g.fossils = (fossils ?? []).filter((f: Fossil) => f?.uid && f.name && Array.isArray(f.genome?.genes)).slice(0, MOST_FOSSILS)
    } catch { /* Damaged, so it starts afresh. */ }
    return g
  }
}
