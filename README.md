# Creature Sim

A browser sandbox where life evolves in response to the water you give it. Two tanks start with the same single-celled ancestor. You shape each habitat, let time run, and see what kinds of body survive.

**[Play it in your browser](https://creature-sim.jeffory.dev/)**, with nothing to install.

![Two tanks side by side. In Divided, a glass wall parts warm water full of big-jawed, leafy creatures from cold water with pale furry ones. In Dunes, small red muscular creatures live over sand. Below are the population, causes of death and a chart of body size.](docs/screenshot.png)

Nothing is scripted. Mutations are random and never steered towards a useful result, so creatures grow leaves, muscle or insulation only when those pay off in their water. No two runs need end the same way.

## Run it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer, [pnpm](https://pnpm.io) and a browser with WebGL.

```sh
git clone https://github.com/jeffory/creature-sim.git
cd creature-sim
pnpm install
pnpm dev
```

Then open the address it prints.

## What you can do

- **Pick from 20 scenarios,** from plain warm water to reefs, hot springs, tidal pools, a tank split between warm and cold, and shores where life can leave the sea.
- **Change the water while it runs:** temperature, light, food, sand, currents, tides, seasons, acid, radiation, storms and more.
- **Use your hand.** Drop in food, strike with lightning, pet or bully creatures, or send them across to the other tank.
- **Watch or skip ahead.** Live moves every body with real physics. Fast-forward passes generations in minutes.
- **Read a body at a glance.** Jaws, leaves, fins, fur, limbs and shells are drawn from the cells a creature really has. Relatives share colours and markings. Switch to Cubes to see the exact cells.
- **See the wood for the trees.** Creatures that are alike and close together are drawn as one larger body with a count. Zoom in or click to see who is in it, or switch it off.
- **See what happened.** A chart follows how bodies change, and each tank tells its own story.
- **Fill the field guide.** It records what your creatures have achieved and keeps fossils of notable species, which you can bring back.
- **Come back later.** The page can play out the time you were away.

Both tanks are kept in your browser between visits. You can also save one to a file.

## Try these first

1. Fast-forward the opening pair, Divided and Reef, for an hour of their time. Then switch to Live and compare the two sides of Divided.
2. Remove the wall in Divided's settings and see who wins.
3. In Warm, choose Food, then Buried food, and keep dropping it. Only muscle can dig it out, so muscle evolves.
4. Open Tidal pools and watch life boom at low tide.
5. Fast-forward Shore and see who moves onto the land.

## For developers

It is written in TypeScript with [Three.js](https://threejs.org) for drawing and [Rapier](https://rapier.rs) for physics.

| Folder | What it holds |
|---|---|
| `src/sim` | The simulation, which runs without a browser |
| `src/view` | The page, the drawing and the scenarios |
| `test` | Tests: `pnpm test` |
| `experiments` | Repeatable evolution experiments, run from the command line |

- To add a scenario, add an entry to `src/view/scenarios.ts`.
- `pnpm build` checks the types and builds the page into `dist`.
- `experiments/living.sh 2001` tests whether bodies grow in living water, and `experiments/formal.sh 201` whether warm and cold water shape different bodies. Each takes a few minutes and up to 20 processes. The number is the first random seed; choose one that has not been used before.

Further reading: [design and results](docs/design.md), including the experiments that failed; the [glossary](GLOSSARY.md); the [decisions](docs/adr); and a [log of the latest round of work](docs/overnight.md).

## Licence

[MIT](LICENSE)
