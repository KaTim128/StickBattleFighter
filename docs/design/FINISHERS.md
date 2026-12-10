# Character finishers (owner, 10/12/2026)

When a fighter knocks out another **fighter**, the one who falls goes out in the winner's own way instead of the shared dust fade. Presentation only: a finisher never changes health, state, results or the next round.

## Rules
- Played only when a real fighter is finished by a real fighter (a minion's blow counts for the fighter who raised it). Minions and zombies never get a finisher: they crumble as before.
- Played only if the winner was **still standing** when the loser fell. If one fighter was already down and the other falls afterwards (a burn, a late hit), or both fall together, the loser gets the **normal fade**.
- Decided **once**, on the step the fighter falls (`FighterEntity.finisher`: `undefined` not decided, `null` normal fade, or the winner's character id). A later hit or tick never repeats or changes it. It resets when the fighter gets back up (open zone / practice respawn).
- Starts 0.3 s after the fall and lasts 1.0 to 2.6 s (default 2.2 s), so it is always over before an open-zone fighter gets back up (3 s) and runs inside the 2.5 s pause before a match result.
- No gore: bodies burn, shatter, melt, fade or crumble.

## The 21 looks (number = the `style` / `sound` setting)
| # | Look | Winner | What it does |
|---|------|--------|--------------|
| 1 | charred | Inferno | engulfed in flames, left a charred husk, then crumbles to ash |
| 2 | void | Necro | drawn into a spiral of dark energy, shrinking to nothing |
| 3 | crush | Titan | flattened into the cracked floor, shockwave rings, crater |
| 4 | vampire | Vesper | drained pale while bats burst out of the body; the husk crumbles |
| 5 | swarm | Gutrot | zombie hands drag it under; jerked about, sinks into the ground |
| 6 | statue | Goliath | rusts into a bronze statue that cracks into flakes |
| 7 | light | Aerion | whited out and drawn up a thin column of light |
| 8 | shock | Voltar | electrocuted, flashing and blackened, scattered in sparks |
| 9 | mind | Psion | held in a spinning ring of thought that tightens and implodes |
| 10 | sand | Chronos | glitches in and out of time, then runs out like sand |
| 11 | overload | Geargrind | overheats, shakes, bursts apart in sparks and smoke |
| 12 | riddled | DX07 | a rattle of muzzle flashes, jolting with each |
| 13 | slashed | Kenshiro | three diagonal cuts, then a fall of petals |
| 14 | confetti | Magix | spun like a card, pops into confetti |
| 15 | crystal | Prismor | crystallises, then shatters into shards |
| 16 | marsh | Rawa | bound by vines and pulled into the mud |
| 17 | resonance | Reson | shaken by rings of sound until it flies apart |
| 18 | vanish | Shroud | gone in a plume of black smoke; mask shards drop |
| 19 | toxic | Vexoris | melts in a bubbling green gas |
| 20 | ink | Kurojin | runs into a spreading pool of ink |
| 21 | pummel | Bohemeth | a blur of rapid blows ending in a knock-out burst |

The training dummy, minions and Stickman Creator fighters have none (the normal fade).

## Admin
Game Config, group **Finisher: `<Fighter>`**, per fighter: on/off, length, effect strength, sound volume, **look** and **sound** (a number 1-21 from the table: give a fighter another fighter's finisher). The sounds (`fin-<look>`) are also in the Admin Console Audio pane, where a sound file can be uploaded to replace the built-in one for every use. The values go through Local Save, review, Public Save and restore like any setting. Honest limit: the look itself is code (21 designs); an admin picks between them rather than drawing a new one.

## Online
The server decides (killer, still standing, enabled) and sends the result in each fallen fighter's snapshot (`fin`: the winner's character id, or `''` for the normal fade). Clients take it as given and never decide for themselves (`applyOnlineState`). The look and timing are driven by the fighter's knock-out time, so every screen draws the same finisher; the timing can differ by about one network trip.

## Code
`src/data/finishers/finishers.ts` (data, settings), `src/finishers/finisher-fx.ts` (pure looks), `FightArenaScene.finisherFx` (draws), `FightArenaScene.finisherWinner` (decides). Tests: `tests/unit/finishers`, `tests/integration/scenes/finisher.test.ts`, `tests/integration/online/online-finisher.test.ts`.
