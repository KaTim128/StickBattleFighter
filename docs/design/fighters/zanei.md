# Zanei: design sheet (owner brief 23/12/2026, named 26/12/2026)

Id `zanei`, kit `zanei-kit`, AI `zanei-ai`. The brief and the owner's picture are in `docs/references/zanei/`. The brief called him "Shadow"; the owner asked for a name of his own:
*Zanei* is a made-up name from the Japanese for "lingering shadow". Original character; all art is drawn by the game.

## Identity and look
A slim ninja. Charcoal-blue hood with a wide wrapped headband, a covered face with one empty slit, folded scarf, sleeveless brown wrap jacket with violet trim, a short tunic skirt, forearms bound in
beige, baggy trousers gathered below the knee, shin guards and split-toed shoes. He stands low and wide, one open clawed hand out, the other fist at his chest.

Role: deceiver. Little health for the roster's middle, quick, little stamina. He takes sight away, is somewhere else when the answer comes, and hits while the enemy is lost.

## Kit (four of eight, chosen before the fight; numbers in `src/data/abilities/zanei.ts`)
| Ability | What it does | Counter-play |
|---|---|---|
| Shadow Veil (a1) | Streams through enemies, ends behind them; nearly black, then a clearing blur | Step off his line; keep moving while blind |
| Shadow Jutsu (a2) | Two solid clones from two sides, each with its own blows, ending in a knockdown | One blow cuts a clone down; outrun them |
| Shadow Substitution (a3) | Slips away, leaves a statue; whoever strikes it is blinded and strays | Do not strike what does not move |
| Shadow Orb (a4) | A dense orb that bursts and throws back | Dodge sideways |
| Shadow Zone (spare) | A circle where enemies see little and are slower | Walk out |
| Shadow Storm (spare) | Two tornadoes that wander on their own and blur | Watch where they drift |
| Shadow Step Feint (spare) | A copy rushes in and never strikes; striking it stuns | Hold the blow |
| Shadow Impale (spare) | Marked ground, five spikes, the last throws | Leave the mark |
| Shadow Realm (ultimate) | The whole arena dim and blurred for his enemies, clear close by; he is faster | Stay close to him, where you can see |

The feint never forces an attack: it only looks like one. Statue and feint react to a strike alone.

## What the enemy sees (`src/interface/gloom-veil.ts`)
Only the player who is blinded sees it. The veil goes from nearly black to a heavy blur that clears; the zone and the realm dim and blur everything but the ground near the player's own fighter. Never fully
black, so a blow can always be seen coming. Phones get less blur. Computer opponents lose sight range instead.

## Where it lives
Rules: `src/abilities/shade-world.ts`. Pictures: `src/vfx/shade-vfx.ts`, `src/vfx/spell-vfx.ts` (orb), `src/app/scenes/shade-images.ts` (statue, feint and clones are drawn with his own full body).
Sounds: `src/data/audio/zanei-sounds.ts`. Online: the server owns the shadows (`shades` in the snapshot) and tells each fighter how blind it is (`vl`).

## Balance (PROVISIONAL, OQ-05)
45% of 60 computer-against-computer fights won (hard, one seed each side, 30 opponents, Mimic left out) on 26/12/2026. A small sample per pairing. Computer opponents are not fooled by his statue, feint
or clones the way a person can be, so against people he may do better. Between human players: not measured.
