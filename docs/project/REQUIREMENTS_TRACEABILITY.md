# Requirements traceability

Maintained by the implementation model (see the handoff protocol in `docs/project/STICKMAN_ARENA_IMPLEMENTATION_PLAN.md`). Status: `todo` → `in-progress` → `implemented` → `build-verified` → `gameplay-verified` (or `blocked`). Evidence: test name, screenshot path or commit hash. A row reaches `gameplay-verified` only after a browser check.

Prompt key: P1 19/11 15:13 (Shard Blade, Necro, hit detection) · P2 19/11 15:53 (armour revert, Prismor animations, balance new fighters, walks) · P3 19/11 16:04 (Psion Toss) · MS master spec (`docs/references/master-plan/STICKMAN_ARENA_MASTER_DEVELOPMENT_UPDATE.md`) · P5 20/11 (spectate) · P6 20/11 (Reson, Inferno, Vexoris, Chronos) · P7 21/11 (arena order) · P8 21/11 (Crystal Prison v2) · P9 22/11 (healing) · P10 22/11 (pixel art).

| ID | Requirement | Source | Batch | Main files | Verification | Status | Evidence |
|---|---|---|---|---|---|---|---|
| R0.1 | Tree compiles; Monster path removed; armour restored | P2, MS10.4 | 0 | combatant.ts, prismor.ts, scene-abilities.ts | tsc, vitest | build-verified | typecheck, full vitest, build (Batch 0 commit) |
| R0.2 | Prison host methods restored; real-scene test | regression | 0 | scene-abilities.ts | integration test | gameplay-verified | crystal-prison.test.ts + browser screenshot 24/11/2026: crystals grow round the dummy legs |
| HD | Contact-only damage for all attack types | P1, MS15 | 1 | attacks.ts, ability-world.ts, fight-arena-scene.ts | unit tests + browser | implemented | melee + thrown props contact-only (attacks.ts blowTouches, swept thrown test); ability deliveries already circle-vs-volume, unchanged; contact-hits.test.ts; NOT browser-verified |
| HL | No passive or automatic healing; gated ability heals | P9 | 1 | combatant.ts, team-battle.ts, scene-teams.ts | unit tests | build-verified | Combatant.heal gate, bench regen removed; healing-paths.test.ts, team-battle tests |
| N1/N2 | 4 skeletons; 15 % of actual HP removed | P1, MS11 | 0–1 | necro.ts, scene-abilities.ts | integration tests | build-verified | necro.test.ts: 4 skeletons, heal = 15% of HP actually removed |
| C1 | Clash shows the winner's name | MS16 | 1 | scene-clash.ts, clash-hud.ts | unit + e2e | build-verified | clash.test.ts: "<NAME> WON!" banner; not browser-verified |
| PR1–3 | Shard Blade swords, 5-hit combo, piercing finale, hammer heavy | P1, MS10 | 2 | shard-blade.ts, clips.ts, premium-model.ts | tests + screenshots | implemented | swords, 5-hit chain, hammer heavy: crystal-prison.test.ts (real scene) + browser screenshots 24/11/2026; finale/hammer forms drawn; per-hit animation polish pending |
| PR4 | Crystal Armour ultimate integrated | P2, MS10.4 | 0, 2 | premium-model.ts | 6-pose screenshots | gameplay-verified | browser screenshot 24/11/2026: plated armour, helmet, shield and sword read cleanly standing; moving poses not captured |
| PR5 | Prison v2: 6 s, grounded-only, two leg formations | P8 | 2 | ability-world.ts, stickman-view.ts, prismor.ts | integration + screenshots | gameplay-verified | prismor.test.ts (6 s hold, grounded only, hover=grounded, launched misses), crystal-prison.test.ts real scene, browser screenshot 24/11/2026 (two formations with leg holes) |
| PR6 | Prismor animation variety | P2 | 2–3 | clips.ts, ability-poses.ts | screenshots | todo | |
| PS1–3 | Telekinetic Toss + Psychic Rupture (25/11/2026: Slam replaced) | P3, MS14 | 2 | ability-world.ts, arena-props.ts, psion.ts | integration + browser | gameplay-verified | psion-toss.test.ts (real scene: refusals spend nothing, chair lifted then slammed), unit tests, browser 24/11/2026 (filing cabinet lifted then slam knocks the dummy down). AI: psion-ai uses Toss then Slam |
| RS1 | Sonic Boom wide, steerable, no pin | P6 | 2 | reson.ts, ability-world.ts | unit + browser | implemented | reson.test.ts: width 4.5 m, range 8.5 m, steerable, never pins; not browser-checked |
| IF1 | Fire Beam proximity scaling | P6 | 2 | inferno.ts | unit | build-verified | contact-hits.test.ts proximity test, fire-beam integration test |
| VX1–3 | Jar ground splash, heavier stacking, ramping fog | P6 | 2 | ability-world.ts, toxicity.ts, vexoris.ts | unit | build-verified | vexoris-hazards.test.ts (3 stacks, jar ground splash, fog ramp x3 reset 1 s), toxicity.test.ts (cap 40, +4%/stack) |
| CH1/CH2 | Time Stop stacking; AI uses the ultimate well | P6 | 2, 4 | fight-arena-scene.ts, brains.ts, fighter-brain.ts | unit + harness | implemented | held blows stack x(1+0.12(n-1)) max x2 in endTimeStop; AI casts Time Stop within 2.6 m; no dedicated stacking test, not browser-checked |
| W1 | Natural walks for new fighters; original four unchanged | P2, MS13 | 3 | greybox-motion.ts | elbow test + screenshots | gameplay-verified | natural-walk.test.ts (elbow 25-105 deg walk and run for 8 styles, original four byte-identical), browser screenshots 24/11/2026 (Prismor, Geargrind walking) |
| A1–A6 | Stat-, health- and opponent-aware AI; ability purpose; adaptation; performance | MS3 | 4 | fighter-brain.ts, brains.ts | unit + harness | build-verified | intelligent-ai.test.ts (stat/health/phase awareness, hit chance, recovery punish, Time Stop), engagement + balance suites green; not browser-watched, A6 frame cost not measured |
| B1–B3 | Full-roster matrix, framework doc and tests, rebalance incl. Necro/Titan/Shroud | P2, MS2, MS12 | 5 | harness.ts, stats JSON, kits | matrix report | build-verified | docs/qa/balance-matrix-25-11-2026-final.md (12 fighters, Hard, 5 seeds per side, 660 fights: all 35-63 %), docs/design/BALANCE_FRAMEWORK.md, balance-framework.test.ts, docs/design/FIGHTER_SYSTEM_CHANGELOG.md; other difficulties and arenas not measured |
| T1–T3 | Regulation, overtime, deterministic fallback, Skip Battle, integrity | MS1 | 6 | tournament-rules.ts, match-score.ts, fight-arena-scene.ts, tournament-flow.ts, headless-fight.ts | unit + e2e | build-verified | tests/unit/modes/match-score.test.ts, tests/unit/modes/tournament.test.ts, tests/integration/scenes/tournament-overtime.test.ts; browser check pending |
| T4 | Spectate from start | P5 | 6 | front-end.ts, tournament.ts, tournament-page.ts | e2e | build-verified | e2e spec 'spectate a 4-fighter tournament'; browser check pending |
| AR1 | Tutorial Zone rename, Office default, round Colosseum rule | P7 | 7 | bootstrap.ts, front-end.ts | unit | build-verified | tests/unit/rendering/arena-order.test.ts; browser check pending |
| E1 | Obstruction-based furniture fade | MS7.1 | 7 | occlusion-fader.ts | unit + screenshots | build-verified | tests/unit/rendering/occlusion-fader.test.ts (furnitureHides); browser check pending |
| E2 | Continuous curved wall | MS7.2 | 7 | office.ts, arena-view.ts | screenshots | build-verified | Overview screenshot: the arc runs into the walls; close-up pending |
| H1–H5 | House Fight (ground floor), admin toggle and picks, destruction, Hide and Seek intact | MS6 | 7 | new house-arena.ts, main-menu.ts | e2e | build-verified | tests/integration/scenes/house-fight.test.ts; screenshot of the arena; Hide and Seek e2e still green |
| S1 | Select screen performance (measured) | MS4 | 8 | portraits.ts, strip-cache.ts, bootstrap.ts | timings | gameplay-verified | docs/qa/select-performance-25-11-2026.md (13.2 s blocking -> first strip 1.1-2.7 s, all 1.25 s when cached); tile-click rebuild not changed |
| O1 | Open Zone in-game character switch | MS5 | 8 | fight-arena-scene.ts, settings-panel.ts, character-picker.ts | e2e | gameplay-verified | tests/integration/scenes/character-switch.test.ts; browser: 3 switches, HUD, portrait and abilities follow, no console errors (25/11/2026) |
| PX1–PX7 | Pixel pipeline, environment, lighting, fighters, VFX, UI, mandate | P10 | 9 | renderer.ts, new pixel-pipeline.ts, index.html | screenshots + tests | todo | |
| U1–U4 | UI reference guide, design system, buttons, consistency | MS8 | 0, 9 | docs/design/UI_REFERENCE_GUIDE.md, index.html | screenshots | todo | |
| L1 | Loading screen (darkened menu art, bottom-right text) | MS9 | 9 | index.html, bootstrap.ts | e2e | todo | |
| QA | Final report, all checks | MS17–19 | 10 | docs/qa/ | report | todo | |

