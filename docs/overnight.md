# The night of 22–23 December 2026

Everything is on the `overnight` branch. Nothing was pushed. `prototype` is what you last saw.

## What changed

- **Bodies grow now.** In the new Food web scenario they reach about 12 cells instead of 2. In the final test all 20 populations grew at least about three times bigger than in plain water, and none died out.
- **There are several ways to live.** Some creatures grow leaves and bask, some bite others, and some graze. Each habitat's panel shows the split.
- **The viewer has 15 scenarios, and settings you can change while it runs.** You can also strike with lightning.
- **Creatures can evolve to swim.** The new Shoals scenario has darters, food that flees, and the fastest is the richest. Tails spread through most populations there. The test needed 15 of 20 pairs and got 15, then 16 when repeated after a fix.
- **Reef is the liveliest habitat so far.** It mixes light, plants, darters and hunting. About 15 to 20% of its creatures live by hunting, against 4% in Chaos, and it holds nearly twice as many kinds of body.
- **You can introduce creatures from one habitat to the other.** Click a creature, then send it across, alone or with up to nine of its nearest relatives. The story tells whether their line took over or died out.
- **Creatures really do adapt to their own water.** I moved ten creatures at a time between Warm, Cold, Shoals and Reef. Those from the same kind of water beat outsiders in 67 of 96 match-ups and lost 6.
- **Sand is in, and it makes muscle evolve.** Some food lies buried, and only muscle can dig it out. In *Dunes*, muscle grew from 2% to 38% of the body, in 20 of 20 pairs of runs. *Seabed* is a rich habitat over deep sand. It is about as varied as Reef, and muscle takes off there only now and then.
- **You can pet and bully creatures.** Click one while in live. Bold creatures are calmed by petting, and timid ones are frightened by it. One player's touches are too few to tame a whole population. A robot making eight a second did it. *To decide:* should a touch reach everyone nearby?
- **Habitats survive a reload.** The page keeps both in the browser every 10 seconds while time runs, and when you pause. Settings can also save one to a file, or open a file on either side. To begin again, use Restart or New seed.
- **Each habitat tells its story.** Choose Story next to the chart to read what happened: which body parts caught on, crashes, upheavals and what they cost, and what you changed.
- **New environment modifiers:** light, tough plants, seasons, blooms, radiation, acid, lightning storms, spores, weed, hot vents, currents, a glass wall, warm and cold sides, and upheavals.
- **New tissues:** leaf, armour and spike.

## Worth trying first

1. Open the page. Divided and Reef start side by side. Fast-forward for an hour, then switch to Live. The two sides of Divided should look like different species.
2. Remove the wall in Divided's settings and see who wins. Then set Warm and cold sides to Off.
3. Open a habitat's settings and unleash a cold snap. It usually kills about two thirds of a settled population.
4. Pick Hot springs and watch creatures crowd round the vents. Then raise the heat of the vents until it kills them.
5. Fast-forward Unsettled for an hour, then choose Story to see what you missed.
6. Click a creature in Reef and send it with its relatives to the other side. Fast-forward, then read the story to see how they fared.
7. In Chaos, turn spores off. Most populations die out without them.

## Decisions to check

Each of these is easy to undo.

| Decision | Why | To change it |
|---|---|---|
| The page opens on Divided and Reef, not Warm and Cold | They are more interesting to watch | `DEFAULT_PAIR` in `src/view/scenarios.ts` |
| The first creature no longer hunts; hunting must evolve | Populations that began as cannibals died out in half the runs | `hunt` in `ancestor()`, `src/sim/genome.ts` |
| Prey is slow to digest | Fast digestion let hunters wipe out everyone | `TOUGHNESS` in `src/sim/hunting.ts` |
| Leaves shade only their neighbours, and creatures find food and prey only near them | Everyone was crowding into one corner at no cost, and live already worked this way | `PLOT` and `PATCH` |
| Food web, Chaos, Dusk and Unsettled mutate 2.5 times as fast as usual | Bodies grow bigger, and dull runs are rarer | `LIVING` in `src/view/scenarios.ts`, or the Radiation slider |
| Vents add 14° unless changed | Hotter vents were death traps | The slider, or `TANK` in `src/sim/habitat.ts` |

No mutation is ever steered towards a useful result, so the rule in ADR 0002 still holds.

## What went wrong

- An early 20 out of 20 result was worthless, because hunting in fast-forward was far gentler than in live. I threw it out and fixed the mismatch.
- A later run failed, with 4 of 20 populations extinct. The cause was a flaw in my cold-blood rule that overheated most of the founders.
- Two reviews by fresh eyes found 23 faults in the night's code. All are fixed and tested, and the main results were repeated afterwards.
- Details of every run, including the failures, are in [design.md](design.md#living-water-passed).

## Still weak

- Muscle is rare everywhere, and flagella are rare outside Shoals. Basking and drifting pay better than swimming. I added currents to change that, and they did not clearly help.
- Without a wall, populations rarely split into separate species.
- Fast-forward and live find slightly different amounts of food: typically within 6% of each other, but 15% less in fast-forward when the light is dim.
- Creatures still pass through each other.
