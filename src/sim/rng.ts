/** Seeded random source. All randomness in the simulation comes from one of these. */
export class Rng {
  private s: number
  constructor(seed: number) {
    this.s = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0
  }
  /** Where the sequence has got to; setting it takes up the sequence from there. */
  get state(): number { return this.s }
  set state(s: number) { this.s = s >>> 0 }
  /** Uniform in [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range(lo: number, hi: number): number { return lo + (hi - lo) * this.next() }
  int(n: number): number { return Math.floor(this.next() * n) }
  chance(p: number): boolean { return this.next() < p }
  pick<T>(xs: readonly T[]): T { return xs[this.int(xs.length)] }
  gauss(): number {
    return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next())
  }
  poisson(mean: number): number {
    const limit = Math.exp(-mean)
    let n = 0
    for (let p = this.next(); p > limit; p *= this.next()) n++
    return n
  }
}
