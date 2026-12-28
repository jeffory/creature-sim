export type Tissue = 'core' | 'flesh' | 'muscle' | 'flagellum' | 'mouth' | 'insulation' | 'leaf' | 'armour' | 'spike' | 'eye'

export interface TissueInfo {
  /** Energy spent per second to keep one cell alive. */
  upkeep: number
  /** Energy spent to grow one cell. */
  build: number
  /** Energy one cell can store. */
  store: number
  mass: number
}

/** The authored trade-offs. Adaptation must come from these, never from rules about pressures. */
export const TISSUES: Record<Tissue, TissueInfo> = {
  core: { upkeep: 0.2, build: 4, store: 40, mass: 1 },
  flesh: { upkeep: 0.012, build: 1.5, store: 25, mass: 1 },
  muscle: { upkeep: 0.03, build: 2.5, store: 2, mass: 1 },
  flagellum: { upkeep: 0.03, build: 2.5, store: 0, mass: 0.6 },
  mouth: { upkeep: 0.03, build: 2.5, store: 0, mass: 1 },
  insulation: { upkeep: 0.008, build: 1.5, store: 3, mass: 0.7 },
  leaf: { upkeep: 0.015, build: 2, store: 3, mass: 0.7 },
  armour: { upkeep: 0.008, build: 3, store: 0, mass: 1.6 },
  spike: { upkeep: 0.012, build: 3, store: 0, mass: 0.8 },
  eye: { upkeep: 0.04, build: 3, store: 0, mass: 0.8 },
}

/** Tissues a gene may specify. A creature has exactly one core cell. */
export const GROWABLE: readonly Tissue[] = ['flesh', 'muscle', 'flagellum', 'mouth', 'insulation', 'leaf', 'armour', 'spike', 'eye']
