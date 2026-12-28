# Visible species and the family tree

Approved 2026-12-24. A small project: one branch, one pull request.

## Why

Populations already split into families that live differently (see "Splitting without a wall" in [design.md](../../design.md)), but nothing on the page shows it. The player should be able to watch one ancestor become several species, and see how each lives.

## What the player gets

- **Species tab**, beside Chart, Table and Story: a family tree for each habitat. Each species has a name, a colour, when it split off and from whom, how many are alive, what they live on and their usual size, or when it died out. Clicking a living species picks one of its creatures.
- **Species colours**, a third choice beside Creatures and Cubes: every creature painted in the colour of its species, in fast-forward too.
- **Creature panel** names the species. **Story** tells of splits and extinctions.

## How it works

- A species is a branch of the family tree. A branch is named when it holds at least a tenth of the population (and at least 5), has been apart from the rest of its species for long enough, and differs in food or in body. The larger branch keeps the old name.
- The family record keeps only the ancestors of the living, so it and the saves stay small.
- Creatures from spores and those sent to the other habitat keep their species.
- Nothing in `src/sim` may read species for any rule (ADR 0002). The dice are not touched, so runs evolve exactly as before.
- Old saves open. Their tree starts from that moment.

## Approaches

1. **Follow descent as it happens** (chosen). Exact, and the story can tell of a split when it occurs. Costs a small family record.
2. Cluster by similar genomes, as the glossary had it. No record needed, but names flicker as groups drift.
3. Work out the tree only when the tab is opened. Simpler, but the story cannot report splits.

## Not in this

The field guide, fossils, and any change to how creatures evolve.

## Left to the builder

How long apart and how different is enough. Tune on exploratory seeds, aiming for few names in Warm and clear ones in Food web and Divided; then set the bar and check it on fresh seeds. Names, colours and layout.
