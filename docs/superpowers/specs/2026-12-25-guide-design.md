# Field guide, fossil record and time away

Written 2026-12-25, overnight, when asked to add whatever is missing. Not yet approved by the user. One branch, one pull request.

## Why

Everything the player sees is lost at a restart, and nothing marks what has been achieved or gives a reason to try another scenario. The glossary has named a fossil record and time away since the start, but neither was built.

## What the player gets

- **Field guide**, a button beside the switch for looks. It opens a window with two pages.
  - **Discoveries**: about twenty things evolution can do, such as growing eyes, living by hunting or settling on land. Each shows where it was first seen, or a hint until then. A short notice appears when one is made.
  - **Fossils**: every species that lasted 15 minutes in any habitat, with a portrait, how it lived and when. Ten of them can be brought back into either habitat, even after an extinction.
- **Time away.** A habitat that was running when the page was closed offers to play out the time since, up to 8 hours. It stops before an extinction, and afterwards tells what happened.

## How it works

- Each session notes which discoveries its habitat has made. The page keeps the first of each in the browser, across restarts and scenarios.
- Each species keeps the genome of a typical member. The page reads species from the saves it already makes every 10 seconds, so nothing more is sent.
- Bringing back a fossil is an introduction, like sending creatures across: ten adults, spread out, marked as newcomers. It never edits a genome (ADR 0002).
- Time away runs in fast-forward. Every minute of it the session keeps a copy, and if everyone dies it goes back to the copy and stops there.
- Nothing in `src/sim` may read any of this.

## Approaches

1. **Keep the guide on the page, fed by the sessions** (chosen). It outlives restarts and needs no server.
2. Keep it inside each habitat. Simpler, but a restart would lose it, which is the fault to be mended.
3. Play out time away without asking. True to the glossary, but it takes minutes of a busy processor, so it is offered instead.

## Not in this

Accounts, sharing, rewards or anything that changes how creatures evolve.