## Master spec acceptance items (Part 18) → rows

| Spec items | Row |
|---|---|
| 1–7 Tournament | T1–T4 |
| 8–14 Balance | B1–B3 |
| 15–24 AI | A1–A6, CH2 |
| 25–28 Selection screen | S1 |
| 29–32 Open Zone | O1 |
| 33–40 House of Nightmare | H1–H5 |
| 41–42 Furniture | E1 |
| 43–44 Curved wall | E2 |
| 45–50 UI | U1–U4, PX6 |
| 51–54 Loading | L1 |
| 55–61 Prismor | PR1–PR6, R0.1 |
| 62–64 Necro and balance | N1/N2, B3 |
| 65–66 Walks | W1 |
| 67–73 Psion | PS1–3 |
| 74–77 Combat and Clash | HD, C1 |
| 78–81 Integrity | QA |

| A7 | Difficulty tiers differ in hazard sense, cast reading, ultimate patience, movement and furniture use (owner 24/11/2026) | owner | 4 | difficulty.ts, fighter-brain.ts, fight-arena-scene.ts | brain-designs.test.ts, intelligent-ai.test.ts | build-verified | TD-155; not watched in a browser |

## Additional Requirements Addendum (owner, 08/12/2026) and Master Development Planner
Both Word documents are kept in `docs/references/` (`Stickman_Arena_Additional_Requirements_Addendum.docx`, `Stickman_Arena_Master_Development_Planner.docx`). Status words as in the rules above.

