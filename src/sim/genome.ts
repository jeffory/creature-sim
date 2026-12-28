import { grow } from './growth.ts'
import type { Rng } from './rng.ts'
import { GROWABLE, type Tissue } from './tissue.ts'

export interface JointGene {
  /** Which of the two axes across the direction of growth the joint hinges on. */
  axis: number
  /** Strokes per second. */
  freq: number
  /** Swing in radians. */
  amp: number
  /** Timing offset in radians, multiplied along a repeated chain so that waves can travel. */
  phase: number
}

/** One growth rule: extend a box of tissue from a parent, optionally repeated, mirrored or jointed. */
export interface Gene {
  /** Index of the gene this grows from, plus one; 0 is the core cell. Always at most this gene's own index. */
  parent: number
  /** Index into DIRS. */
  dir: number
  size: [number, number, number]
  tissue: Tissue
  repeat: number
  mirror: boolean
  /** Sideways offset from the middle of the parent's face. */
  shift: [number, number]
  joint: JointGene | null
}

export interface Genome {
  genes: Gene[]
  instincts: {
    /** How strongly the creature is drawn to food. */
    food: number
    /** How strongly it is drawn to water of a comfortable temperature. */
    comfort: number
    /** How strongly it is drawn to creatures small enough to swallow. */
    hunt: number
    /** How strongly it is driven from creatures big enough to swallow it. */
    flee: number
    /** From 0 to 1, how much it spares creatures that smell like relatives. */
    restraint: number
    /** How strongly it is drawn up towards light. */
    light: number
    /** How strongly it swims against a current. */
    upstream: number
    /** From 0 to 1, how willingly it leaves the water: the share of its moisture it will spend before turning back. */
    ashore: number
  }
  /** A neutral mark that drifts at every birth, by which relatives recognise each other. */
  scent: [number, number, number]
  /** From 0 to 1, how wide the mouth opens. Wide mouths swallow bigger prey but let drifting food slip away. */
  gape: number
  /** The body temperature it burns energy to keep up, where cold blood is possible. */
  warmth: number
  /** How many cells offspring are born with, if their bodies have that many. The parent pays for them. */
  hatch: number
  /** Energy given to each offspring. */
  invest: number
}

const MAX_GENES = 24
const MAX_SIDE = 4
const SCENT_DRIFT = 0.05
/** Changes to behaviour per change to the body. */
const BEHAVIOUR = 0.8

export function ancestor(): Genome {
  return { genes: [], instincts: { food: 1, comfort: 0.2, hunt: 0, flee: 0.3, restraint: 0.5, light: 0, upstream: 0, ashore: 0 }, scent: [0, 0, 0], gape: 0, warmth: 30, hatch: 1, invest: 12 }
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

function randomJoint(rng: Rng): JointGene {
  return { axis: rng.int(2), freq: rng.range(0.4, 2.5), amp: rng.range(0.2, 1), phase: rng.range(-Math.PI, Math.PI) }
}

function randomGene(rng: Rng, genes: number): Gene {
  return {
    parent: rng.int(genes + 1),
    dir: rng.int(6),
    size: [1 + rng.int(2), 1 + rng.int(2), 1 + rng.int(2)],
    tissue: rng.pick(GROWABLE),
    repeat: 1,
    mirror: rng.chance(0.3),
    shift: [0, 0],
    joint: rng.chance(0.3) ? randomJoint(rng) : null,
  }
}

function removeGene(genes: Gene[], i: number): void {
  const gone = genes[i]
  genes.splice(i, 1)
  for (const g of genes) {
    if (g.parent === i + 1) g.parent = gone.parent
    else if (g.parent > i + 1) g.parent--
  }
}

function tweakGene(g: Gene, i: number, rng: Rng): void {
  const step = () => (rng.chance(0.5) ? 1 : -1)
  switch (rng.int(9)) {
    case 0: { const k = rng.int(3); g.size[k] = clamp(g.size[k] + step(), 1, MAX_SIDE); break }
    case 1: { const k = rng.int(3); g.size[k] = clamp(g.size[k] + step(), 1, MAX_SIDE); break }
    case 2: g.repeat = clamp(g.repeat + step(), 1, 4); break
    case 3: g.tissue = rng.pick(GROWABLE); break
    case 4: g.dir = rng.int(6); break
    case 5: { const k = rng.int(2); g.shift[k] = clamp(g.shift[k] + step(), -2, 2); break }
    case 6: g.mirror = !g.mirror; break
    case 7: g.joint = g.joint ? null : randomJoint(rng); break
    case 8:
      if (g.joint) {
        g.joint.freq = clamp(g.joint.freq * Math.exp(0.25 * rng.gauss()), 0.1, 4)
        g.joint.amp = clamp(g.joint.amp + 0.15 * rng.gauss(), 0, 1.3)
        g.joint.phase += 0.5 * rng.gauss()
        if (rng.chance(0.1)) g.joint.axis = 1 - g.joint.axis
      } else g.parent = rng.int(i + 1)
  }
}

/**
 * Drops genes that grow nothing because their space is taken. Left alone they pile up, new genes attach
 * to them and also grow nothing, and the lineage loses its ability to change.
 */
export function prune(g: Genome): Genome {
  const { expressed } = grow(g), genes = structuredClone(g.genes)
  // From the end, so that a dead gene's children, which are dead too, go first.
  for (let i = genes.length - 1; i >= 0; i--) if (!expressed[i]) removeGene(genes, i)
  return { ...g, genes }
}

/** A mutated copy. Mutations are blind: nothing here may depend on the habitat (ADR 0002). */
export function mutate(parent: Genome, rng: Rng, rate: number): Genome {
  const g = structuredClone(parent)
  g.scent = g.scent.map(s => s + SCENT_DRIFT * rng.gauss()) as Genome['scent']
  // Behaviour changes more readily than bodies, and in either direction.
  for (let n = rng.poisson(BEHAVIOUR * rate); n > 0; n--) {
    const k = rng.pick(['food', 'comfort', 'hunt', 'flee', 'restraint', 'light', 'upstream', 'ashore', 'gape', 'warmth'] as const)
    if (k === 'gape') g.gape = clamp(g.gape + 0.2 * rng.gauss(), 0, 1)
    else if (k === 'warmth') g.warmth = clamp(g.warmth + 4 * rng.gauss(), 10, 40)
    else g.instincts[k] = clamp(g.instincts[k] + 0.4 * rng.gauss(), 0, k === 'restraint' || k === 'ashore' ? 1 : 3)
  }
  for (let n = rng.poisson(rate); n > 0; n--) {
    const roll = rng.next()
    if (roll < 0.12) {
      if (rng.chance(0.5)) g.invest = clamp(g.invest * Math.exp(0.2 * rng.gauss()), 4, 200)
      else g.hatch = clamp(g.hatch + (rng.chance(0.5) ? 1 : -1) * Math.ceil(0.25 * g.hatch), 1, 200)
    } else if (roll < 0.36 || g.genes.length === 0) {
      if (g.genes.length < MAX_GENES) g.genes.push(randomGene(rng, g.genes.length))
    } else if (roll < 0.5) {
      removeGene(g.genes, rng.int(g.genes.length))
    } else if (roll < 0.57) {
      if (g.genes.length < MAX_GENES) {
        const copy = structuredClone(rng.pick(g.genes))
        copy.dir = rng.int(6)
        g.genes.push(copy)
      }
    } else {
      const i = rng.int(g.genes.length)
      tweakGene(g.genes[i], i, rng)
    }
  }
  return prune(g)
}
