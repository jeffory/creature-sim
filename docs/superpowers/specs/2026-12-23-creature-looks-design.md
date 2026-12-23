# Creature looks: design

Status: approved on 23 December 2026 and built on the branch `creature-looks`. What turned out differently is at the end.

## Why

Creatures should look like unique creatures with traits, not like stacks of coloured cubes. Someone should be able to glance at a tank and see who swims, who bites and who lives on light.

## Goals

- Every creature is drawn with recognisable features: a head with eyes, limbs, tails, fins, leaves, jaws, shell, fur, horns.
- Everything drawn comes from the creature's own body and genome. Relatives look alike, and a visible change means something was inherited.
- Growth and wounds show.
- A switch returns to plain cubes, which show the exact cells.

## Not included

- No change to evolution, physics, costs, saved files or experiment results. Looks are never read by the simulation.
- No working legs, fins or senses. Creatures only swim, so limbs are drawn as paddling limbs. Legs that walk need gravity and land, and would be a separate project.
- No faked symmetry. Lopsided creatures stay lopsided.

## What would make this a failure

- Looks that mislead: a feature with no cells behind it, such as jaws on a creature without a mouth.
- A page that stutters, or a simulation that slows down.
- A tank that is harder to read from a distance than it is today.

## Approaches considered

1. **Reshape each cell.** Smallest job, but creatures still look like stacks of pieces.
2. **Build whole features from fine voxels.** Chosen. It uses what bodies already contain and leaves the simulation alone.
3. **New working parts with their own physics.** Deepest, but needs rebalancing and repeating every experiment. It can follow later.

## What the trial showed

- Commonest bodies from 12 fresh populations, from 1 to 36 cells, all became recognisable.
- 185 grown creatures drew at 60 frames a second on a Radeon 890M, with about 780,000 triangles and 610 drawing calls.
- Growing and bitten bodies need no special case: a wound removes the last-grown cells, so both are just a shorter list of cells.
- How often a new shape is needed, at 25 minutes in four scenarios, for one tank:

| | New shapes a second | Time to build one |
|---|---|---|
| Live | 3 to 25 | 4 to 7 ms |
| Fast-forward | 330 to 750 | 4 to 7 ms |

These count every creature separately, so small differences in scent are already included. Live is affordable. Fast-forward is not, even at the coarser detail of 3, which takes 1 to 2 ms.

## Design

### Features

A **feature** is a group of touching cells of one tissue that grew the same way on one rigid part. (The glossary already warns against "body part" and "organ" for cells and tissues, so this needs its own word, and an entry when it is built.)

| Tissue | Drawn as |
|---|---|
| Core | Round head with a pair of eyes |
| Flesh | Rounded belly, or a limb if at least twice as long as wide |
| Muscle | Limb with elbow and webbed hand if long, or jointed and at least as long as wide; otherwise a rounded muscle |
| Flagellum | One cell wide: a whip with a fluke. Flat: a rayed fin. Thicker: a stack of fins |
| Leaf | One of six leaves: oval, kelp, fern, fan, lobed or pad, with a blade for each layer of cells |
| Mouth | Snout with toothed jaws |
| Insulation | Shaggy fur |
| Armour | Overlapping plates with dark seams |
| Spike | One horn for each column of cells |

Jaws mean "has a mouth", not "bites": whether creatures may bite is a setting of the habitat, and a mouth in Warm or Dunes only eats food. A creature with no mouth cells eats through its core and shows no jaws.

A feature's kind is settled by the **grown** body, so nothing changes kind while growing or healing.

### Traits that show

| Inherited trait | What it changes |
|---|---|
| Gape | How wide the jaws open |
| Hunting and fleeing instincts | Eye size, by the stronger of the two |
| Scent | Tint, markings and kind of leaf. Neutral, so it only shows kinship |
| Leaf proportions | Which kinds of leaf are possible |

Each tissue keeps its own colour family, so today's legend still holds. Tint moves a hue by at most 16 degrees. Leaves also vary by kind but always stay green, so they are never mistaken for a head.

