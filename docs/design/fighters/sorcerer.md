# Sorcerer: design sheet (owner brief 24/12/2026)

A standalone fighter (not a Mimic form: Mimic does not exist). Id `sorcerer`, kit `sorcerer-kit`, AI `sorcerer-ai`. Original art; the owner's picture was a mood reference only.

## Identity and look
Ranged glass cannon. Featureless dark opening in a midnight-blue hood, long torn cloak edged in gold, wine-red sash, teal stones, soft light in the hands
(`src/rendering/mage-parts.ts`). Own idle (palm held out), casting poses, four basic-attack clips, finisher (starfall) and sounds.

## Kit
Numbers live in `src/data/abilities/sorcerer.ts` and `src/data/characters/sorcerer/`.

| Slot | Ability | Counter-play |
|---|---|---|
| Tap / Heavy | Palm touch, sleeve sweep; slow energy thrust | Deliberately weak |
| a1 | Arcane Bolt: fast single shot with a small burst | Sidestep |
| a2 | Triple Orb: three shots, each aimed as it leaves | Dodge between shots |
| a3 | Charged Cataclysm: rooted charge; second press or full charge releases | Hit him to break it; leave the blast |
| a4 | Mystic Barrage: eight small shots | Run across the line |
| a5 (spare) | Arcane Rift: visible wind-up, then a slowly turning beam | Hit him; circle the beam |
| Ultimate | Celestial Annihilation: long wind-up, huge slow sphere | Hit him; run from the blast |

The game equips four of five, so one of the owner's five spells is the spare.

## Balance assumptions
Health 960 × defence 1.16 and a large stamina pool: the stat figures satisfy the roster balance tests (no fighter dominated, every fighter has a strong and a weak stat).
His weakness is meant to come from weak melee, rooted casts and interruptibility. The melee band test exempts him by the owner's order.
