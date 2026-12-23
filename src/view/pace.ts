/** Fine voxels to the side of a cell, and as few as still show the shapes, for when the page cannot keep up. */
export const FINE = 5, COARSE = 3
/** Fewer pictures a second than this for this many milliseconds is too slow. */
const FLOOR = 45, SPELL = 3000
/** A gap this long means that nothing was being judged, such as a hidden page, rather than a slow one. */
const AWAY = 500
/** Less detail must draw at least this many times as fast to be worth it, judged after this many spells. */
const WORTH = 1.15, TRIAL = 2
/** Spells to wait before trying the other detail again. It doubles each time, so that any computer soon settles. */
const PATIENCE = 4

/** Watches how steadily the page draws, and settles how finely creatures are drawn. */
export class Pace {
  private detail = FINE
  private last = -Infinity
  private since = 0
  private drawn = 0
  /** Spells since detail was dropped, and how many of the latest went well. */
  private spent = 0
  private good = 0
  /** Pictures a second when detail was dropped. */
  private before = 0
  /** Spells for which slowness is put up with, because less detail did not help. */
  private hold = 0
  private patience = PATIENCE

  /** Call with the time of every drawing that shows looks. Returns the detail to draw with. */
  beat(now: number): number {
    const gap = now - this.last
    this.last = now
    if (gap > AWAY) { this.since = now; this.drawn = 0; return this.detail }
    this.drawn++
    if (now - this.since < SPELL) return this.detail
    const rate = 1000 * this.drawn / (now - this.since), slow = rate < FLOOR
    this.since = now
    this.drawn = 0
    if (this.detail === FINE) {
      if (this.hold > 0) this.hold--
      else if (slow) { this.detail = COARSE; this.before = rate; this.spent = this.good = 0 }
      return this.detail
    }
    this.spent++
    this.good = slow ? 0 : this.good + 1
    // Some screens never show more, however little there is to draw.
    const useless = slow && this.spent === TRIAL && rate < WORTH * this.before
    if (useless || this.good >= this.patience) {
      this.detail = FINE
      this.hold = useless ? this.patience : 0
      this.patience *= 2
    }
    return this.detail
  }
}
