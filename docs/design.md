# Design

Agreed 2026-12-22. Terms are defined in [GLOSSARY.md](../GLOSSARY.md); numbers marked *(initial)* are starting points to tune.

## Purpose

A browser evolution sandbox and idle game. The player starts with one single-cell creature in water and shapes its habitat; its descendants adapt through real mutation and survival. It is a personal project first, built so it could become a polished free web game. It is not a commercial product.

**Core loop:** set a pressure, watch the first struggle live, fast-forward, read what changed and why, make a discovery that unlocks a new pressure.

## Evolution

- Populations evolve; individual creatures do not.
- We author tissues and their trade-offs. Adaptations are never scripted ([ADR 0002](adr/0002-never-script-adaptations.md)).
- Reproduction is asexual: a creature with enough stored energy produces a mutated copy. Mating may later become an evolvable trait.
- Species are detected from genome similarity and named. They enforce nothing.

## Bodies

- Every voxel is a functional cell, so form and function are the same thing.
- Genomes are growth rules (extend, repeat, mirror), not lists of voxels. Every creature grows from its core cell.
- A voxel has one abstract size at every stage of evolution. Bodies cap at about 200 cells *(initial)*.
- Bodies are rigid groups of voxels connected by muscle-driven joints. Physics cost follows the number of parts, not voxels.

| Tissue | Benefit | Drawback |
|---|---|---|
| Core | Keeps the creature alive | Fatal if lost |
| Flesh | Stores energy | Heavy and edible |
| Muscle | Drives joints | Costly to use |
| Flagellum | Pushes through water | Useless on land |
| Mouth | Eats | Vulnerable opening |
| Eye | Senses at a distance | Costly and fragile |
| Armour | Resists damage | Heavy |
| Spike | Damages others | Costly to grow |
| Insulation | Slows heat transfer | Causes overheating |
| Photosynthetic | Makes energy from light | Weak, needs surface area |

## Behaviour

- Instincts of evolving strength choose where a creature goes, limited by what its body can sense.
- Each joint's inherited rhythm determines how it moves. Life starts in water, where a flagellum gives a single cell useful movement.
- Temperament (boldness, aggression, sociability) is inherited.
- Creatures briefly remember handling but do not pass the memory on.

## Simulation

- Live time uses full physics. Fast-forward and time away use abilities measured in trials ([ADR 0001](adr/0001-two-speed-simulation.md)).
- Exploits that create free energy or unstable bodies are bugs: cap muscle force and speed, charge energy for work done, remove unstable bodies. Odd but honest solutions are welcome.
- Results repeat on the same machine through seeded randomness. Matching across machines is not a goal.

## Habitat

- A voxel diorama, 64×64 and 32 high *(initial)*, that the player can orbit.
- Sand falls and piles, water flows and fills hollows, and heat spreads between neighbours. There is no realistic fluid simulation.
- Light and nutrients feed flora, the base food. Creatures eat flora, corpses or each other. Total energy is limited.
- Up to four habitats, with only the viewed one running live.

## Combat

- Damage lands on individual cells through contact. There are no whole-creature hit points.
- Lost parts are really lost; wounds regrow at an energy cost.
- A creature dies when it runs out of energy or loses its core cell.

## The player

- Changes the world, introduces creatures from one habitat to another, and handles creatures. Never edits a genome.
- Petting calms a creature, and calm creatures breed more. Bullying causes stress and minor harm. Tame, skittish or vicious populations follow from selection.
- Time controls are pause, live and fast-forward (target at least 100×). Handling works only in live time.
- Time away is capped at 8 hours *(initial)* and pauses before any extinction.
- Extinction is otherwise real. The player can reseed from the fossil record or a fresh cell.
- Progress comes from discoveries, recorded in a field guide. There is no currency.

## Understanding what happened

- Inspect a creature's body, instincts and ancestry.
- See trait graphs over generations with player actions marked.
- Read a short report after each fast-forward, including the main causes of death.

## Presentation and technology

- Soft, slightly wobbly cubes with a distinct look per tissue, in a bright tabletop setting. Eyes appear only once evolved.
- TypeScript, with Rapier physics in background threads and Three.js on WebGL 2. WebGPU can be revisited later.
- The simulation is a standalone module that runs without a browser and knows nothing about rendering.
- Saves stay in the browser, with file export and import. No accounts or server.

## Open risks

- **Live population size.** In a rough one-thread Node benchmark, 100 creatures of 12 parts ran at 1.2× real time, without water forces, senses or a browser. Plan for about 50 live creatures.
- **Fast-forward speed.** 100× is unmeasured.
- **Growth rules and early swimming.** These need experimentation.
- **Agreement between speeds.** If fast-forward favours different bodies from live physics, ADR 0001 must be revisited.

## First prototype

**Claim to prove:** the same ancestor, placed in a warm and a cold habitat, produces visibly different descendants, for understandable reasons, in most repeated runs. Fast-forward must also favour the same bodies as live physics.

Included: water, temperature, food, growth, swimming, both speeds and plain visuals. Excluded: combat, sand, handling, discoveries and saves.

If the claim fails, evolution is fixed before any game is built around it.