| ID | Requirement | Batch | Status |
|---|---|---|---|
| ADD-2 | 1 vs 1 Battle: Fight or Spectate, one fight, result with Fighter Select and Game Modes | B4 | gameplay-verified (browser e2e, desktop) |
| ADD-3.1 | Bat Tempest: stationary, four alternating swings, four independent wide swarms, contact damage | B4 | build-verified (scene and online sync tests); look to be checked in play |
| ADD-3.2 | Smaller bat in Umbral Flight; flight exactly 6 s | B4 | gameplay-verified (browser screenshot); 6 s by scene test |
| ADD-3.3 | Bat form abilities Echolocation and Blood Sucker | B4 | build-verified (scene tests) |
| ADD-3.4 | Disabled buttons visible, greyed, empty, refused in gameplay input; shared style | B4 | gameplay-verified (browser e2e, emulated phone and desktop) |
| ADD-4 | Aerion Hailing Light: stationary rise, bolts only inside the drawn circle | B4 | gameplay-verified (browser e2e desktop and phone emulation, screenshot read); scene tests, online ultimate sync |
| ADD-5 | Rawa Raja Paya: 7.5 m, planted, root front r(t) grips only what it reaches | B4 | build-verified (unit and scene tests); browser e2e cast and screenshot (roots spreading from the planted spot) |
| ADD-6 | Psion Mindstorm: objects destroyed at the circle edge, damage only inside, Psion still until the last resolves | B4 | build-verified (unit tests at 8 angles); the cast was not watched in a browser |
| ADD-11 | B5 reworks: Voltar chain, Ink Breath, Goliath/Titan, Necro, Geargrind, 3 vs 3 loadouts, mine depth | B5 | build-verified (tests); Geargrind gameplay-verified on desktop screenshots; online tag loadouts not done |
| ADD-12 | Tournament statistics, PARTICIPANTS leaderboard, seeding and seed badges | B6 | gameplay-verified for the bracket and champion screens (browser e2e); select-screen badge and intro card not done |
| ADD-13 | Admin image management (mode buttons, menu background, history, restore, typed-DELETE delete) | owner 09/12/2026 | gameplay-verified in a browser (e2e); per-browser storage only until B7 |
| ADD-14 | Per-ability admin settings (Soul Drain 1 skeleton per 50 HP) and Gear Grind follow-ups | owner 09/12/2026 | build-verified (unit and scene tests); AI generator targeting not watched |
| ADD-15 | Top 16 draw readable on phones; Skip includes the player's fight | owner 09/12/2026 | gameplay-verified (e2e, screenshot) |
| ADD-16 | Persistent records, ranking with shared tied ranks, Participants on the draw, first-round recurring rivalries | owner 09/12/2026 | gameplay-verified (e2e); later-round rivalries not forced |
| ADD-17 | Asset and audio manager: Assets workspace, per-sound replacement with reset, local drafts | B7 | gameplay-verified (e2e) for local drafts; Public Save of assets, clash/miss/charge slots and more image slots not done |
| TD-440 | Gear Grind's pylons, lasers and Overdrive arms in the drawn style, the arms part of him | owner 25/12/2026 | gameplay-verified in a browser |
| TD-441 | No black screen in fights | owner 25/12/2026 | gameplay-verified in a browser, lost graphics included; real phone not checked |
| TD-442 | Effects listed with their time, soonest first, never in the way | owner 25/12/2026 | gameplay-verified in a browser at phone and desktop sizes; online between two people not checked |
| TD-443 | Clash difficulty follows health, weakness, power and other effects, shown and never settled beforehand | owner 26/12/2026 | gameplay-verified in a browser |
| TD-444 | The bison never stands on the wall, in the ruins or on air | owner 26/12/2026 | build-verified by simulation in the Colosseum; seen in a browser |
| TD-445 | Nothing passes Prismor's Crystal Wall, either way; the rabbit has its own knockout | owner 26/12/2026 | gameplay-verified in a browser; every fighter's abilities tested |
| TD-446 | 4 vs 4: exact health beside each small bar; a spectator sees the two weakest of each team at the top | owner 26/12/2026 | gameplay-verified in a browser at phone and desktop sizes |
| TD-447 | Infinite Drop's portal is body-sized and centred on a knocked-down opponent | owner 26/12/2026 | gameplay-verified in a browser; test for both ways of falling |
| TD-448 | Settings is the only Main Menu button, and it works on every screen | owner 26/12/2026 | gameplay-verified in a browser, two players in a room |
| TD-449 | Each of Mimic's animals has a conditional strength and weakness | owner 26/12/2026 | build-verified by tests; effects list seen in a browser |
| TD-450 | Kurojin's snake fades where it is coiled after the wrap | owner 26/12/2026 | gameplay-verified in a browser |
| TD-451 | Reson's ultimate comes from his mouth and works with the opponent close | owner 26/12/2026 | gameplay-verified in a browser |
| TD-452 | No animal heals; gorilla, panther, eagle, crocodile and bear identities | owner 26/12/2026 | build-verified by tests; panther bite and gorilla leap seen in a browser |
| TD-422 | Gorilla and bear by the real animal; Fatal Stitch near walls; picker portraits | owner 25/12/2026 | gameplay-verified in a desktop browser; real phone not checked |
| TD-423 | Phones do not heat up or lag in a fight | owner 25/12/2026 | build-verified; compared in a phone-sized browser; real phone not checked |
| TD-429 | Select screen: back arms natural, motion smooth | owner 25/12/2026 | build-verified; loops seen as stills in a browser, real phone not checked |
| TD-428 | Reson's ultimate: three big sound waves, big damage | owner 25/12/2026 | gameplay-verified in a browser (single player) |
| TD-427 | Block, hurt, dodge and get-up by movement style | owner animation brief | implemented; daze, fall and rise gameplay-verified for six fighters |
| TD-426 | Effects by material, fighters and portraits in the drawn 2.5D style | owner 25/12/2026 | gameplay-verified in a browser (fifth abilities in part) |
| TD-425 | 2D stickmen with the textures and shading of the solid ones; old man's head and outline; hoods; ribs | owner 25/12/2026 | gameplay-verified in a browser |
| TD-424 | Stickmen in 2D again with every detail kept | owner 25/12/2026 | gameplay-verified in a browser at phone and desktop size |
| TD-421 | Natural running, hovering, grips, 3D skeletons, Titan's build and emblem, no eyes | owner 25/12/2026 | gameplay-verified in a desktop browser for Titan, Psion and Necro; the other fighters on contact sheets; real phone not checked |
| TD-420 | Select-screen routine and aura per fighter; Mimic's beard, no brows | owner 25/12/2026 | gameplay-verified in a desktop browser; real phone not checked |
| TD-419 | Animals and Ancient Bison as 3D models | owner 25/12/2026 | gameplay-verified in a desktop browser; real phone not checked |
| TD-418 | Arena light and texture, brighter Tokyo, solid cage crowd, joined wall corners | owner 25/12/2026 | gameplay-verified in a desktop browser; real phone not checked |
| TD-417 | Animal basic attacks, no clashes, death roll, bison legs and jaw, pompom behind the waist | owner 25/12/2026 | gameplay-verified in a desktop browser; online with two people and real phone not checked |
| TD-416 | Painted light: contrast, colour, shadows and depth; hoods; Shroud without a mask; portraits | owner 25/12/2026 | gameplay-verified in a desktop browser; real phone not checked |
| ADD-7, ADD-8 | Throwable damage and config | B3 | gameplay-verified for the desktop simulation |
| ADD-9 | Admin overlap and spacing | B1 | gameplay-verified |
| ADD-10 | Ability text from data | B2 | build-verified |
| TD-430 to TD-433 | Body-driven animation, Gear Grind aim, puddles, Prismor's weapons, armour and crystals | owner 25/12/2026 | gameplay-verified in a desktop browser; real phone not checked |
| TD-434 to TD-437 | Instant select screens, lighter fights, animals and ink creatures in the drawn style, the painting and ink monster | owner 25/12/2026 | gameplay-verified in a desktop browser; real phone heat and frame rate not checked |
| TD-438 | No black flicker, dummy round obstacles, names and health apart, Customize Abilities in Open Zone, ink thorns with depth | owner 25/12/2026 | gameplay-verified in a desktop browser; real phone and two players online not checked |
| TD-439 | 4 against 4: only your own health bar at the top, none when spectating | owner 25/12/2026 | gameplay-verified in a browser |

