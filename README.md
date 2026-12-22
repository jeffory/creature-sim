# Sim Engine

A browser evolution sandbox. This is the first prototype: one ancestor, a single cell, evolving separately in warm and cold water.

- `pnpm install`, then `pnpm dev`, and open the address it prints. Add `?seed=2` for a different history.
- `pnpm test` runs the tests.
- `experiments/formal.sh` repeats the warm/cold experiment (about 3 minutes, using 12 processes); give it a first seed, such as `201`, for fresh histories.

See [docs/design.md](docs/design.md) for the design and results, [GLOSSARY.md](GLOSSARY.md) for terms, and [docs/adr](docs/adr) for decisions.
