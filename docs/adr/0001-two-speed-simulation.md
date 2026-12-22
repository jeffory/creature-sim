# Two-speed simulation: live physics and measured abilities

We want movement to evolve through real physics, but the game must also cover hours of absence. A rough benchmark (Rapier, one thread, Node) ran 100 creatures of 12 jointed parts at only about 1.2× real time, so replaying time away in full physics is not feasible. Watched habitats therefore run full physics, while fast-forward and time away use a cheaper simulation driven by each body design's abilities (speed and energy cost of swimming, walking and climbing), measured in a short physics trial.

## Considered Options

- **Full physics everywhere**: most faithful, but cannot catch up after an absence.
- **Computed movement everywhere**: fastest, but gaits would no longer evolve.

## Consequences

- Fast-forward is an approximation: advantages that arise only in particular physical encounters can be missed.
- The two modes can drift apart, so they must be compared regularly, and selection should favour the same bodies in both.