## 26/12/2026: TD-453 (animal animations, held objects, select routines)

Status: gameplay-verified in the browser for the gorilla, panther and select routines; the lift limit and drop rules are covered by tests. Next: deploy, then the owner's play test.

## 26/12/2026: TD-460 (portals, Shatterwave, staff skull, Brock, 32 draw)

Status: gameplay-verified in the browser for the portals, the staff skull, the Ground Wall and Seismic Spikes; the restored Shatterwave and the draw's glide are covered by tests. Next: the owner's play test on a phone.

## 26/12/2026: TD-468, TD-469 (Zanei's kit, Hexon, Iron Pulse, line-up screen, online switch)

Status: Zanei's effects from both sides, Hexon's gear and select routine, the staff's reach: gameplay-verified in the browser. Iron Pulse, the numbers, the AI and the line-up screen: covered by tests. The online switch: rehearsed against a stand-in for GitHub. Next: the owner's play test.

## 26/12/2026: TD-467 (the monk becomes his Monkey King)

Status: on foot without the ultimate, the bubble and its damage, playing as the king, both hand-overs, the buttons on desktop and phone sizes: gameplay-verified in the browser; online covered by tests. Next: the owner's play test.

## 26/12/2026: TD-461, TD-462 (Spiritual Monk, Gutrot larger)

Status: the Monkey King, the barrier, the palm and Gutrot on the select screen gameplay-verified in the browser; online covered by tests. Next: the owner's play test.

## 26/12/2026: TD-463 (hands with fingers)

Status: gameplay-verified in the browser (stances, blows, held weapons, the lighter phone version). Next: the owner's play test.

## 26/12/2026: TD-464, TD-465, TD-466 (Zanei, grips, Raja Paya)

Status: Zanei's abilities, the blinded view, the grips and Raja Paya gameplay-verified in the browser; online covered by tests. Next: the owner's play test.

## 26/12/2026: TD-470 to TD-474 (garden, balance, infection, Gutrot, House)

Status: arenas, Gutrot and the infection gameplay-verified in the browser; balance build-verified by computer fights. Next: the owner's play test.
