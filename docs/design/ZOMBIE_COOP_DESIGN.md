# Zombie Survival Co-op: design (20/12/2026)

Status: PROPOSED, nothing built. Decisions the owner must confirm are in section 10 (TD-330). Based on a read of `src/modes/survival/waves.ts`, `src/app/scenes/scene-horde.ts`, `src/online/*` and the online notes in TD-188.

## 1. What exists today (verified in code)
- **Single player only.** `HordeDirector` (waves.ts) is a pure state machine: 3 kinds (walker, runner, brute), 10 waves, `HORDE_SCALE` by difficulty. `SceneHorde` spawns zombies as ordinary opponent-team fighters through the scene's summon system, 9 m or more from the player, at most `maxAlive` (7 + 2 per wave, cap 22) at once. Each zombie lives 20 s. There are no bosses.
- **Online model.** The server runs the real `FightArenaScene` headless (`FightSim`). Every phone also runs its own copy of the scene: its own fighter is predicted, the other seats move on relayed controls and are corrected toward the 20 Hz snapshot (`applyOnlineState`).
- **The snapshot only carries the seat fighters** (`FightSnapshot.fighters`, in seat order), plus furniture. Summons, projectiles and effects are not sent; each phone simulates them locally (TD-188 limit). That is fine for a few minions, not for 22 zombies that must agree on who is alive and who is hit.
- Modes today: duel, 2v2, 4v4, open, tag (`OnlineMode`, `seatCount`). Seats are fixed, in a fixed order.

## 2. Goal
2 to 4 people play Zombie Survival together online, on one team, against waves that grow with the number of players, with a boss every wave. Spawning, targeting, damage, waves, deaths and the end of the run are decided once, by the server, and every phone shows the same thing. Desktop and phone both work.

## 3. Architecture
**New online mode `coop`** (`OnlineMode`), 2 to 4 human seats, all on team 0. No bots fill empty seats; the room starts with 2, 3 or 4 people (like a 4v4 starts with 1 to 4 a side).

**The server owns the horde.** `FightSim` creates the scene with `horde: { scale }` plus a co-op flag. `SceneHorde` runs only on the server (and in solo). A phone's scene never runs the director and never spawns a zombie by itself.

**Phones draw replica zombies.** The snapshot gains a compact list of live zombies:
`z: [id, kind, x, y, facing, hp%, state, h]` (about 14 bytes each). Phones create a replica fighter per id on first sight, move it toward the snapshot (same correction as remote fighters), play its animation from `state`, and remove it when the id leaves the list or it reports KO. Replicas have `serverHealth = true` and no AI, so a phone can never kill a zombie or hurt a player locally; it only shows the hit flash and sound the moment a local swing connects (feedback), and the server's number wins.
- Budget: 22 zombies x 14 B x 20 Hz = about 6 KB/s per player at the cap, plus fighters (about 4 KB/s). Delta rule: a zombie whose rounded position and state did not change is omitted that tick; a full list is repeated every 2 s (the prop keyframe rhythm) so a lost message heals.
- Bosses use the same list with `kind = 'boss:<id>'` and an extra `ph` (phase) field.

**Hits on zombies are resolved on the server** from the seat's relayed input, exactly as hits between seats are. The player's own phone predicts only its own movement (unchanged).

## 4. Targeting and aggro (server)
- Each zombie keeps a target. Pick the nearest standing player, switch only if another is 2.5 m closer than the current one (stops flip-flopping), and re-pick on KO. Down or spectating players are never targeted.
- Spread: a zombie already adjacent to a player counts as 1.5 m further to the others' attackers, so a pack does not all stack on one person.
- AI cost: zombies think at 10 Hz in groups of 5 (a staggered slice per step); movement and attacks still run every step.

## 5. Scaling with player count
`players = 1..4`. All values are data in `src/data/modes/coop-rules.ts` (admin-editable later through the settings registry).
- Zombie count: `count x (1 + 0.6 x (players - 1))` (4 players: 2.8x).
- Zombie hp: x(1 + 0.25 x (players - 1)). Speed and damage are not scaled.
- `maxAlive` cap: 22 solo, 30 with 3 to 4 players (measured before it is raised; see section 8).
- Boss hp: base x (1 + 0.8 x (players - 1)); boss damage unchanged.
- Second wind between waves heals each living player 30 percent, as today.

## 6. Waves and bosses
- Waves 1 to 10 as today, plus a **boss at the end of every wave** (owner, 20/12/2026: "a boss every wave"). A boss arrives when the wave's normal queue is spent; the wave ends when the boss is down too. Boss strength grows per wave on a data curve. To avoid ten different new boss fighters, each boss is a **boss-rules version of an existing zombie character** (the shipped `boss-rules.ts` resistances, pace, aura and whiff rules): wave 1 to 3 a big walker, 4 to 6 a big brute, 7 to 9 a Gutrot, 10 a unique final boss. Names, look and ability set are data; the final boss needs new art and is its own task.
- Spawn rule: at least 9 m from every living player, preferably at the arena edge and out of view (as today); never inside a player's sight cone when a free edge spot exists.

