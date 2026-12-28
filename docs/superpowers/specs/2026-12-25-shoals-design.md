# Shoals

Written 2026-12-25. The user asked for creatures of the same sort to be shown as one, parting again as they vary, tried a rough version, and approved finishing it and having it on from the start.

## Why

With 150 creatures in a tank, nobody can be told apart from the default distance. Three independent reviewers put this first or near it.

## What the player gets

- Creatures that are alike and close together are drawn as one larger body, with a count such as ×47 from three up.
- Zooming in or clicking a shoal opens it into its members.
- **Group alike**, beside the switch for looks, turns it off. The browser remembers.
- While food or lightning is in hand everyone is drawn where they really are, since a shoal's body is not where its members are.

## How it works

- `src/view/shoals.ts` decides who belongs together. It changes only what is drawn: nothing in `src/sim` knows of it.
- Alike means the same species, less than about a doubling of size apart, and about a third of the body or less in other tissues. It goes by the adult body, so young and old belong together. A creature born different enough therefore stays out on its own.
- A shoal never spans the waterline or the glass wall.
- Joining takes 1.5 seconds and leaving 3, so that nobody flickers. Fast-forward does not wait, because lives there last only a second or two.
- The most typical member stands for the shoal, drawn at the middle of it. Its volume grows with the number, up to three times its length; long bodies grow less, or they would lie across everything.

## Approaches

1. **Shoals of those alike and near each other** (chosen). Still shows where things happen.
2. One body per kind. Clearer still, but its place would be made up.
3. Merging creatures in the simulation. Rejected: each has its own energy, place and genes, so it would change how they evolve.

## Limits

- A shoal is drawn at the average place of its members, which may be empty water, and up to 6 units from there to keep clear of another.
- In fast-forward shoals regroup all the time.
- A fresh reviewer scored eight screens 5 out of 10, before the last fixes: counts sat away from their bodies, large shoals ran through each other, and nothing explained the counts. Those were mended, and not reviewed again. The reviewer also found that a shoal can be taken for one giant creature, which the key now explains but the picture does not.
