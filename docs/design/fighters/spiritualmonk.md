# Spiritual Monk: design sheet (owner brief 26/12/2026)

Id `spiritualmonk`, kit `spiritualmonk-kit`, AI `spiritualmonk-ai`. The brief and the owner's picture are in `docs/references/spiritual-monk/`. Original character; all art is drawn by the game.

## Identity and look
A shaven monk with a plain light face who floats cross-legged inside a clear jade barrier and lets spirits fight for him. A little muscular, physically stronger-looking than the
Sorcerer. When the barrier breaks he comes down onto his feet and fights with tiger claws until it forms again.

Movement identity: a seated glide, never a walk, while the barrier stands. Select routine and finisher are his own.

## The barrier (`src/combat/ward.ts`)
One layer. The first blow that reaches him breaks it, staggers him and **sends every spirit away**; the layer soaks up part of that blow. It forms again after a spell without being hit
(figures in `stats.json`, `ward`). Sanctuary and the ultimate lay more layers over it for a while: each stops one blow, and they never add up when cast again.

## Kit
| Slot | Ability | Counter-play |
|---|---|---|
| Tap / Heavy | Tiger claws; a two-handed tiger pounce | He has to come close |
| a1 | Jade Monkey King; the same button again sends him the way the monk faces, free | Get past him and hit the monk once |
| a2 | Jade Palm: a great open hand that drives the enemy far back for little damage | Dodge it; heavy fighters move less |
| a3 | Guardian Intercept: a two-shield spirit between him and the nearest threat | Go round it; heavy pressure breaks its guard |
| a4 | Spiritual Sanctuary: more layers, and spirits mended by 15% of their health | Several quick blows |
| a5 (spare) | Spirit Command: spirits faster and stronger for a while | Worth nothing with no spirit standing |
| Ultimate | Celestial Guardian: a crowned giant that cannot be touched strikes four times | Break the layers, or keep moving |

## Jade Monkey King (`jade-monkey`, owner 26/12/2026: "monkey king jade with a staff instead like chinese style instead of a knight")
As big as Titan, 800 health, some defence, quick but slower than Voltar. Original design in a Chinese style: scale mail with two round breast plates, cloud borders, striped kilt, flying neck scarf, circlet with two
long plumes, curled boots, a tail that never quite rests. His staff grows as each blow needs (`staffWork`, `monk-frame.ts`): drawn only, the blow's own reach decides who is hit.

| Blow | What it does |
|---|---|
| Chain | Wide sweep, butt-end upward strike, long thrust |
| Heavy | Overhead smash that knocks down |
| Reaching Staff | The staff shoots out along the line of the blow and snaps back |
| Cloud Somersault | Head over heels through his enemies on a wisp of cloud |
| Staff Cyclone | A full turn with the staff at its longest |
| Pillar Slam | Vaults high and lands with the staff as thick as a pillar |
| Guard | Whirls the staff like a wheel before him |

He chooses by distance (`SpiritMinds.technique`): vault from far, staff or somersault from the middle, cyclone in a crowd.

## Online
The server owns the barrier and the spirits. The snapshot carries each spirit's kind, place, health and time left (`sp`); a client runs the same rules and is eased back to the server's copy.

## Balance (PROVISIONAL, OQ-05)
53% of 58 computer-against-computer fights won (hard, one seed each side, 29 opponents, Mimic left out) on 26/12/2026. A small sample per pairing. Between human players: not measured.
