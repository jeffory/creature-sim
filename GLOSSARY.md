# Sim Engine

A browser-based evolution sandbox and idle game. The player shapes environments; populations of voxel creatures adapt to them through mutation and survival.

## Language

### Life

**Creature**:
A single living individual with one body, from its birth to its death. A creature never evolves; its population does.
_Avoid_: Organism, animal, monster, "the cell" (for a multi-voxel individual)

**Cell**:
One functional voxel of a creature's body. The first creature in a habitat is made of exactly one.
_Avoid_: Block, body part

**Core Cell**:
The cell a creature grows from. Losing it kills the creature.
_Avoid_: Heart, brain, nucleus

**Tissue**:
The kind of a cell, such as muscle, armour or insulation, which fixes what it does and what it costs to keep alive.
_Avoid_: Cell type, material, organ

**Feature**:
A group of touching cells of one tissue that grew together and are drawn as one recognisable thing, such as a fin, a leaf or a pair of jaws. It only shows what the cells already are.
_Avoid_: Body part, organ, trait

**Looks**:
How a creature is drawn, built from its features and its inherited traits. Nothing in the simulation depends on them.
_Avoid_: Skin, model, appearance gene

**Genome**:
The heritable description a creature is born with and passes on, with mutations, to its offspring.
_Avoid_: DNA, stats, build

**Growth**:
The development of a creature's body from one cell to its adult form, as its genome directs.
_Avoid_: Evolution, levelling up

**Temperament**:
A creature's inherited boldness, aggression and sociability.
_Avoid_: Mood, personality, behaviour

**Instinct**:
An inherited tendency to respond to something sensed, such as approaching food or fleeing larger creatures.
_Avoid_: AI, brain, behaviour

**Restraint**:
The inherited reluctance of a creature to swallow others that smell related to it. It is a tendency, not a ban on cannibalism.
_Avoid_: Loyalty, friendliness

**Scent**:
An inherited mark that drifts slightly at each birth, so close relatives smell alike. It does nothing else.
_Avoid_: Smell of food, team, tribe

**Rhythm**:
The inherited speed, strength and timing with which a joint's muscles move. Instinct sets where a creature goes; rhythm sets how.
_Avoid_: Gait (the visible result), animation

**Trial**:
A short physical test of a body design that measures its abilities.
_Avoid_: Simulation, benchmark, fitness test

**Ability**:
How fast and how efficiently a body design moves in a given way, as measured by a trial.
_Avoid_: Stat, skill

**Species**:
A branch of the family tree that has lasted beside the rest and lives or is built differently, recognised and named by observation. It does not restrict who may do what.
_Avoid_: Breed, type, class

**Population**:
All the living creatures in one habitat.
_Avoid_: Colony, swarm

**Extinction**:
The death of a population's last creature. It ends the population, not the game.
_Avoid_: Game over, loss

**Fossil Record**:
The lasting history of past creatures and their ancestry, from which an ancestor can be reseeded. It survives extinction.
_Avoid_: Save, archive, graveyard

**Flora**:
Simple plant-like food that grows from light and nutrients and does not evolve. A creature that absorbs light is still a creature, not flora.
_Avoid_: Plant, vegetation

**Swallowing**:
Eating another living creature whole, possible only when it is clearly smaller.
_Avoid_: Attack, bite, combat

**Biting**:
Tearing cells off another living creature. The wounded creature can survive and regrow them.
_Avoid_: Swallowing (which is whole), combat

**Cold Blood**:
The ability to let the body cool and live more slowly, instead of spending energy to stay warm. How warm a creature keeps itself is inherited.
_Avoid_: Hibernation, cold-blooded species

