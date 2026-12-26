# Hexon: design sheet (owner brief 26/12/2026)

Id `wraithwitch`, kit `wraithwitch-kit`, AI `wraithwitch-ai`. The brief and the owner's picture are in `docs/references/wraithwitch/`. Original character; all art is drawn by the game.

## Identity and look
An aggressive close-range brute who happens to be a witch: chains, hexes and fists, never a caster at a distance. Pointed hood over an empty black opening, layered black
coat with ragged tails, a line of antique gold on every edge, pointed shoulder pads, crossed chest straps, belt, scarf, banded gauntlets and boots. Broad and muscular under
the coat, clearly stronger than the Sorcerer (owner, 26/12/2026). Model `assets/models/witch.bin` from `battleCoat()` in `scripts/models/roster.mjs`; skin `witch` in `premium-model.ts`.

Movement identity: the `binder` stance (low, one open hand reaching, one fist at the hip), a prowling walk, a shoulder-first run. Select routine: hauls in a chain hand over hand, then stamps.

## Kit
Numbers live in `src/data/abilities/wraithwitch.ts`, `twin-reapers.ts` and `src/data/characters/wraithwitch/`.

| Slot | Ability | Counter-play |
|---|---|---|
| Tap / Heavy | Jab, hook, boot, knee; tombstone swing | Heavy is slow |
| a1 | Hexbreaker: brands the nearest enemy, rushes in, two blows and a two-fisted finish that sets the hex off | Keep out of reach, dodge the rush |
| a2 | Soul Snatcher: a chain hook hauls whoever is lighter (a lighter enemy to him, him to a heavier one), ending in his spinning kick | Dodge; guard toward him turns it; stand behind a wall |
| a3 | Gravebound Chains: chains run under the floor and hold whoever stands on the spot | Walk, dodge or jump clear once the spot is set |
| a4 | Twin Chain Reapers: two chain blades with four swings of their own | Keep away until they run out |
| a5 (spare) | Hexbound Pursuit: a hex bolt that drags him to whoever it marks for a flying knee | Dodge the bolt |
| Ultimate | Eclipse of the Damned: a seal opens under him, everyone still inside when the count ends is chained, lifted and slammed | Leave the seal during the count |

## Rules worth knowing
- `src/abilities/witch-world.ts` runs the chains. A KO of his frees everyone he holds. Unmovable fighters are not dragged or lifted. The ultimate hits each captive once.
- Online: the server's casts are sent as plain views under seat numbers; clients only draw them.

## Balance assumptions (PROVISIONAL, OQ-05)
Average speed and health, high defence, low avoidance. The stat figures satisfy the roster tests. Win rates against the roster have not been measured.
