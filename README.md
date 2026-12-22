# Sim Engine

A browser evolution sandbox. One ancestor, a single cell, evolves separately in two habitats: warm and cold water to begin with.

To add a scenario, add an entry to `src/view/scenarios.ts`.

- `pnpm install`, then `pnpm dev`, and open the address it prints. Pick a scenario for each habitat, or open its settings to change it while it runs and to choose a seed. The address keeps the scenarios and seeds, but not other changes.
- `pnpm test` runs the tests.
- `experiments/formal.sh` repeats the warm/cold experiment (about 3 minutes, using 12 processes); give it a first seed, such as `201`, for fresh histories.

See [docs/design.md](docs/design.md) for the design and results, [GLOSSARY.md](GLOSSARY.md) for terms, and [docs/adr](docs/adr) for decisions.