**Spore**:
A dormant copy of a creature from a habitat's past that may hatch at any time, even after extinction.
_Avoid_: Egg, seed (which is a habitat's random history), respawn

**Gape**:
How wide a creature's mouth opens, which is inherited. A wide gape swallows bigger prey but wastes drifting food.
_Avoid_: Mouth size, bite, jaw

**Hunter** and **Grazer**:
Informal names for creatures with a wide or narrow gape. They describe what a creature mostly eats and are never assigned.
_Avoid_: Predator class, herbivore, carnivore

**Shoal**:
Creatures that are alike and close together, drawn as one larger body. It exists only in the picture; its members live, feed and breed on their own.
_Avoid_: Colony, herd, group of cells, species (which may have many shoals)

### World

**Habitat**:
A self-contained environment holding one population, isolated from every other habitat.
_Avoid_: World, level, biome, tank

**Pressure**:
Any condition of a habitat that makes some creatures likelier to survive and reproduce than others, whether or not the player caused it.
_Avoid_: Challenge, difficulty

**Hazard**:
A pressure that directly damages creatures.
_Avoid_: Disaster, attack

**Weed**:
Clumps rooted in a habitat that only the smallest creatures can enter, sheltering them and the food inside. It is scenery, neither eaten nor evolving.
_Avoid_: Flora (which is food), plant, cover

**Tough Plant**:
Flora that only a strong enough body can tear loose. The tougher it is, the more energy it holds.
_Avoid_: Weed (which is shelter), tree

**Vent**:
A hot spring in the floor that warms the water near it and from which food rises.
_Avoid_: Volcano, heater

**Wall**:
Glass that parts the two halves of a habitat, so that each half evolves alone until it is lifted.
_Avoid_: Barrier, border

**Land**:
Ground that rises out of the water on one side of a habitat. Creatures weigh something there, and tails are no use.
_Avoid_: Island, beach (which is only its gentle edge)

**Drying**:
The loss of moisture by a creature out of the water. One that dries out completely dies; going back into the water restores it.
_Avoid_: Thirst, dehydration

**Crawling**:
Moving over ground by pushing with muscle. It is an ability of its own, measured by its own trial.
_Avoid_: Walking, swimming

**Contrast**:
How much warmer one side of a habitat is than the other.
_Avoid_: Gradient (which is from bottom to surface), season

**Current**:
A steady flow across a habitat that brings food in on one side and carries off whatever reaches the other.
_Avoid_: River (the name of a scenario), wind

**Tide**:
The slow, regular fall and rise of the water. It returns by itself and is the same every time, unlike an upheaval.

**Upheaval**:
A passing spell of trouble or plenty, such as a cold snap or a feast, that strikes a habitat at random or at the player's bidding.
_Avoid_: Disaster, event, weather

**Bloom**:
A spell of plentiful food, followed by a scarce one.
_Avoid_: Season (which changes temperature), harvest

**Living Water**:
A habitat with cold blood, light, tough plants and biting, where creatures can make a living in several ways.
_Avoid_: Food web (the name of a scenario)

**Scenario**:
A named starting point that sets a habitat's conditions in one pick. Its conditions can still be changed afterwards.
_Avoid_: Preset, level, map

### Time

**Live**:
Time passing at watching speed, with creatures moving by real physics. Handling is possible only in live time.
_Avoid_: Real time, play mode

**Fast-Forward**:
Time passing far faster than live, with creatures relying on their measured abilities.
_Avoid_: Skip, offline mode

**Time Away**:
The capped span of absence that can be played out in fast-forward when the player returns. It is offered, never automatic, and pauses before any extinction.
_Avoid_: Offline progress, idle time

### Player acts

**Introduction**:
The deliberate move of creatures from one habitat into another.
_Avoid_: Migration, invasion, transfer

**Newcomer**:
A creature that came by an introduction. Its descendants are its **line**; everyone else is a native.
_Avoid_: Invader, immigrant

**Feeding**:
Food that the player drops into the water by hand. Anyone nearby may take it; it is not given to a chosen creature.

**Handling**:
The player's direct contact with a creature and everyone near it, either petting or bullying. It is a pressure, never an edit to the creature's genome.
_Avoid_: Training, taming

**Mood**:
How calm or stressed a creature is after being handled. It soon fades and is never inherited.
_Avoid_: Temperament, which is inherited

### Progress

**Discovery**:
The first time any of the player's creatures achieves something notable, such as leaving the water. It is recorded in the field guide.
_Avoid_: Achievement, quest, level

**Field Guide**:
The player's collected record, across habitats, of discoveries and of the fossils of notable species.
_Avoid_: Fossil Record (which holds ancestry), codex

**Story**:
The running account of what happened in one habitat, both what evolved and what the player did.
_Avoid_: Log, news feed, field guide (which collects across habitats)

**Sand**:
A floor in which some of the food lies buried. Only muscle can dig it out, and deeper food is richer.
_Avoid_: Dirt, sediment

**Darter**:
Food that swims away from any creature that comes near. Faster darters are richer. It is part of the habitat and does not evolve.
_Avoid_: Fish, prey (which is another creature), fry
