# The night of 22–23 December 2026

Everything is committed on the `overnight` branch. Nothing was pushed. `prototype` is what you last saw.

**In short:** creatures now grow real bodies and make a living in several ways, there are 18 scenarios and many more ways to shape the water, and you can feed, strike, pet and move creatures yourself. All 242 tests pass. One experiment still fails: food that flees does not do enough to make creatures evolve swimming.

## Try these first

1. **See two species.** The page opens on Divided and Reef. Fast-forward for an hour, then switch to Live. The two sides of Divided should look different.
2. **Let them meet.** Remove the wall in Divided's settings and see who wins.
3. **Breed for muscle.** In Warm, choose Food, then Buried food, and drop some every few seconds of fast-forward.
4. **Watch the tide.** Open Tidal pools and fast-forward. Life booms at low tide.
5. **Cause trouble.** Unleash a cold snap from a habitat's settings. It usually kills about two thirds of a settled population.
6. **Read what you missed.** Fast-forward Unsettled for an hour, then choose Story.
7. **Send creatures across.** Click one in Reef, send it with its relatives, and follow their line in the story.

## Choices to check

Each is easy to undo.

| Decision | Why | To change it |
|---|---|---|
| The page opens on Divided and Reef, not Warm and Cold | They are more interesting to watch | `DEFAULT_PAIR` in `src/view/scenarios.ts` |
| The first creature does not hunt; hunting must evolve | Populations that began as cannibals died out in half the runs | `hunt` in `ancestor()`, `src/sim/genome.ts` |
| Prey is slow to digest | Fast digestion let hunters wipe out everyone | `TOUGHNESS` in `src/sim/hunting.ts` |
| Leaves shade only their neighbours, and creatures find food and prey only near them | Otherwise everyone crowds into one corner at no cost | `PLOT` and `PATCH` |
| The richer scenarios mutate 2.5 times as fast as usual | Bodies grow bigger, and dull runs are rarer | `LIVING` in `src/view/scenarios.ts`, or the Radiation slider |
| Vents add 14° unless changed | Hotter vents were death traps | The slider, or `TANK` in `src/sim/habitat.ts` |

Mutation is never steered towards a useful result, so the rule in ADR 0002 still holds.

## What is new

**Creatures**

- **Bodies grow.** In living water they reach about 17 cells, against 2 in plain water.
- **There are several ways to live:** basking with leaves, biting others, grazing and drifting. New tissues are leaf, armour and spike.
- **They evolve to swim, even in plain warm water.**
- **They push past each other** in live instead of passing through. The *Solid bodies* switch turns that off.

**Habitats**

- **New modifiers:** light, tough plants, sand, darters (food that flees), weed, seasons, blooms, tides, currents, hot vents, radiation, acid, lightning storms, spores, a glass wall, warm and cold sides, and upheavals. All can be changed while time runs.
- **Reef and Seabed are the liveliest** for watching. Radioactive holds the most kinds of body.

**Your hand**

- **Food:** loose food, plants, buried food or darters. Loose food saves and gathers a hungry population. Only buried food reliably changes how bodies evolve.
- **Lightning, petting and bullying.** A touch reaches everyone near the creature you click.
- **Sending creatures across**, alone or with up to nine relatives.

**The page**

- **Species have names and colours.** The Species tab shows who split from whom and how each lives, and the Species switch paints every creature in the colour of its own.
- **Each habitat tells its story**, and the chart marks what you did and when.
- **Habitats survive a reload,** and can be saved to a file and opened again.

## What the tests showed

Each bar was set before the test ran.

| Question | Result |
|---|---|
| Does living water make bodies grow? | **Passed**, 20 of 20, none died out |
| Do warm and cold water shape different bodies? | **Passed**, 20 of 20 |
| Does sand make muscle evolve? | **Passed**, 20 of 20 |
| Does Seabed grow more muscle than Reef? | **Passed**, 10 of 10: 23% of the body against 2% |
| Are more creatures alive at low tide? | **Passed**, 10 of 10 |
| Do creatures gather at hot vents? | **Passed**, 10 of 10 |
| Does dropping buried food breed muscle? | **Passed**, 20 of 20 in fast-forward and 19 of 20 in live |
| Does dropping plants breed mouths? | **Failed**, 14 of 20 in fast-forward and 7 of 20 in live; 15 needed |
| Does dropping darters breed tails? | **Failed**, 5 of 20; 15 needed |
| Does bullying once a second change temperament? | **Passed**, 19 of 24; 18 needed. They become bolder, not more timid |
| Does petting once a second? | **Failed**, 16 of 24; 18 needed |
| Do darters in the water make swimming evolve? | **Failed**, 5 of 20 when last repeated; 15 needed. They help a little, but creatures already swim without them, and tails can hardly get faster |

Creatures also do better in the kind of water they evolved in: they beat outsiders in 60 of 96 match-ups and lost 11. That was an exploration, without a bar.

## Still weak

- Muscle is rare without sand. Tails are rare in River, where I had hoped currents would favour them, and River varies widely from run to run.
- Without a wall, populations do split into separate branches that live differently, but only in 7 to 14 of 20 runs. The bar was 15.
- Fast-forward matches live well in settled populations, finding 0.95 to 1.04 times as much food. It is too generous in two artificial cases: crowds of identical creatures, by up to 43%, and grazers drawn fairly strongly to light, by 69%.
- Fast-forward starves about 18% fewer creatures than live, and in Tidal pools hunters gain about a third too much. Births now match, at 0.94 to 1.09 of live.

## What went wrong on the way

- An early 20 out of 20 was worthless, because hunting was far gentler in fast-forward than in live. I threw it out and fixed the mismatch.
- Fast-forward got feeding wrong three times. Each time I corrected it and repeated the main tests. Only darters stopped passing, because their earlier passes had relied on the first mistake.
- Creatures sent across used to arrive in a bunch and lost a fifth of their share within minutes. They now arrive spread out.
- Four reviews by fresh eyes found 38 faults. All are fixed.

Every run, including the failures, is recorded in [design.md](design.md).