## 7. New zombies (all reuse the fight engine: a character definition, a brain profile, abilities from the ability framework)
| Kind | Role | Mechanic | Counter |
|---|---|---|---|
| Tongue Zombie | ranged control | Fires a tongue (a `tether` delivery, 8 m): on hit, pulls the victim toward it at 6 m/s and holds them; bites while held | Damage the tongue (it has 25 hp) or the zombie, a dodge or a knockback breaks it; any ability that moves you (dash, teleport) breaks it; a teammate attack on the tongue counts |
| Half Bodied | fast crawler | Low hitbox (cannot be hit by high attacks), crawls at runner speed, grabs ankles: 0.6 s trip | Area and ground abilities hit it normally; jumping over avoids the trip |
| Brute | tank | Exists; add a ground slam with a 0.9 s telegraph | Dodge the telegraph |
| Charger | knockback | Winds up 0.8 s, then charges in a line for 7 m; knocks back whoever it hits and is stunned 1.2 s if it hits a wall | Sidestep; lure it into walls |

Spawn weights per wave, in data (`coop-rules.ts`): walkers dominate waves 1 to 3, runners from 2, Half Bodied from 3, Chargers from 4, Tongue from 5 (at most 2 alive at a time, so a squad is never pinned entirely), Brutes from 3. Boss waves add bosses on top.

## 8. Players: elimination, revive, end of run
- A player at 0 hp is **down** (not out): they can be revived by a living teammate standing next to them for 3 s, once per wave per player; if not revived by the end of the wave they are **out** until the next wave starts, when they return at 40 percent hp ("second wind" for the dead too). The run is **lost** only if every player is down or out at the same time. A solo run keeps today's rule (death ends it).
- This replaces the "nobody gets back up" rule only in co-op; solo is unchanged.
- Out players spectate a living teammate (camera follow, switch with the target button).
- Disconnect: the seat is released (controls neutral, as today) and the fighter is treated as out; scaling does not change mid-run.
- Rewards and unlocks: none from the client; the result is recorded by the server only (security rule).

## 9. UI
- Lobby: co-op is a new mode tile; the seat list shows 2 to 4 players and a **Start** that needs at least 2 (or 1 for solo practice).
- HUD: reuse the survival HUD (wave, kills, remaining) plus a strip of teammate portraits with hp, a down/out marker, and a revive ring over a downed teammate.
- A boss bar at the top during boss fights. Tongue grab shows a pull line and a "break free" hint (tap attack / dodge).
- Phone and desktop share the layout rules from the UI redesign task (section 11).

## 10. Decisions needed from the owner (will become TD-330 once confirmed)
1. **Revive rule** as in section 8 (down, 3 s revive, return next wave), or harder (permadeath until next run)?
2. **Boss every wave:** the plan reuses boss-rules versions of existing zombies for waves 1 to 9 and one new final boss. OK, or do you want a unique boss design per wave?
3. **Player cap on screen:** 4 players plus up to 30 zombies and a boss is heavy on phones. May I lower the cap on low-tier devices (the device-tier code exists) rather than hold 30 everywhere?
4. **Arenas:** which arenas are allowed online (Ruined City is not an online arena today; its furniture would have to be synced)? Proposal: Colosseum, Tokyo Streets and House first, Ruined City after prop sync.

## 11. Build order (each step ends green and is pushed)
1. **Rules and pure logic (no networking):** `coop-rules.ts`, scaling functions, the new spawn-weight table, target selection and revive state machine, all unit-tested.
2. **Zombies:** Charger, Half Bodied, Brute slam, Tongue (tether delivery with its own breakable tongue); character data, abilities, AI profiles; scene tests for each mechanic.
3. **Bosses:** boss-rules versions per wave, boss bar, scene tests.
4. **Server:** `coop` mode in seats, room, protocol (`PROTOCOL_VERSION` bump), `FightSim` runs the horde with N seats, snapshot `z` list with delta and keyframe, snapshot unit tests.
5. **Client:** replica zombies, correction, HUD, spectate, lobby tile and start rules.
6. **Verification:** headless 4-seat fight test (waves clear, a downed player is revived, the run is lost when all are down), a two-context Playwright check against `wrangler dev` where the sandbox allows it, frame-time and bandwidth measurement at 22 and 30 zombies (state what could not be measured).
7. **Performance pass** (separate request): pooling of zombie views, shared animation clocks, culling off-screen zombies, then the UI/layout redesign.

## 12. Risks
- Snapshot size and phone frame time at 4 players plus 30 zombies: measured at step 6, cap lowered if needed.
- Prediction of hits on zombies: the phone shows feedback but the server decides; a visible mismatch (a zombie that "should" have died) is possible under latency and is acceptable only if short; measured.
- Simulation change: every co-op step is a `PROTOCOL_VERSION` bump and a Worker deploy.
- Ruined City online needs prop sync that does not exist yet.
