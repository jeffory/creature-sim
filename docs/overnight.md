# The night of 22–23 December 2026

Everything is on the `overnight` branch. Nothing was pushed. `prototype` is what you last saw.

## What changed

- **Bodies grow now.** In the new Food web scenario they reach about 12 cells instead of 2. In the final test all 20 populations grew at least about three times bigger than in plain water, and none died out.
- **There are several ways to live.** Some creatures grow leaves and bask, some bite others, and some graze. Each habitat's panel shows the split.
- **The viewer has 18 scenarios, and settings you can change while it runs.** You can also strike with lightning.
- **Creatures evolve to swim, even in plain warm water.** That appeared once I corrected fast-forward, which had undervalued swimming. Darters, food that flees, add only a little: in the latest repeat they raised the share of tails in 19 of 20 pairs, but in only 4 by the 10 points my test required (15 were needed), so that test **failed**. It has failed in every repeat since that correction, and this was its lowest score. *Shoals* has them.
- **Reef and Seabed are the liveliest habitats.** They mix light, plants, darters and hunting, and Seabed adds deep sand. In a survey of the 17 scenarios there were then, only Radioactive held as many kinds of body: about 12 each, against 9 in Chaos.
- **You can introduce creatures from one habitat to the other.** Click a creature, then send it across, alone or with up to nine of its nearest relatives. The story tells whether their line took over or died out.
- **Creatures adapt to their own water, though not overwhelmingly.** I moved ten creatures at a time between Warm, Cold, Shoals and Reef. Those from the same kind of water beat outsiders in 50 of 96 match-ups, lost 13 and drew 33.
- **The chart shows what was done and when.** Bars above the lines mark upheavals, settings you changed, lightning and creatures moved. Point near one to read what it was.
- **Creatures push past each other** in live, instead of passing through. The *Solid bodies* switch turns it off.
- **Sand is in, and it makes muscle evolve.** Some food lies buried, and only muscle can dig it out. In *Dunes*, muscle grew from 2% to 38% of the body, in 20 of 20 pairs of runs. *Seabed* is a rich habitat over deep sand, where muscle reaches 18% of the body, against 3% in Reef.
- **There are tides.** In *Tidal pools* the water drains to a shallow pool and fills again every 20 minutes. Low tide is the good time there: more light reaches the leaves, and in all 10 test runs at least 20% more creatures were alive than at high tide. Tall plants are left standing dry, out of reach.
- **You can drop food in by hand.** Choose Food next to Lightning, then click in the water. Each click drops 25 pieces. It works at any speed, and keeps a starving population going. Regular feeding nearly doubled a hungry population and drew it to wherever I fed it, in 20 of 20 test runs. Loose food did not change which bodies evolved.
- **You can choose what to drop, and so breed for muscle.** Besides loose food there are plants, buried food and darters. With regular buried food, muscle rose from about 3% of bodies to 36%, and by at least 10 points in 20 of 20 test runs, and in 19 of 20 in live. Plants gave stronger mouths in 14 of 20, just short of the 15 my test required, so that **failed**; in live it was 7 of 20. Darters changed little.
- **Creatures sent across now arrive spread out.** Arriving in a bunch, they starved each other and lost a fifth of their share within minutes, even in water they suited. With a fair start, creatures from the same kind of water usually do better than outsiders.
- **You can pet and bully creatures.** Click one while in live. Bold creatures are calmed by petting, and timid ones are frightened by it. One player's touches are too few to tame a whole population. A robot making eight a second did it. *To decide:* should a touch reach everyone nearby?
- **Habitats survive a reload.** The page keeps both in the browser every 10 seconds while time runs, and when you pause. Settings can also save one to a file, or open a file on either side. To begin again, use Restart or New seed.
- **Each habitat tells its story.** Choose Story next to the chart to read what happened: which body parts caught on, crashes, upheavals and what they cost, and what you changed.
- **New environment modifiers:** tides, light, tough plants, seasons, blooms, radiation, acid, lightning storms, spores, weed, hot vents, currents, a glass wall, warm and cold sides, and upheavals.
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
- Fast-forward gave creatures too little food when they were few, and fed ones that would have starved in live. I corrected both and repeated every main test. All passed except darters.
- That correction broke something else: creatures drawn strongly to light stopped hunting in fast-forward. A review caught it, and I fixed it and repeated the main tests again, with the same outcome.
- Fast-forward creatures were still too clumsy at finding food in a crowd, which cost Food web and Reef a fifth to a third of their births. I corrected that last, and repeated the main tests once more. All passed except darters.
- That correction changed Tough garden for the better: bodies there now grow to about 6 cells instead of 2 or 3, with strong mouths for its tough plants. River still varies widely from run to run.
- Four reviews by fresh eyes found 38 faults in the night's code, the last eight mostly small ones in aiming at low tide, the keyboard and the story. All are fixed.
- Details of every run, including the failures, are in [design.md](design.md#living-water-passed).

## Still weak

- Muscle is rare without sand, and tails are rare in River, where I had hoped currents would favour them.
- Without a wall, populations rarely split into separate species.
- In settled populations, fast-forward now finds 0.95 to 1.04 times as much food as live. Artificial crowds of identical creatures find up to 43% too much, and grazers drawn fairly strongly to light 69% too much.
- Creatures still pass through plants and weed, though no longer through each other.
