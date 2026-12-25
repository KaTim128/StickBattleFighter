# Mimic: design sheet (owner briefs 24/12/2026 and 25/12/2026)

An elderly shapeshifter. Id `mimic`, kit in `src/data/abilities/mimic.ts`. Original art; the owner's picture sets the old man's look.

## Original form
A hunched old man with a round, featureless head (no eyebrows), a long white beard and a staff: 700 health, very slow and weak on purpose. He has no animal abilities as himself; his four buttons only turn him into an animal.

## Forms
Each form lasts exactly 15 s (knockdowns included), with its own health, speed, attacks and three abilities. When its health runs out, or the time does, he is the old man again with the health he had.

| Animal | Health | a1 | a2 | a3 |
|---|---|---|---|---|
| Gorilla | 350 | Double Fist Crush | Primal Crash | Wild Haymaker |
| Panther | 200 | Predator Rush | Rending Claws | Hunter's Leap |
| Crocodile | 250 | Death Roll | Tail Sweep | Predator Lunge |
| Eagle | 150 | Wing Blast | Aerial Rake | Sky Reposition |
| Bear (spare) | 300 | Crushing Bite | Rampaging Rush | Ground Pound |

- Cooldowns belong to the slot, are shared by all animals and carry over between transformations.
- A transformation cannot cancel damage, escape a hold or give protection.
- Ultimate, Stolen Persona: an exact copy of the foe.

## Computer play
It picks the animal by distance, foe and health, spaces its abilities and saves the change for when it is free (`brains.ts`).

## Basic attacks (owner, 25/12/2026, TD-417)

- Gorilla: moves on all fours; taps are punches with alternate fists, standing; heavy smashes both arms down in front of him and stops above the floor.
- Bear and panther: taps are swipes with alternate paws; heavy is a swipe with both.
- Crocodile and eagle: unchanged (bite and tail; talons).
- No Punch Clash while he is an animal.
- Death Roll: the opponent is held across the jaws and turned four times with the crocodile, then slammed down.
