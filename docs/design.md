# Design

Agreed 2026-12-22. Terms are defined in [GLOSSARY.md](../GLOSSARY.md); numbers marked *(initial)* are starting points to tune.

## Purpose

A browser evolution sandbox and idle game. The player starts with one single-cell creature in water and shapes its habitat; its descendants adapt through real mutation and survival. It is a personal project first, built so it could become a polished free web game. It is not a commercial product.

**Core loop:** set a pressure, watch the first struggle live, fast-forward, read what changed and why, make a discovery that unlocks a new pressure.

## Evolution

- Populations evolve; individual creatures do not.
- We author tissues and their trade-offs. Adaptations are never scripted ([ADR 0002](adr/0002-never-script-adaptations.md)).
- Reproduction is asexual: a creature with enough stored energy produces a mutated copy. Mating may later become an evolvable trait.
- Species are lasting branches of the family tree, found by descent and named (see [Species on the page](#species-on-the-page)). They enforce nothing.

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

- Creatures are drawn as features, such as jaws, leaves and limbs, worked out from their cells; see the [design of creature looks](superpowers/specs/2026-12-23-creature-looks-design.md). Plain cubes remain as a choice and in fast-forward. Each tissue has a distinct look, in a bright tabletop setting. Eyes appear only once evolved.
- Creatures that are alike and close together are drawn as one larger body, a [shoal](superpowers/specs/2026-12-25-shoals-design.md), unless the player switches that off. The simulation knows nothing of shoals.
- TypeScript, with Rapier physics in background threads and Three.js on WebGL 2. WebGPU can be revisited later.
- The simulation is a standalone module that runs without a browser and knows nothing about rendering.
- Saves stay in the browser, with file export and import. No accounts or server.

## Open risks

- **Bodies stay tiny: solved in living water, not in plain water.** With cold blood, light, tough plants and biting, bodies reach about 12 cells (see [Living water](#living-water-passed)). In plain water they still settle at 2 to 4 cells.
- **Populations split into kinds dependably only when something keeps them apart.** In open water a third to two thirds of runs hold two old branches of family that live differently (see [Splitting without a wall](#splitting-without-a-wall)). A glass wall between warm and cold water splits them far more often (see [Glass wall](#glass-wall)).
- **Muscle rarely evolves.** Muscle-driven swimming works and can be evolved when selected for directly, but flagella are an easier first step.
- **Creatures pass through each other.** They did in the prototype. Live now has solid bodies; see "Solid bodies".

## Prototype results

Measured 2026-12-22 on the development laptop, with 20 warm/cold pairs from the same ancestor (`experiments/formal.sh`).

- The claim held in 20 of 20 pairs. Cold lineages grew an insulating tail; warm ones grew flagella or mouths instead. The tail covers one of the core's six faces, which is the 17% insulated surface the viewer shows; it is not a full coat.
- The difference is mostly insulation. Judged on all other traits alone, 15 of 20 pairs still differ, which only just passes.
- Freezing caused 15–27% of early deaths in cold water and 3–7% in warm, falling to 2–7% in cold once bodies had adapted. The early victims are badly shaped mutants: the ancestor itself survives 4° water, and insulation wins by saving energy.
- Live and fast-forward ranked 32 bodies alike: correlation 0.97 for net energy, 0.84 or better for food eaten alone. For the 17 smallest bodies, the sizes that actually evolve, food eaten alone agrees less well, at 0.62 to 0.65.
- Fast-forward ran at about 180× real time with 12 runs in parallel, and at about 145× in the viewer. Live physics ran 50 creatures at 40× (single cells) to 4× (12 parts each).

**Replication, same day, seeds 201–240.** Genomes had been filling with growth rules that grew nothing, which made lineages slow to change, so mutation now prunes them. Repeated on fresh seeds with the same criteria, 20 of 20 pairs differed and 19 of 20 had matching causes of death; mode agreement was unchanged. Bodies came out slightly smaller (2.7 cells in cold, 1.7 in warm, where the commonest body is often still the bare ancestor), so dead rules were not what kept them tiny.

## Swallowing experiment: failed

2026-12-22, fast-forward only (`experiments/hunt.sh`). A creature could swallow another at most two thirds its size, with inherited instincts to hunt, flee and spare relatives. The question was whether this makes bodies at least double in size in 15 of 20 pairs, with at most 2 extinctions.

| Run | Doubled | Extinct |
|---|---|---|
| Seeds 401–420 | 5 of 20 | 9 of 20 |
| Seeds 501–520, after fixing hunters chasing prey they could not sense | 5 of 20 | 10 of 20 |

- Swallowing does push size up: every surviving population grew, by 1.3 to 4.2 times, and single lineages reached 16 cells in earlier exploration.
- It is not stable. Populations collapse to a handful of creatures that then die out even when food is plentiful. The sensing flaw was a real bug but fixing it did not help; the cause is below.
- Swallowing is therefore off by default and is not in the viewer.

### Why populations collapse

Ten collapses were caught as they fell to 30 creatures, and each was continued four times for up to 1,200 seconds with one thing changed. Recovered means back above 90 creatures.

| Change | Died out | Recovered |
|---|---|---|
| None | 10 of 40 | 10 of 40 |
| No swallowing | 0 | 40 |
| Young cannot be swallowed | 0 | 34 |
| A creature's own young cannot be swallowed by it | 8 | 5 |
| 20 single cells added | 3 | 4 |
| No mutation | 2 | 13 |
| No fleeing | 10 | 2 |

Creatures eat each other's newborns faster than they can be replaced; in most of the collapses the young were the majority of those eaten. The bigger bodies live perfectly well on food alone, so neither they nor the loss of small types is to blame. A likely reason nothing stops it is that hunters also live on drifting food, so they do not decline when prey runs short; that part is not tested.

### Weed

Weed shelters creatures small enough to fit between its stems, which includes every newborn, and keeps the food inside it from bigger ones. Settings were chosen on used seeds, then fixed: gaps one cell wide, 35% of the floor. Formal run, seeds 701–720, same criteria, weed in both halves of each pair:

- **Survival passed:** 0 of 20 died out, against 10 of 20 without weed. It is not entirely safe: two populations fell to 2 or 3 creatures at some point, and three ended with 14 to 21 creatures.
- **Size failed:** 4 of 20 doubled. Every population still grew, by 1.4 to 2.5 times.
- In exploration, less weed with wider gaps gave bigger bodies but more extinctions. Shelter alone trades one for the other.

### Gape

Each creature inherits a gape: a wide mouth swallows bigger prey but wastes part of every piece of drifting food. This was meant to make hunters depend on prey, so that size kept paying. In exploration on seeds 701–705, a wide mouth wasting 50% or more made hunting vanish in nearly every run, so the formal run used the mildest cost tried (25%), with founders' mouths half open. Seeds 801–820, same criteria and weed:

- **Survival passed:** 0 of 20 died out.
- **Size failed, worse than before:** 0 of 20 doubled. In 12 of 20 runs hunting all but disappeared (at most 2% of deaths) and bodies stayed at their usual size.
- 3 of 20 runs ended split into bigger, wide-mouthed hunters and smaller grazers. This was measured for interest and was not part of the verdict.

**Conclusion:** swallowing is not a reliable reward for size, and we stopped pursuing it as one. When drifting food is plentiful, grazing as a tiny body beats hunting. Hunting may return later for its own sake.

Gape also changed how mutation works in every habitat, so the warm/cold experiment was repeated on seeds 901–940: 20 of 20 pairs differed and 20 of 20 were explained, with no extinctions. Live and fast-forward still agreed (net energy 0.96 and 0.98; food eaten alone 0.75 and 0.88).

## First prototype

**Claim to prove:** the same ancestor, placed in a warm and a cold habitat, produces visibly different descendants, for understandable reasons, in most repeated runs. Fast-forward must also favour the same bodies as live physics.

Included: water, temperature, food, growth, swimming, both speeds and plain visuals. Excluded: combat, sand, handling, discoveries and saves.

If the claim fails, evolution is fixed before any game is built around it.

## Living water: passed

2026-12-23, fast-forward (`experiments/living.sh`). Living water adds four things to plain water: creatures may let their blood run cool, light feeds leaves, half the food grows as tough plants, and creatures can bite pieces off each other. The question and limits were the same as for swallowing: at least double the size of plain water in 15 of 20 pairs, and at most 2 of 20 extinct. Spores were off, because they would hide extinctions.

| Seeds | Rules | Doubled | Extinct | Verdict |
|---|---|---|---|---|
| 1001–1020 | Fast-forward hunting far too gentle compared with live | 20 | 0 | Void |
| 1301–1320 | Hunting matched to live; founders do not hunt | 18 | 2 | Passed, then superseded |
| 1401–1420 | Food, prey and shade local instead of averaged | 15 | 4 | **Failed** |
| 1801–1820 | Overheating flaw fixed; light raised from 0.2 to 0.3 | 20 | 0 | **Passed** |

- Only the last row describes the current rules. The median population averaged 12.4 cells against 1.9 in plain water, and bodies grew 3 to 11 times.
- In the median population, about half the creatures lived mostly on light, 7% on prey (1–28% across runs) and the rest on food and plants.
- The rules changed between rows, so this is four different tests and not one test repeated until it passed. Each change was committed before its run, and each run used unused seeds.
- **What held size back was heat and childhood.** Every creature had to stay at 35°, so each extra cell cost heating, and bigger bodies starved before they had finished growing. Rewards for size did little until that cost was optional.
- The extinctions on seeds 1401–1420 all came within 400 seconds, with food plentiful and almost nobody eaten. Warm creatures lived faster, which warmed them further, and most of the founders overheated.
- The warm/cold claim was repeated after fast-forward became local (seeds 1501–1540): 20 of 20 on both criteria. The two speeds ranked 32 bodies alike, at 0.98 for net energy and 0.83 or better for food alone.
- Run from the same starting population for 40 seconds, the two speeds agree on size, population and hunting. Food is compared under [Review](#review-and-repeats).

## Hot vents

Vents warm the water around them, and half of all food rises from them. At 25° or more above their surroundings they were traps that killed whole populations. At 10 to 18° none of 30 runs died out, and about half the creatures lived beside vents, which cover about a sixth of the water. Creatures beside vents and in the open stayed much alike, so vents gather a population but do not split it.

## Current

A current runs along the habitat, fastest at the surface and still at the floor, and weed slows it. Half of the loose food washes in from upstream, and whatever reaches the far side is carried away for good. Creatures can inherit an urge to swim against it.

- **It was meant to make swimming pay, and it did not clearly do so.** In exploration on seeds 1671–1675, flagella made up 2 to 3% of bodies in a current of 0.3 to 0.45 against about 1% in still living water, too small a difference to trust from five runs. The urge to swim upstream stayed near zero.
- At first the food drifted down to the brink and lured creatures over it. Every living-water population died out at a surface speed of 0.6 (seeds 1661–1665). Letting food wash in from upstream fixed that at gentler speeds.
- Even at 0.3 to 0.45, about one population in five died out without spores.

Adding the urge to swim upstream changed how mutations fall in every habitat, so both formal tests were repeated with it on fresh seeds. Living water (1901–1920): 20 of 20 at least doubled, 0 extinct. Warm/cold (2001–2040): 20 of 20 on both criteria. The wall and contrast came after these runs, and a habitat using neither behaved identically before and after they were added.

## Glass wall

A wall parts the left half from the right for bodies, senses, food and the current. Contrast makes the left warmer than the right, with or without a wall. All of this is exploration, not a formal test.

- With living water, a wall and 14° of contrast, the sides became different creatures. In the 5 of 6 runs where both sides survived (seeds 1691–1696), warm-side bodies were 45 to 81% leaf with no insulation, and cold-side bodies had almost no leaf and 11 to 27% of their surface insulated. Without the wall the difference was much weaker.
- Some runs lose one side entirely.

**Lifting the wall** (`experiments/lift.ts`, seeds 1701–1712): 2,000 seconds apart, then 1,000 together. In 10 of 12 runs both sides were still populated when it was lifted.

| After lifting | Both lineages alive | Warm lineage only | Cold lineage only |
|---|---|---|---|
| Contrast kept | 9 | 1 | 0 |
| Contrast removed as well, leaving 11° everywhere | 8 | 0 | 2 |

With contrast kept, most of each lineage stayed on its own side and kept its look. Without it the lineages mixed, insulation faded, and in two more runs the cold lineage was down to 2 or 3 creatures.

## Upheavals

An upheaval is a spell of one to four minutes in which one thing about a habitat changes and then goes back. They strike at random if switched on, never two at once, and the player can unleash any of them. Each was tried for 150 seconds on eight settled living-water populations (seeds 1751–1758, exploration only). The figures are medians, as shares of the population when it began.

| Upheaval | Lowest point | 50 seconds after it ended |
|---|---|---|
| None | 93% | 134% |
| Cold snap | 31% | 61% |
| Acid rain | 46% | 102% |
| Thunderstorm | 56% | 87% |
| Famine | 65% | 76% |
| Darkness | 69% | 88% |
| Heat wave | 78% | 88% |
| Feast | 94% | 200% |

Without spores, 0 of 6 populations died out at one upheaval per 1,000 seconds, 1 of 6 at two and 2 of 6 at four. With spores, 0 of 6 died out at four.

## Review and repeats

A review of the night's code found twelve faults, all since fixed and tested. The one that mattered most to results: hunters in fast-forward stayed fixed on prey they had once bitten, however far off. So every result above that involved biting in fast-forward was measured with that fault, and the main ones were repeated without it.

| Repeat on fresh seeds | Result |
|---|---|
| Living water, 2101–2120 | 20 of 20 at least doubled, 0 extinct |
| Warm/cold, 2201–2240 | 20 of 20 different, 19 of 20 explained |
| Lifting the wall, contrast kept, 1761–1772 | Both lineages alive in 9 of the 10 runs where both reached that point |

The figures for vents, currents and upheavals were not repeated.

**Food in the two speeds** (`experiments/agree-food.ts`, 12 populations each, medians). Fast-forward found less than live in all three waters (seeds 1781–1792), so the factor for rivalry over food was eased from 1.8 to 1.6 and checked on others (seeds 1821–1832).

| Water | Before | After |
|---|---|---|
| Plain | 6% less | 5% more |
| Living, light 0.3 | 13% less | 6% less |
| Living, light 0.2 | 20% less | 15% less |

Single populations differ far more than this, in either direction. With the eased factor in place, living water (2301–2320) again gave 20 of 20 and 0 extinct, warm/cold (2401–2440) gave 20 of 20 and 18 of 20, and 32 bodies ranked alike at 0.98 for net energy and 0.81 for food alone.

## Mutation and variety

Exploration, seeds 1851–1880. More mutation makes bodies bigger in living water, and more dependably: at the usual 0.7 per birth six runs averaged 5 to 18 cells, and at 1.8 they averaged 16 to 19. Variety hardly changed on average, but the dullest runs disappeared. Dim light did more for variety, since leaves could not take over.

Small populations cannot bear it. At 1.8 the cold side of a divided habitat died out in 5 of 6 runs. At 0.7 with more food (12 pieces a second), both sides lived in 10 of 10. So the Food web, Chaos, Dusk and Unsettled scenarios use 1.8, and Divided and River use 0.7. Radioactive uses 3 and is the most varied of all, at about 17 equally common kinds of body.

## Darters

Swimming hardly ever evolved, and a measurement showed why. A bare cell moves at 0.80, faster than 97% of random bodies, and the best simple tail reaches only 1.35 for about twice the running cost. Food was everywhere and kept still, so nothing in the water was worth that. Toughness had made size pay by putting food beyond the reach of the small; **darters** do the same for speed. They are food that flees whoever comes near. Faster ones are richer, creatures ignore those they could not outrun, and any not caught die after a minute or so.

Exploration, seeds 2521–2545: with half of all food darting and 9 pieces a second, tails made up about 40% of the body in 4 of 5 populations after 4,000 seconds. Living beside them were plain cells that ate the slow food.

**The two speeds agree** (`experiments/agree-darters.ts`, seeds 2551–2553). On darters alone fast-forward found 0.82 to 1.14 of what live did for five bodies. A two-cell tail earned 2.4 times as much as a bare cell in live and 2.5 times in fast-forward.

### Formal test

`experiments/darters.sh`, 20 pairs of runs over 4,000 seconds, alike but for the darters. Settled before running:

1. **Swimmers evolve.** In at least 15 of 20 pairs, flagella are a larger share of the body with darters, by 10 points or more.
2. **It is survivable.** At most 2 of 20 populations with darters die out.

**Result, seeds 2601–2620: passed, narrowly.** 15 of 20 pairs gained 10 points or more, exactly the number needed, and no population died out. The medians were 38% flagella with darters and 14% without. One pair went the other way by 31 points, because tails also spread now and then in plain water.

**Mixing darters with everything else** (exploration, seeds 2631–2660). Light, plants, darters and biting together, at 12 pieces a second, gave the most varied populations yet. Over ten seeds, a median of 21% of creatures lived mainly on others, against 4% in Chaos. There were 9.3 equally common kinds of body against 5.2, and no population fell below 38. That mix is the Reef scenario. Tails stay rare in it, at about 4% of the body, because bodies there are large and slow. Adding a current to darters without light killed 2 of 5 populations.

## Saving

A save (`src/sim/save.ts`) is plain data: the settings, the food, every creature's genome and condition, and where the dice have got to. Bodies regrow from genomes. A habitat reopened in fast-forward lives exactly the future it would have had, which a test checks; the exceptions are a grip that one creature has on another, and strokes under way in live, which start afresh. Settings and instincts added later take their usual values when an older save is opened. A save of a full habitat is about 0.4 MB.

## Introductions

The player can send a creature to the other habitat, alone or with up to nine of its nearest relatives by scent. They keep their age, energy and wounds, and arrive spread out (at first, bunched together; see "Newcomers, spread out") at a random spot. Every creature carries a mark of the introduction its line came by, or none for natives, and passes it to its young. The mark only serves the story and the panel: no rule of life may read it. A spore of a newcomer's descendant hatches unmarked, so the share shown can be slightly low where spores are on.

### Are creatures suited to the water they evolved in?

`experiments/transplant.sh`, seeds 2701–2708, an exploration rather than a formal test. Eight populations evolved for 2,000 seconds in each of four waters. Then ten adults from each kind of water took the places of ten natives in another population, and their line was followed for 600 seconds. Same-water newcomers came from a different population, so they were strangers too. Each cell shows the newcomers' median share at the end, and in how many of eight runs their line died out.

| Moved into | From Warm | From Cold | From Shoals | From Reef | Share at the start |
|---|---|---|---|---|---|
| Warm | **18%**, 2 | 4%, 3 | 0%, 5 | 0%, 8 | 16% |
| Cold | 0%, 7 | **31%**, 1 | 0%, 6 | 0%, 8 | 17% |
| Shoals | 1%, 4 | 0%, 8 | **1%**, 4 | 0%, 8 | 15% |
| Reef | 0%, 8 | 0%, 8 | 0%, 6 | **3%**, 1 | 6% |

Newcomers from the same kind of water did better than outsiders in 67 of 96 comparisons, worse in 6 and level in 23, mostly where both had died out. So populations do become suited to their own water. Shoals is the weak case: creatures from Warm did as well there as creatures from other Shoals. Part of the handicap for Reef creatures may be that Reef allows cold blood and the other three do not.

## Second review

A second reviewer found eleven faults in darters, saving, stories and introductions, all since fixed. One touched results: in fast-forward, creatures that split their effort between food and something else, such as light, still ran down darters at full speed. Everything about darters above was measured with that fault, so it was repeated without it.

| Repeat on fresh seeds | Result |
|---|---|
| Darters, formal test, 2801–2820 | **Passed**: swimmers evolved in 16 of 20 pairs, none died out; 42% flagella against 8% |
| Darters alone, fast-forward against live, five bodies, 2851–2853 | 0.65 to 0.92 of live |
| Reef, exploration, eight seeds, 2821–2828 | 15% living on others, 9.1 kinds of body, never fewer than 43 alive |

The transplant test was not repeated.

Live now tries out new bodies one at a time, five a second at most, and a creature ignores darters until its own speed is known.

## Handling

Petting and bullying land on one selected creature and reach everyone within 6 units of it, in live time only, but not through glass. (Until the morning of 23 December they reached only the one; see "Touches that reach everyone nearby" below.) A touch moves its **mood**, from calm to stressed, which fades over about a minute and is never passed on. The calm age more slowly and breed on a smaller reserve; the stressed do the opposite. Calm gives no energy.

How a creature responds depends on its inherited instinct to flee. Petting calms the bold and frightens the timid. A poke costs 15% of a creature's energy, but the timid often dodge it. A poke alone never kills, though a starving creature may die sooner for it.

An exploration in Warm with `experiments/handle.ts`, 1,500 seconds in fast-forward, 12 seeds for each strength. The figure is the median strength of the instinct to flee over the last quarter.

| Touches a second, on anyone | Untouched | Petted | Bullied |
|---|---|---|---|
| 1 (seeds 2901–2912) | 0.34 | 0.35 | 0.34 |
| 8 (seeds 2913–2924) | 0.42 | 0.27, lower than the untouched twin in 10 of 12 | died out before the last quarter in 12 of 12 |

So handling can tame a population, but not at the pace of one player clicking on one creature at a time. Petting only the boldest of ten, once a second, gave 0.30 and was lower than the twin in 7 of 12, which is no clear effect. No timid or vicious population has been shown to follow from bullying.

### Touches that reach everyone nearby

The user chose to let a touch reach everyone nearby, so that one player can matter. In Warm a touch now reaches three or four creatures.

Same experiment, 1,500 seconds of Warm in fast-forward. After exploring on seeds 6701-6712, a formal test on seeds 6721-6744 at one touch a second. The bar, set beforehand, was a weaker instinct to flee than in the untouched twin in 18 of 24, and at most 2 extinct.

| | Median instinct to flee | Lower than the twin | Alive | Extinct |
|---|---|---|---|---|
| Untouched | 0.34 | | 59 | 0 |
| Bullied | 0.07 | 19 of 24, **passed** | 46 | 0 |
| Petted | 0.27 | 16 of 24, **failed** | 63 | 0 |

So one player can breed boldness by bullying, not the timidity one might expect. The likely reason, not tested, is that a poked creature with a strong urge to flee spends its time fleeing instead of eating. Petting may do a little. Creatures can be touched only in live, where 25 minutes of touching every second is a lot to ask; one touch every five seconds looked promising on the first 12 seeds (10 of 12 lower for both) but was not tested formally.

## Sand

A share of the food lies buried in the floor, and only muscle can dig it out. Each muscle cell digs 10 deep, and deeper food is richer. Sand does not fall or pile up yet, as planned under "The world".

At 3 deep per muscle cell, muscle did not evolve: one cell reached only the poorest food, so the first step gained nothing. The strength of 10 was chosen on used seeds (2961–2976), then fixed.

**Formal test, seeds 3001–3020**, `experiments/sand.sh`, half the food in sand up to 20 deep, against the same water without sand. The bar was the one used for darters.

| Criterion | Result |
|---|---|
| Muscle gains at least 10 points in 15 of 20 pairs | **Passed**, 20 of 20; median 38% of the body against 2% |
| At most 2 of 20 die out | **Passed**, none |

**Seabed against Reef**, exploration, seeds 3021–3030. Five earlier runs had suggested 18% muscle and more variety than Reef. Ten fresh ones did not bear that out: median muscle 5% against 3%, and 10.0 kinds of body against 10.6. Muscle passed 20% in 3 of 10 runs, and in none of Reef's.

**Both speeds**, seeds 3031–3033, twelve creatures sharing the food. When all food was in sand, fast-forward found 0.39 to 0.54 of what live did, against 0.52 to 0.61 for drifting food in the same crowded setting. So fast-forward understates digging, most of all for bodies with a lot of muscle.

**Sand ran dry**, found by the third review. Buried food never went away, and the limit of 120 pieces counted those nobody could reach, too deep or under weed. In time they kept out everything else. Now nothing is buried, and no tough plant takes root, under weed, and when the sand is full the oldest piece rots away for the new one. Forty diggers with one muscle cell each, over sand 20 deep, had found nothing after 750 seconds; now they find a steady 12 energy a second.

**Seabed against Reef again**, seeds 5401–5410. The bar, set beforehand after five promising runs, was at least 10 points more muscle in 8 of 10 pairs. **Passed**, 9 of 10: median 18% against 3%. Seabed also held more kinds of body in 7 of the 10. The poor result above came from sand that had run dry.

## Food in both speeds, corrected

Fast-forward used one fixed factor for rivalry over food, tuned on crowds. Compared with live over 24 combinations of body, crowd and supply (`experiments/agree-crowd.ts`), it found about half as much food as live where creatures were few and food was plentiful. Three things were wrong:

1. **Rivalry depends on rivals.** Working back from live runs, creatures travel no further than geometry predicts when alone, and up to six times as far in a starving crowd. The factor now rises with the rivals near each piece of food, each weighed by how fast it goes for food and whether it could take it.
2. **Chewing overlaps with swimming.** In live, creatures make for the next piece while they chew.
3. **A second urge bends a course instead of slowing it.** In live, a creature drawn to light as strongly as to food is pinned to the surface and eats nothing. Fast-forward had fed it almost normally (`experiments/agree-urges.ts`). The third review found this went too far for hunting and flight; see below.

Results on fresh seeds. The first two rows were measured after changes 1 and 2, the third after all three.

| Check | Fast-forward as a share of live |
|---|---|
| Alike creatures, 22 of 24 combinations, seeds 3071–3073 | 0.95 to 1.12 |
| The other two, with 6 creatures and little food | 1.32 and 1.44 |
| Settled populations, medians of 12, seeds 4401–4412 | plain 1.05, living 0.87, dim 1.02 |

`agree-food.ts` now leaves out the first half minute, in which live eats down what fast-forward left lying. Its earlier figures, in "Review and repeats", included that surplus.

**Everything repeated with the corrected fast-forward**, with the same criteria as before:

| Experiment | Seeds | Result |
|---|---|---|
| Living water makes bodies grow | 4001–4020 | **Passed**, 19 of 20, none died out |
| Warm and cold water shape bodies differently | 4101–4140 | **Passed**, 20 of 20 and 20 of 20 |
| Sand makes muscle evolve | 4301–4320 | **Passed**, 20 of 20, none died out |
| Darters make swimming evolve | 4201–4220 | **Failed**, 7 of 20 (15 needed), none died out |

After change 1 and 2 alone, darters had also failed, 10 of 20 (seeds 3301–3320). Swimming now evolves without darters: flagella are 42% of the body in plain water, against 8% before. Darters raised that in all 20 pairs, to a median of 52%, but in 13 of them by less than the 10 points required. So the earlier passes held only because fast-forward had undervalued swimming.

**Transplants**, seeds 4601–4608: newcomers from the same kind of water did better than outsiders in 50 of 96 comparisons, worse in 13 and level in 33. That is weaker than the 67, 6 and 23 found before. In Warm, creatures from Shoals did better than strangers from Warm.

## Feeding by hand

The player can drop a handful of 25 pieces round a point, at any speed or while paused. It is ordinary drifting food, so all the usual rules apply: a wide mouth wastes part of it, weed shelters it, currents carry it off and glass keeps it on its side. The water holds at most twice the usual limit of drifting food. While it is above the usual limit, no drifting food arrives by itself.

**Does it steer evolution?** Not that we have seen (`experiments/feed.ts`, a handful every 20 s for 40 minutes, in fast-forward). Exploration in Warm, lean Warm and Reef (seeds 6401-6405) gave one lead: in lean water (1.5 pieces a second), always feeding at one spot by the surface seemed to favour tails. Formal test on seeds 6411-6430, with the bars set beforehand at 15 of 20:

- **Tails, failed**, 4 of 20: at least 10 points more when fed at one spot than all over. The lead was chance.
- **Numbers, passed**, 20 of 20: at least 30% more alive when fed. Median 28 against 15.
- **Place, passed**, 20 of 20: creatures lived 6 to 7 units higher when fed at the surface than on the floor, in water 20 deep.

So loose food rescues and herds a population, but is not a tool for breeding. Selection seems weak because the food is ordinary: any body that can eat what drifts by can eat a handful.

### A choice of food

A handful can also be plants, darters or buried food, in any habitat. Each kind holds about the same energy, 125 on average, and is drawn from the same mix as in nature: mostly easy, with a few hard and rich pieces. Nothing about mutation changes. Plants and buried food never land under weed. The water holds twice the usual limit, and past that the oldest of that kind on that side makes room.

**Formal test**, seeds 6441-6460, `experiments/feed.ts`: lean Warm water (1.5 pieces a second), a handful every 20 s for 40 minutes, dropped all over. Each kind was compared with the same energy in loose food. The bars, set beforehand after exploring on seeds 6431-6434, were at least 10 points more of the matching tissue in 15 of 20, and at most 2 populations extinct.

| Food | Tissue | Median | With loose food | Pairs that met the bar | Extinct |
|---|---|---|---|---|---|
| Buried | Muscle | 36% | 3% | 20 of 20, **passed** | 0 |
| Plants | Mouths | 26% | 3% | 14 of 20, **failed** | 1 |
| Darters | Flagella | 4% | 5% | 5 of 20, **failed** | 0 |

The population that died out on plants counts as a miss. Plants probably do favour mouths, and bodies were bigger too, but the bar was not met. Darters fail here as they do as an environment. All four kinds are offered, since they are fun to watch, but only buried food is said to make something evolve.

**In live too**, seeds 6461-6480, with the same bars and 20 runs of each. Buried food **passed**, 19 of 20: median 30% muscle against 1%. Plants **failed**, 7 of 20: 12% mouths against 2%, less than in fast-forward. None died out. Darters were not tried.

## Fourth review

A fourth reviewer looked at everything since the third: vents, feeding, tides, rivalry and newcomers. They found nothing that undermines a result, and eight smaller faults, all since fixed. Those in the simulation and the story, and the two weak tests, were fixed with tests that were seen to fail first. The rest was checked in a browser.

- **Aiming ignored the tide**, so lightning at low tide often struck the air above the water.
- **Changing the length of a tide, year or bloom jumped to another part of it**, and switching one on started it partway. Each now goes on from where it is, or starts at its beginning. Saves keep this.
- **Long feeding was told as one moment at its end.** The chart now marks the whole time.
- **Tab, Escape and the descriptions of the tools** did not do what the page said.
- **Currents and vent motes were drawn above low water.**
- **Loose food on one side of the glass used up the other side's room**, and a click that added nothing went unmentioned.
- **Two tests hardly noticed the faults they were named after.**
- **On a phone the food panel hid half the habitats.**

Five scenarios gave exactly the same results before and after.

## Newcomers, spread out

Repeating the transplants after the rivalry correction (seeds 6501-6508), newcomers died out nearly everywhere, even in their own kind of water: better than outsiders in 34 of 96 comparisons, worse in 11, level in 51. As a control, ten creatures were put back into a copy of their own population, which they suit as well as anyone (`experiments/arrive.ts`, 32 populations, 12 repeats each, 150 s). Bunched together, as they arrived then, they kept 0.80 +/- 0.03 of their share. Spread out, they kept 1.03 +/- 0.04. Bunched newcomers compete with each other for the same food, more so since creatures got better at finding it.

So newcomers now arrive spread out, all on one side of any glass. **Transplants again**, seeds 6521-6528, still an exploration: newcomers from the same kind of water did better than outsiders in 60 of 96 comparisons, worse in 11 and level in 25. Warm is the exception, where creatures from Shoals did better than strangers from Warm, as before. Chance still ends many lines: 10 newcomers are few, and even in their own water a line died out in 10 of 32 runs.

**Hot springs**, seeds 6511-6520: the bar, set beforehand, was at least 40% of creatures beside a vent in 8 of 10 and none extinct. **Passed**, 10 of 10, at 45% to 63%.

## Tides

The surface can fall and rise again in a slow, regular swing. All that drifts or swims goes down with it, so creatures and food crowd together. Light is measured from the surface, so at low tide it reaches everyone. Plants stay where they grew, and those above the water cannot be eaten until it returns. Weed keeps its place too.

In a bright Food web, tides made little difference in exploration (seeds 5501–5504). In dim, deep water with little food they set a rhythm: leaves starve at high tide and thrive at low. That became *Tidal pools*, which loses 80% of its depth every 20 minutes. The settings were chosen on seeds 5511–5515, then fixed.

**Formal test**, seeds 5521–5530, an hour each, not counting the first 20 minutes. The bar, set beforehand, was at least 20% more alive around low tide than around high in 8 of 10, and none extinct. **Passed**, 10 of 10: 23% to 73% more. On average 44% lived on light at low tide, against 23% at high. The same water without tides shows no such rhythm. Tides did not make bodies bigger, and variety was 5.7 kinds against 4.5, too close to call.

**Both speeds**, seeds 4791–4800, medians: food in fast-forward was 0.90 of live around both low and high tide, and births 0.75 and 0.77. Food web has the same shortfall.

With tides off, results are identical to those before they were added.

## Third review

A fresh reviewer compared both speeds on hunting, flight, comfort and currents, which the correction above had not covered. It found seven faults. All are fixed, each with a test that failed first.

1. **Pinned creatures stopped hunting and fleeing in fast-forward.** The rule that a creature pinned at the surface finds no food was applied to prey and enemies too. In live they are often held there with it. Now a steady pull only slows hunting and flight.
2. **Sand ran dry.** See "Sand".
3. **Foraging gave out too early** as a second urge neared hunger. The curve is now fitted at seven strengths of light and of current.
4. **Very hot vents**, 30° above the water: fast-forward found two to three times as much food as live. See "Hot vents in both speeds" below.
5. **Solid bodies pushed each other through the glass wall**, for up to half a second.
6. **A bump could push a creature over the downstream edge**, where it counted as swept away.
7. **A poked creature forgot to flee in fast-forward** in habitats without hunting.

**Both speeds with two urges**, `experiments/agree-steer.ts`, seeds 4711–4716. The bar, set beforehand, was 0.6 to 1.5 of live in every case. **Passed.**

| Case | Energy found, fast-forward as a share of live |
|---|---|
| Hunting, no second urge | 0.91 |
| Hunting while drawn to light or upstream, five cases | 0.84 to 1.14; all five had been 0 |
| Grazing, light 0.8 and 0.9 | 1.34 and 1.02 |
| Grazing, upstream 0.7 and 0.9 | 1.06 and 0.68 |

**Hot vents in both speeds.** A swimming single cell runs about 23° hotter than the water, so food well outside a vent can already be too hot for it. In live, a creature makes for the nearest piece all the same, turns back at the edge and hovers there hungry. Fast-forward let it eat. Now a creature gets nothing while its nearest piece lies in water it cannot bear, unless a dash of 3 seconds at its own speed would reach it. That is about how long a single cell takes to heat up.

The rule was fitted on seeds 41–46 and 4771–4776. On fresh seeds, 4781–4788, all eight cases **passed** the bar of 0.75 to 1.33 of live, at 0.84 to 1.10: water of 3° and 18°, vents 14° to 40° hotter, and three strengths of comfort. Before, four of the first seven were between 1.25 and 3.84. Hot springs and Chaos were run again for six seeds each (5431–5436), and none died out. The repeats listed below came before this rule, but none of those five experiments has vents.

**Evolved Food webs**, seeds 4721–4732 and 4733–4744, medians. The bar was 0.8 to 1.25 for food and prey. The first twelve **narrowly failed**: food 0.87, prey 0.78. The second twelve gave food 0.83 and prey 1.06, but births 0.77. Before all the food corrections, food had been 1.04 and births 0.87 there, so the corrections made agreement better almost everywhere but slightly worse in Food web. Big and slow bodies go shortest. Counting how far a body's mouths reach out from its core was tried and did not help (seeds 4757–4766).

**Repeated with everything fixed**, with the same criteria as before:

| Experiment | Seeds | Result |
|---|---|---|
| Living water makes bodies grow | 4801–4820 | **Passed**, 18 of 20, none died out |
| Warm and cold water shape bodies differently | 4901–4940 | **Passed**, 20 of 20 and 20 of 20 |
| Sand makes muscle evolve | 5101–5120 | **Passed**, 20 of 20, none died out |
| Darters make swimming evolve | 5001–5020 | **Failed**, 8 of 20 (15 needed), none died out |
| Food in settled populations, fast-forward as a share of live | 5201–5212 | plain 1.00, living 0.91, dim 0.98 |

No run died out in any of the 17 scenarios (seeds 5301–5305). Transplants and handling were not repeated.

## Rivalry, corrected again

Fast-forward still had too few births in habitats with plants. Creatures there ate only about half as many plants as in live, and more than twice as much drifting food had to lie about before they found as much. The rivalry factor had been fitted to the food *eaten* by crowds. In a crowd nearly everything is eaten sooner or later, so that says little; the food left *lying* shows how well creatures find it. Refitted on both, in evolved populations (seeds 61-70), the factor fell from 2.5 to 0.8.

**Confirmed on fresh seeds**, 4821-4828 (Tidal pools 4831-4840), `experiments/agree-evolved.ts`, fast-forward as a share of live. The bar, set beforehand for the first four rows: food eaten and numbers 0.85 to 1.18, births at least 0.85, food lying 0.6 to 1.6. **Passed.**

| Habitat | Drifting food | Plants | Food lying | Creatures | Births |
|---|---|---|---|---|---|
| Warm | 1.01 | none | 0.74 | 1.08 | 0.99 |
| Reef | 0.99 | 0.92 | 1.23 | 0.94 | 0.98 |
| Food web without plants | 0.96 | none | 1.07 | 1.05 | 0.91 |
| Food web | 0.99 | 0.90 | 1.03 | 1.00 | 0.97 |
| Tidal pools | 0.95 | 0.91 | 1.01 | 0.97 | 0.85 |

**What got worse.** Crowds of identical creatures (seeds 71-72) now find 0.90 to 1.43 of live. Of the cases with two urges (seeds 4831-4836), grazing at light 0.8 rose to 1.69, over its bar of 1.5; the other seventeen stayed between 0.79 and 1.29. Evolved populations were judged to matter more.

**Everything repeated**, with the same criteria as before:

| Experiment | Seeds | Result |
|---|---|---|
| Living water makes bodies grow | 5601-5620 | **Passed**, 20 of 20, none died out |
| Warm and cold water shape bodies differently | 5701-5740 | **Passed**, 20 of 20 and 20 of 20 |
| Darters make swimming evolve | 5801-5820 | **Failed**, 4 of 20 (15 needed), none died out |
| Sand makes muscle evolve | 5901-5920 | **Passed**, 20 of 20, none died out |
| Food in settled populations, as a share of live | 6001-6012 | plain 0.95, living 1.04, dim 1.04 |

**Darters** scored lower than in the earlier repeats (10, 7 and 8 of 20). They still raised flagella in 19 of 20 pairs, to a median of 48% against 40% without. Whether this correction weakened their effect or the drop is chance was not tested.

None of the 18 scenarios died out in five runs each (seeds 6101-6105). River and Tough garden seemed to grow bigger bodies than in the survey before, so both were tested.

**Before and after, on the same fresh seeds** (6201-6210, an hour each). The bar, set beforehand for each habitat, was bodies at least 1.5 times as big under the corrected rule in 8 of 10 pairs.

- **Tough garden passed**, 8 of 10: median 6.5 cells against 2.5, and 90 alive against 33. Mouths made up 31% of bodies against 4%, and flagella 4% against 39%.
- **River failed**, 4 of 10. It ranged from 2 to 16 cells under either rule, so the survey had caught lucky runs.

**Two earlier tests repeated** with their original bars, seeds 6301-6310. Both **passed**, 10 of 10. Tidal pools held 24% to 95% more creatures around low tide than around high. Seabed grew 14 to 27 points more muscle than Reef, and more kinds of body in 8 of 10. Vents and transplants were repeated later; see "Newcomers, spread out".

## Solid bodies

In live time, bodies that overlap ease apart, the heavier one less. They are moved without being given speed, because a shove would be motion that nobody worked for, which the check on unsound bodies punishes. The setting is on in every scenario. Fast-forward has no shapes to collide, so it ignores the setting.

That is safe only as long as it changes little. `experiments/solid.ts`, five populations each (seeds 4701–4705), 60 seconds of live with and without:

| | Food found, each per second | Prey eaten, each per second | Births | Speed, times real time |
|---|---|---|---|---|
| Reef, passing through | 0.417 | 0.042 | 121 | 11.5 |
| Reef, solid | 0.397 | 0.040 | 117 | 9.8 |
| Food web, passing through | 0.207 | 0.064 | 88 | 8.2 |
| Food web, solid | 0.225 | 0.054 | 89 | 6.6 |
| Warm, passing through | 0.509 | 0 | 63 | 61.8 |
| Warm, solid | 0.511 | 0 | 64 | 53.7 |

No body went unsound.

### Plants and weed

Since 24 December the same setting makes plants and weed solid in live. A plant's tuft keeps cells 0.75 to 1.2 away, further the tougher it is, but always less than the 1.5 that a mouth reaches; nobody is pushed off the plant it is making for. Weed keeps out every cell of a creature too big for it, where before it held back only the core. Stalks stay soft, and single cells still slip into weed.

Bar, set before the runs: against solid bodies alone, food found and births each within 5% overall, and no unsound body. 60 seconds of live with `experiments/solid.ts`, in Reef, Tough garden, Food web, and Food web with weed on 30% of the floor.

- **First try failed**, seeds 7301-7308: births fell 7.4%, and 20% with weed. The likeliest reason is that a rigid edge kept big creatures from food lying beside the weed, though this was not tested on its own.
- **With stems that bend** by as far as a mouth reaches, seeds 7401-7416: **passed**. Each change is followed by its standard error.

| | Food found | Births |
|---|---|---|
| Reef | -1.0% ±1.9 | +3.3% ±4.2 |
| Tough garden | +3.3% ±1.9 | +10.2% ±3.6 |
| Food web | -2.0% ±1.6 | -0.6% ±3.2 |
| Food web, weed | -0.4% ±3.0 | +2.8% ±4.1 |
| **All** | 0.0% ±1.1 | +3.9% ±1.9 |

Tough garden alone had more births than the bar allows overall. Fast-forward knows nothing of any of this.

## Reach counted in fast-forward

Compared over 40 evolved Food webs (seeds 7501-7540), fast-forward had 0.875 ±0.02 of live's births, and Tidal pools 0.96 ±0.04 rather than the 0.85 measured earlier. Total food matched; it went to the wrong creatures. Adults, which alone can breed, ate about 9% too little and newborns a little too much. Fast-forward measured every distance from the core, as if mouths and flesh did not stick out from it.

**Tried** on saved Food webs, seeds 7541-7560. Births were 0.94 of live under the old rule.

- Counting the bodies' whole reach in hunting alone: prey energy went from 0.85 to 1.18, births stayed at 0.94. So too little hunting was not what held births down.
- Counting the mouths' whole reach in foraging, with none or half in hunting: births 0.95 and 0.96, but food left lying fell to 0.83.
- Counting half in both: births 0.98, food lying 0.91. This was kept (`STRETCH`).

**Confirmed on fresh seeds**, 7601-7616, against live with solid plants. The bar, set beforehand: in each habitat drifting food and numbers 0.85 to 1.18 and births at least 0.85, and births of all five together closer to live than before. **Passed.** Shares of live, old rule then new; the populations had evolved under the old one.

| Habitat | Drifting food | Creatures | Births | Energy from prey |
|---|---|---|---|---|
| Food web | 1.02, 1.02 | 1.00, 1.00 | 0.90, 0.94 | 0.69, 0.90 |
| Reef | 1.00, 1.01 | 0.98, 0.96 | 0.93, 1.02 | 0.93, 1.17 |
| Tidal pools | 1.00, 1.00 | 0.98, 0.96 | 0.92, 0.96 | 1.06, **1.34** |
| Warm | 1.00, 0.99 | 1.04, 1.04 | 0.98, 0.97 | none |
| Tough garden | 1.01, 1.01 | 1.06, 1.06 | 1.06, 1.09 | none |
| **All** | 1.00, 1.01 | 1.00, 0.99 | 0.95, **0.99** | 0.87, 1.11 |

Standard errors are about 0.04 on each habitat's births, 0.02 on all together, and 0.05 to 0.12 on prey.

**What got worse or stayed wrong.** Hunting in Tidal pools now pays too well. Fast-forward still starves only 0.82 as many creatures as live does; why is not known.

**Repeated**, with the same criteria as before:

| Experiment | Seeds | Result |
|---|---|---|
| Living water makes bodies grow | 7701-7720 | **Passed**, 20 of 20, none died out |
| Sand makes muscle evolve | 7741-7760 | **Passed**, 20 of 20, none died out |
| Darters make swimming evolve | 7761-7780 | **Failed**, 5 of 20 (15 needed), none died out |
| Warm and cold water shape bodies differently | 7801-7840 | **Passed**, 20 of 20 and 19 of 20 |

None of the 18 scenarios died out in five runs of an hour each (seeds 7901-7905). Vents, tides, handling and transplants were not repeated.

## Why darters hardly matter to swimming

Swimming evolves without darters now, and little room is left above that. In the trial a bare cell swims at 0.80, one flagellum behind it gives 1.16, two 1.31, three 1.35, and four only 1.28; wider tails are slower. Plain water already leads to about one flagellum per creature, some 40% of the body, so all that darters can add is the second or third.

**Exploration**, seeds 2701-2708, eight runs each of 4,000 seconds at 9 pieces a second. Flagella made up 38% in plain water and 48% with half the food darting. Faster darters did not help: 50% with a top speed of 1.5, 46% with 2, which nothing tried here could catch. With four fifths of the food darting it was 52%.

**Formal test of four fifths**, seeds 7821-7840, with the bar darters have always had. **Failed**, 11 of 20 (15 needed); none died out. The medians were 52% against 41%. No setting was changed. More darters push further the same way, but the ceiling on speed keeps the gain near the 10 points required, so passing would take faster bodies, not other darters.

## Splitting without a wall

It had been said here that lineages stay mixed in open water. Nobody had traced the families. Creatures do not mate, so a species can only be a branch of the family tree that lasts. `experiments/species.ts` follows every line of descent and finds the oldest split with at least a tenth of the living on either side. All of this is in fast-forward, with spores off, over 5,000 seconds.

The bar, set before the formal runs: in 15 of 20, two such branches have been apart for at least half the run, and differ by at least 40 points in the share living on light or on prey.

| Water, no wall | Seeds | Apart for half the run | And living differently |
|---|---|---|---|
| Food web | 8101-8120 | 14 of 20 | 7 of 20, **failed** |
| Divided, warm to cold | 8301-8320 | 18 of 20 | 12 of 20, **failed** |
| Divided, one temperature | 8301-8320 | 19 of 20 | 14 of 20, **failed** |

So a split is common, though not dependable. Typically one branch lives on light near the surface, and another on prey or drifting food further down. Old branches alone mean little: in Warm, where there is only one way to live, 8 of 20 were as old (seeds 8101-8120).

**What helps.** In exploration (seeds 8201-8210) a gradient from warm to cold gave 7 of 10, and water twice as deep 3 of 10. The formal test showed that the gradient was not the reason, since the same water at one temperature did no worse. That water is cooler than Food web and has more food, and which of these matters was not tested. No setting was changed.

## Species on the page

The page follows who descends from whom and names a branch once it and the rest of its species have each held a tenth of the population, and at least 5 creatures, for 15 minutes, and they differ: by 40 points in the share living on light or prey, by a doubling in size, or by 35 points in what their bodies are made of. The larger keeps the name. `src/view/families.ts` does this from outside; nothing in `src/sim` changed or knows of it, so habitats evolve as they did.

**Exploration**, 5,000 seconds, seeds 8401-8405 in eight scenarios. Rich habitats mostly ended with 2 to 6 living species, but Warm named 2.4 per run, as one more cell on a body of two counted as another build. Bodies under 5 cells on average now count as alike in build. Lone creatures from spores also filled the story with returns and deaths, so a return is told only once 5 are alive.

**Formal check**, 3,000 seconds, seeds 8501-8510 (`experiments/named.sh`), with the bar set before the run: 8 of 10 in each. **Passed.**

| Habitat | Asked | Result |
|---|---|---|
| Warm | nothing named beyond the first species | 10 of 10 |
| Food web | two species or more alive, each of at least 5 | 9 of 10 |
| Divided | the same | 10 of 10 |

This is a looser question than [Splitting without a wall](#splitting-without-a-wall) asks, so it does not overturn that failure: here a difference in build is enough, half the run is not required, and Divided keeps its wall. Following families takes about 3% of the time of fast-forward.

## Land

Two scenarios, Shore and Sandy coast, have ground rising out of the water on one side, and any habitat can be given some. It is one more set of conditions, not a goal: nothing rewards a creature for leaving the sea.

- **Out of the water** a creature has weight, tails do nothing, and only crawling moves it. It dries out in 10 minutes for each bare face it has per cell, soaks again within seconds of returning, and gains a little moisture from food. How dry it gets before turning back is inherited.
- **Crawling** pushes with muscle against the ground. It has its own trial, on a hill, in four directions.
- **Eyes** are a new tissue. In water a creature notices things up to 12 away, and ashore only 6; the first eye adds 5 and further ones less.

**What went wrong on the way.** Fast-forward first crawled 6.5 times as well as live. Bodies sunk in the ground were being thrown out, tired creatures could not overcome friction, bodies stuck diagonally, and the trial was on the flat while the land is a hill. Mending those let a bare cell crawl so well that muscle was useless, so crawling was slowed. Bred for crawling alone, muscle then won in 6 of 6 trials: 0.29 to 0.38 against 0.19 for a bare body.

**Do the speeds agree ashore?** Exploration on Shore, seeds 81-94, 14 runs (`experiments/agree-shore.ts`), fast-forward as a share of live:

| Measure | Share |
|---|---|
| Creatures alive | 1.08 |
| Creatures ashore | 1.25 |
| Food eaten in the water | 1.05 |
| Food eaten on land | 1.47 |
| Births | 0.97 |
| Starved | 0.89 |
| Eaten | 0.80 |
| Dried out | 1.87 (56 deaths against 30) |

So fast-forward makes land busier and more deadly than it is in live. This is a known fault, accepted for now.

## A hunter's chase, counted twice

Fast-forward starved too few creatures. Over 20 runs of Food web (seeds 9101-9120, `experiments/agree-starved.ts`) it starved 0.88 as many as live, and the gap lay in creatures that hunt: 0.78 per creature, against 1.01 for the rest. A hunter both closed in each second and might catch its prey from where it was, so its approach was counted twice. The chance is now halved.

On fresh seeds, 9141-9160 in Food web and 9161-9180 in Tidal pools, energy from prey came to 0.91 and 1.17 of live, where Tidal pools had been at 1.34. Starvation came to 0.89 and 0.96, so that gap is only partly closed.

## Field guide, fossils and time away

The page keeps 19 discoveries and the fossils of species that lasted 15 minutes, across restarts and scenarios. Ten of a fossil can be brought back, as an introduction. A habitat left running offers to play out the time since, from 5 minutes to 8 hours, and stops before an extinction. Nothing in `src/sim` knows of any of it.

A body feature first counted as discovered once five creatures had it. Mutation alone gave nearly every feature to five creatures within a minute, so now three tenths of the population must carry it.

## Repeats after land and the hunting fix

`experiments/again.sh`, first seed 9001, with the bars written in the script before the run.

| Check | Result |
|---|---|
| Shore: at least a tenth live on land | **Passed**, 20 of 20 (15 needed); between 37% and 70% did |
| Shore: those on land have 10 points more muscle than those in the water | **Failed**, 5 of 20 (15 needed) |
| Shore: survives | **Passed**, 20 of 20 |
| Tidal pools: a fifth more alive at low tide than at high | **Passed**, 9 of 10 (8 needed) |
| Hot springs: two fifths live beside a vent | **Passed**, 8 of 10 (8 needed) |
| Warm: bullied creatures end bolder than their untouched twins | **Passed**, 18 of 24 (18 needed) |
| Every scenario for an hour, five seeds each | **Passed**, nothing died out in 100 runs |

The main tests again, on fresh seeds and with their bars unchanged:

| Test | First seed | Result |
|---|---|---|
| Living water makes bodies grow | 9401 | **Passed**, 20 of 20 |
| Sand makes muscle evolve | 9421 | **Passed**, 20 of 20 |
| Darters make swimming evolve | 9441 | **Failed**, 12 of 20 (15 needed), as before |
| Warm and cold shape different bodies | 9501 | **Passed**, 20 of 20, and 20 of 20 for the reason expected |
| Species are named where they should be | 9601 | **Passed**: Warm 10, Food web 8 and Divided 10 of 10 (8 needed) |
| Splitting without a wall, warm to cold | 9621 | **Failed**, 13 of 20 (15 needed), as before |
| Splitting without a wall, one temperature | 9621 | **Failed**, 6 of 20 (15 needed); it had been 14 |

Creatures moved to other water (first seed 9701, an exploration without a bar): those that evolved in the same kind of water did better than outsiders in 50 of 96 comparisons, level in 36 and worse in 10.

So life settles on land readily, but does not need muscle to do it. Muscle wins when creatures are bred for crawling alone, so it does help them move; on this shore enough food grows within reach that moving faster pays for itself only sometimes. No setting was changed. The script itself stopped before its verdict, because it took a line of type declaration for a scenario; the runs were complete, and were judged by the same code afterwards.