### How it is built

- `src/view/looks.ts`: a pure function from a body, genome, number of cells and detail to one mesh for each rigid part. No Three.js and no randomness, so the same creature always looks the same and tests need no browser. Detail is 5 fine voxels to a cell side.
- **Building happens in a worker of its own**, shared by both tanks, so neither the page nor the simulation waits for it. Finished meshes are kept in a store limited by size, dropping the longest unused.
- **The simulation worker** sends each creature's genome once, when it first appears, and then for each frame its id, cell count and the position and turn of each rigid part. The page takes in new genomes as each message arrives, because it draws only the newest frame and would otherwise miss some.
- **The present cell data stays** in every frame. It draws the cubes, and clicking still tests against the cubes even when they are hidden.
- **Until a mesh is ready** a creature shows its previous mesh if it has one, or cubes. The watched creature is built first, then the largest.

### When looks are used

- **Live and paused:** full looks.
- **Fast-forward:** cubes. Bodies change many times a second there, and could not be built in time or followed by eye. On returning to live, or opening a saved tank, the looks fill in over about one to three seconds with two crowded tanks. That is acceptable.
- **Switch:** "Looks: Creatures or Cubes", beside the legend, remembered in the browser. Creatures is the default.
- **If the page cannot keep up** (under 45 frames a second for three seconds), detail drops from 5 to 3 for that visit.

## Order of work

1. **Try it in the real tank first**, roughly wired, before building the worker, the store or the switch. Measure two crowded live tanks and look at them at normal zoom. The project's owner judges whether they read at least as well as cubes. If not, stop and reconsider: the likely remedy is simpler looks when zoomed out.
2. If two tanks fall short of 60 frames a second in that trial, joining meshes into fewer drawing calls comes next, before anything else.
3. Then the rest of this design, with thick limbs and markings improved along the way.

## Checks before it is done

- Tests: the same input gives the same mesh; every kind of feature is reachable; jaws appear only with mouth cells, and likewise for each tissue; kinds never change while growing; every stage from one cell to grown builds without fault for a set of evolved bodies; close relatives get close tints.
- The simulation gives identical results with looks on and off, from the same seed.
- 60 frames a second on the trial computer with two live tanks of about 185 grown creatures each, and simulation speed within 5% of today.
- Seen by eye at normal zoom and close up, in Reef, Dunes, Divided and Warm, including real swimming.

## Known weak spots

The first two are to be improved in this work, but do not hold it up.

- Thick limbs looked lumpy and markings were faint in the trial. Both have been improved.
- Computers with a weaker graphics chip have not been tried.

## What turned out differently

- **Everything is drawn at 0.7 of its size**: creatures, plants, darters, loose food and mounds, each about its own middle. The first try in the real tank looked crowded, and 0.7 was chosen by eye. The simulation keeps its full sizes, so creatures that touch show a small gap.
- **No store of finished meshes.** Scent drifts at every birth, so hardly any two creatures could share one. Each creature keeps its own until it changes.
- **Dropped detail comes back.** A busy moment would otherwise have left the whole visit coarse. It is tried again after 12 good seconds, then after 24, and so on. If less detail does not make drawing faster, as on a screen that never shows more than 30 pictures a second, full detail returns after 6 seconds.
- **Very large bodies take longer to dress**: about 45 ms for the largest that mutation alone made (up to 162 cells), 100 ms at worst, against 6 ms for ordinary ones. That is in a worker of its own, so they only appear later.
- **The card of a picked creature has a portrait**, added on 24 December. It always shows looks, even in fast-forward or with cubes chosen.
- **A page can ask for everyone to be described again**, in case it missed somebody.
- **Without a graphics chip** the page managed 7 to 9 pictures a second with looks and 12 to 14 with cubes, so it is slow either way.

## Left to the builder

Exact shapes and colours, the size of the mesh store, how meshes are batched for drawing, and the layout of the frame data.
