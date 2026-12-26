# Abbot Jin: design sheet (owner brief 26/12/2026; called Spiritual Monk until TD-471, id `spiritualmonk`)

Id `spiritualmonk`, kit `spiritualmonk-kit`, AI `spiritualmonk-ai`. The brief and the owner's picture are in `docs/references/spiritual-monk/`. Original character; all art is drawn by the game.

## Identity and look
A shaven monk with a plain light face who fights on his own feet in a tiger's crouch. A little muscular, physically stronger-looking than the Sorcerer. Only in his ultimate does he fold his
legs and float, inside a clear jade bubble, while the player fights as his Monkey King.

Owner, 26/12/2026: "only when the ult is active, the munk will be floating in a bubble ... the player is not supposed to control the munk but controlling the monkey king", "the bubble has 100 hp before it
breaks and the monk has only 600 hp". This replaces the earlier one-blow barrier, the Monkey King as an ordinary ability and the Celestial Guardian (spec §22, SUP-MONK-1).

## The bubble (`src/combat/ward.ts`)
It rises with the Monkey King and has health of its own (`stats.json`, `ward`). While it stands every blow lands on it, whole: nothing of the last one carries over to him. He cannot move, jump or dodge.
It breaks when its health is gone, or bursts when the Monkey King falls. Either way both are gone, he is on his feet after a short stagger, and the meter starts from nothing. The meter does not fill while the king stands.

## Whom the player moves (`FightArenaScene.handOf`, `takeInHand`, `SceneAbilities.handOver`)
| | Buttons 2 to 4 | Button 5 | Ultimate |
|---|---|---|---|
| No ultimate | his own | his own | calls the king, the player is the king at once |
| As the king | Reaching Staff, Cloud Somersault, Staff Cyclone | Back to Monk | Pillar Slam |
| As the monk in his bubble | his own | his own | Take the King |

While the player is the king the monk sits still; while he is the monk the king fights by himself. Computer opponents use both at once.

## Kit
| Slot | Ability | Counter-play |
|---|---|---|
| Tap / Heavy | Tiger claws; a two-handed tiger pounce | He has to come close |
| a1 | Jade Repulsion: force in a ring round him that throws everyone back | Stay outside the ring, strike as it ends |
| a2 | Jade Palm: a great open hand that drives the enemy far back; when it lands his spirits mend a little | Dodge it; heavy fighters move less |
| a3 | Guardian Intercept: a two-shield spirit between him and the nearest threat | Go round it; heavy pressure breaks its guard |
| a4 | Spiritual Sanctuary: blows on him or his bubble count for less, and spirits mend by 15% of their health | Wait it out |
| a5 (spare) | Spirit Command: spirits faster and stronger for a while | Worth nothing with no spirit standing |
| Ultimate | Jade Monkey King and the bubble | Break the bubble: the monk cannot leave it |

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

Left to himself he chooses by distance (`SpiritMinds.technique`): vault from far, staff or somersault from the middle, cyclone in a crowd.

## Online
The server owns the bubble and the spirits. The snapshot carries the bubble's health (`wd`), each spirit (`sp`) and, while the player is the king, the king's stamina and state (`kh`), which also says whom the
player moves. A client predicts the body it moves and is eased back to the server's copy.

## Balance (PROVISIONAL, OQ-05)
43% of 60 computer-against-computer fights won (hard, one seed each side, 30 opponents, Mimic left out) on 26/12/2026, about 26 s of each fight in the bubble. With 600 health he needed more defence, a quicker meter and a
slightly stronger king to get there from 20%. A player steering the king should do better than the computer. Between human players: not measured.
