# The night of 25 December 2026

Nothing is merged or published. The work is on three branches, each built on the one before: `species` (already a pull request), `shore`, then `guide`. The round before this one is in [overnight-2026-12-23.md](overnight-2026-12-23.md).

**In short:** there are now tanks with land and water, a field guide that outlives restarts, and time away that can be played out. The page was reworked after independent visual reviews. All 327 tests pass.

## Try these first

1. **Watch life leave the sea.** Pick Shore, fast-forward for twenty minutes, then switch to Live.
2. **Click a creature.** The rest fade, so that you can follow it.
3. **Open the field guide**, then Species record, and bring back a species that died out.
4. **Leave it running, close the page and come back** after five minutes or more. It offers to play out the time.
5. **Open it on your phone.** The tanks stand one above the other now.

## What is new

- **Land.** Two scenarios, Shore and Sandy coast, and a "Dry land" slider everywhere. Creatures dry out ashore and must crawl. Eyes are a new kind of cell.
- **Field guide.** 19 discoveries, and a record of species that lasted 15 minutes.
- **Time away.** From 5 minutes to 8 hours, offered and never forced. It stops before everyone dies.
- **Fast-forward hunts more fairly.** It had counted a hunter's approach twice.
- **The page.** A welcome, clearer water, a marker you can see, reports that explain an extinction, and a real phone layout.

## Choices to check

I made these without you. Each is easy to undo.

| Decision | Why | To change it |
|---|---|---|
| A field guide and time away were the missing features | The glossary had named both from the start | They are the `guide` branch; leave it unmerged |
| Time away is offered, not automatic | It keeps the processor busy for minutes | `homecoming.ts` |
| Water at 18° is blue-green, not orange | Reviewers thought creatures hung in air | `waterColour` in `scenery.ts` |
| Species no longer come in orange or bright blue | Those colours stand for the two habitats | `HUES` in `families.ts` |
| The page still opens on Divided and Reef | I left it as it was; Shore might be a livelier first sight | `DEFAULT_PAIR` in `scenarios.ts` |

## What the tests showed

Each bar was set before the run, on seeds not used before.

| Question | Result |
|---|---|
| Does life settle on land? | **Passed**, 20 of 20 |
| Does land breed muscle? | **Failed**, 5 of 20; 15 needed |
| Does everything survive an hour in all 20 scenarios? | **Passed**, 100 of 100 |
| Do bodies still grow, does sand breed muscle, do warm and cold differ? | **Passed**, 20 of 20 each |
| Do tides, vents, bullying and naming species still work? | **Passed** |
| Do darters breed swimming? | **Failed** again, 12 of 20 |
| Do species split without a wall? | **Failed** again, 13 and 6 of 20 |

## The reviews of the page

Three independent reviewers scored screenshots of every screen without knowing what the page was for: 5, then 6, then 6 out of 10. Their list of faults was fixed each time, but I stopped short of the 8 I was aiming for, because what is left is yours to decide:

- **Crowds.** With 150 creatures in a tank, nobody can be told apart from the default distance. All three said so. Fewer or larger creatures, one tank at a time, or a camera that follows somebody would each help, and each changes what the page is. *Since then:* creatures that are alike are drawn as one; see the [design of shoals](superpowers/specs/2026-12-25-shoals-design.md).
- **It looks like a dashboard.** Two fifths of the screen are figures. Hiding them until asked for would make it feel more like a game.
- **Phones.** Creatures are still only a few pixels long. Showing one tank at a time would double them.

## Still weak

- Fast-forward makes land busier and deadlier than Live does: 1.25 times as many ashore, and nearly twice as many drying out.
- Fast-forward still starves about a tenth fewer creatures than Live in Food web.
- Shore fast-forwards at about two thirds of the speed of other tanks.

## Needs you

- Merge `species`, then `shore`, then `guide`, and publish with `pnpm build` and `wrangler deploy`.
- Turn on automatic builds in Cloudflare, if you want merging to publish.
- Try it on a real phone. I only had a phone-sized window.

Every run, including the failures, is in [design.md](design.md).
