# TESTING CHECKLIST

Verification checklist for every milestone and release. Based on Playbook §15 and the master spec. **A successful build alone does not prove the game works.** Tick an item only with evidence (command output, test name, screenshot path or device log) in the Evidence column or the progress record.

**Test levels:** U = unit (Vitest) · I = integration · B = browser automation (Playwright) · V = visual inspection or screenshot · D = real device (manual, logged)

Proposed commands (exist from Phase 0): `npm run typecheck` · `npm test` · `npm run build` · `npm run e2e -- --trace off`

## 0. Initialisation (Phase I)
- [x] All required documents exist with meaningful content
- [x] 10 specialist agent files with valid YAML frontmatter
- [x] Rules and skills have valid frontmatter
- [x] No game code, fighters, arenas or assets created
- [x] Froggy repository unmodified (`git status` clean in froggy-arcade)

## 0b. Phase 0 bootstrap: 2D top-down (re-verified 10/11/2026 after the switch to 2D, TD-021)
- [x] `npm run typecheck` exits 0 (both tsconfig projects)
- [x] `npm test`: 5 files, 15 tests pass (fixed-step accumulator, game loop, pixel-ratio clamp, 2D view fit, Rapier 2D: no in-plane gravity, crate bounces off walls without tunnelling and comes to rest)
- [x] `npm run build` exits 0; the only size warning was triaged (TD-020)
- [x] `npm run e2e`: 2/2 pass (desktop Chrome + Pixel 7): ready state, physics steps advance, the crate slides more than 1 m and comes to rest, canvas not blank, zero console, page or network errors; screenshots saved
- [x] Pages build (`BASE_PATH=/StickBattleFighter/`) loads under the sub-path with zero errors

## 0c. Phase 1 engine foundation (verified 11/11/2026)
- [x] `npm run lint` (Biome): no issues
- [x] `npm run typecheck`, `npm run build`: exit 0, no warnings
- [x] `npm test`: 10 files, 26 tests: scene manager (switch, failed load cleanup, superseded load, clear once), asset loader (dedupe, missing asset, odd failures), FPS meter, y-sort (feet-based depth), engine-check scene load/unload ×3 with no leftover display objects or physics, missing optional texture keeps running, plus the Phase 0 tests
- [x] `npm run e2e`: 6/6 pass (desktop and mobile): smoke; debug overlay toggles with the backquote key and draws collider outlines and FPS; `?missingAssetTest` reports the failure in the status line with no page errors and the simulation keeps running
- [x] GitHub Pages sub-path build loads the physics `.wasm` correctly

## 0d. Phase 2 movement (verified 11/11/2026)
- [x] Lint, typecheck and build clean
- [x] `npm test`: 15 files, **67 tests**, including input (WASD/arrows mapping, diagonal = unit length, opposite keys cancel, jump latch, joystick dead zone and rim), movement (acceleration ramp, diagonal no faster, deceleration stop, hop peak and landing, no double jump), skeleton (an elbow and knee on every limb that actually bend; knees bend back and elbows forward in every greybox pose; feet grounded; per-joint blend), animator (eases into walk, air blend, stride-synced cycle), follow camera (scale per short side, clamping and centring, easing), and the training-yard scene with real physics (walk speed and stop, front/back and diagonal, wall containment, **sliding along walls**, pillars block, hop, camera follows, clean unload)
- [x] `npm run e2e`: 8 passed, 2 correctly skipped (each movement test runs on its own platform). Desktop keyboard: moves right, faces right, stops; moves up; Space hops and lands; cannot pass the left wall; camera follows; **touch controls hidden on desktop**. Mobile: a real touch drag (CDP) shows the joystick and moves the fighter; release stops it and hides the stick; JUMP button hops; no page errors
- [x] GitHub Pages sub-path build loads and runs

## 0e. Phase 3 camera (verified 11/11/2026)
- [x] Lint, typecheck and build clean
- [x] `npm test`: **92 tests**. Framing: alone, zooms to fit, the 17 m limit keeps the player on screen, ignores far fighters. Smoothness: no snapping after a knockback (≤ 0.25 m pan and < 0.15 m zoom per frame). Shake: shakes then fully settles, trauma² scaling, smooth between frames, capped. Scene: frames player and dummy and zooms out as they separate, both stay on screen; dummy can be shoved and settles; impact shakes then settles; dummy unloads.
- [x] `npm run e2e`: 11 passed (desktop and mobile; keyboard and touch tests skipped on the other platform by design). New: the camera zooms out to keep both fighters on screen within limits; debug **P** shakes and settles; **P** does nothing without the debug overlay.
- [ ] **Flaky watch:** the "camera zooms out" e2e failed once in a full parallel run, then passed alone and in two further full runs. Suspected timing under CPU load; the exact failing assertion was not captured. Watch in CI; if it recurs, capture the error-context file.

## 0f. Phase 4 office, combo and door (verified 11/11/2026)
- [x] Lint, typecheck and build clean
- [x] `npm test`: **127 tests**. Office layout (12 cubicles, 6 per side; boss-room arrangement; distinct looks; bounds; no solid overlaps; spawns; closed door = 2 regions, broken = 1; cubicles reachable; open aisle). Combo (single jab; jab → hook → heavy flow; finisher strongest; reset; no mash-through; flying kick once per jump; door strengths). Door rule (contact never; light strikes no; kick, heavy strike and heavy knockback yes). Capsule hits (whole path, facing side only). Boxer stance (slightly bent, staggered); jump stance (rise knee up, fall tucked). Office scene with real physics: walking never opens the door; jab and hook don't break it, the finisher does and the way is clear; the flying kick does; a knocked-back dummy does; three presses standing still land three hits; the camera follows into the boss room smoothly.
- [x] `npm run e2e`: **14 passed** in 3 consecutive full runs. New: shoving the dummy against the door keeps it shut, the 1-2-3 combo smashes it, walk into the boss room, camera follows; jump peak > 0.8 m; the touch MELEE button throws the jab.
- [ ] **Watch:** one earlier full run had a one-off mobile smoke-test failure that did not recur in later runs (cause not captured).

## 0g. Phase 5 combat engine (verified 11/11/2026)
- [x] Lint, typecheck and build clean
- [x] `npm test`: **152 tests**. Combatant rules (damage, crit seeding, block chip and stamina, parry, guard break, dodge invulnerability and cost, stamina regen delay, stun, knockdown, KO and respawn); combat scene (combo damages the dummy, block reduces damage, parry stuns the attacker, dodge avoids a hit, KO and respawn, dummy attacks); input queue (two quick taps both kept, one per step; mashing capped at 3).
- [x] `npm run e2e`: **16 passed**, and **96/96** across 6 repeats of the whole suite (`--repeat-each 6`). New: combo damage with floating numbers, hold J to block, T toggles dummy attacks, an unguarded player takes damage, Shift dodges.
- [ ] V Owner playtest of feel: block timing, parry window, dodge distance, damage numbers (values provisional, OQ-05)

## 0h. Owner feedback round (verified 11/11/2026)
- [x] Lint, typecheck and build clean
- [x] `npm test`: **166 tests**. New: compact office (≤ 30 m wide, ≤ 7.5 m aisle, one connected area, no enclosed pockets); props (jab shoves a chair and it is planted again; jab + hook breaks it into pieces and the way is clear; a desk breaks and its monitor falls to the floor; desk items ride along; a metal cabinet never breaks but moves; walking never shoves a desk); get-up state (cannot act, invulnerable, then free); flying kick slide < 3.5 m (was about 5 m+ in the same test); combo variants (3 looks per attack, never twice in a row, same attack data); game loop time scale.
- [x] `npm run e2e`: **48/48** over 3 full-suite repeats. New: holding MELEE never selects or highlights its label (user-select none, transparent tap highlight, long-press menu blocked).
- [x] V Screenshots: `docs/screenshots/office-compact-overview.png`, `props-chair-shoved.png`, `props-chair-broken.png`, `props-boss-desk-smashed.png`, `fall-and-get-up.png`, `combo-variants.png`.
- [ ] V Owner check on a real phone: holding MELEE no longer highlights the label.

## 0i. Phase 6 abilities (verified 11/11/2026)
- [x] Lint, typecheck and build clean
- [x] `npm test`: **189 tests**. Caster (phases and release event, cooldown, stamina, busy, airborne, meter gating and charge, interrupts except the ultimate, no interrupt after release); burn (damage over time, can KO); stamina spending; invulnerability; ability input queue and keys. In the arena: Fire Bolt hits, burns and fires its sound hooks; a pillar stops it; cooldown and stamina gating; Flame Dash distance, hit and fading trail; Eruption warns first, then knocks down only inside the ring; Meteor Fist needs a full meter, leaps (lifted), lands on the target, empties the meter; damage charges the meter; a hit during the wind-up cancels the bolt; fire burns a desk until it breaks.
- [x] `npm run e2e`: **18 passed**. New: Q fires a bolt that damages the dummy, the bar shows the cooldown, F does nothing without a full meter; touch shows five combat buttons and A1 casts.
- [x] V Screenshots: `docs/screenshots/phase6-abilities.png` (bolt in flight and hit, flame trail, eruption warning and blast, meteor leap with landing warning, impact, ultimate ready).
- [ ] V Owner playtest of ability feel and balance (values provisional, OQ-05)

## 0j. Hit feel and KO dissolve (verified 11/11/2026)
- [x] `npm test`: **194 tests**. New: a landed jab flashes the target, queues `punch-light`, recoils the puncher and freezes the next step (hit-stop); the finisher sounds `punch-heavy`; a held guard sounds `block` with no flash; a KO queues `ko`, the dummy stays visible while fainted, fades while `dust` plays, is gone before respawn and is fully visible after; every impact, ability and KO sound id has a recipe; the sound board is silent without Web Audio.
- [x] `npm run e2e`: **36/36** over 2 repeats.
- [x] V Browser (frozen frames): white flash with contact star on a jab; KO blow; lying; dissolving into dust; gone (`docs/screenshots/hit-feel-and-ko-dissolve.png`). Played sounds confirmed in order (`punch-light`, `ko`, `dust`), no console errors.
- [ ] Owner listening check on real speakers or headphones (sound cannot be judged in headless tests).

## 0k. Punch Clash (verified 11/11/2026)
- [x] `npm test`: **207 tests**. Trigger (both sides required, window, range, cooldown); rules (mash duration and final stretch within the owner's ranges, presses count only while mashing, both build power, exchange speeds up and spikes, 5% stalemate band, finisher scaling and 3–6 frame hit-stop). In the arena: a natural exchange (jabs, blocking the dummy's replies) triggers a clash; fast mashing wins (camera closes in, finisher damage, loser knocked down and back, camera returns); no mashing loses; a near-tie is a stalemate (both thrown back, no damage); beats sound louder as it builds; contacts cleared after.
- [x] `npm run e2e`: **19 passed** (new: real keyboard mashing fills the bar, result banner, clash sounds).
- [x] V Screenshots: `docs/screenshots/punch-clash.png` (normal, lock-up, mid, final stretch, finisher, camera back).
- [ ] Owner playtest: is 6.5 presses/s the right challenge for the training dummy?

## 0l. Wall transparency (verified 11/11/2026)
- [x] `npm test`: **211 tests**. A pillar in front of a fighter fades smoothly (mid-fade seen, then 30%) while the other pillars stay solid; it restores to 100% when the fighter walks away; in the open office doorway only the covering wall sections fade; nothing fades when nothing covers a fighter.
- [x] V Screenshots: `docs/screenshots/wall-transparency.png`.

## 0m. Aimed ultimate (verified 11/11/2026)
- [x] `npm test`: **214 tests**. I enters aiming at the soft-locked target with the meter untouched; WASD moves the spot, not the fighter; I launches and the leap lands on the spot (within 0.8 m) away from the dummy, which is unharmed; the spot is clamped to the maximum range; a drag places it directly; a hit while aiming cancels it and keeps the meter; keys K/L/O/I.
- [x] `npm run e2e`: desktop I → W → I lands up the screen; touch hold–drag–release on ULT jumps where dragged.
- [x] V Screenshots: `docs/screenshots/ultimate-aiming.png` (aim at the target, aim moved, mid-leap).

## 0n. Walking and running (verified 11/11/2026)
- [x] `npm test`: **216 tests**. Legs alternate and each fist swings opposite its leg; the swinging foot lifts; running strides wider, leans more and pumps the arms harder, with no locked knees; one stride of distance = one cycle at walk and run speeds; idle → walk → run weights blend by speed and ease rather than snap; the walk keeps the guard up.
- [x] V Frames: `docs/screenshots/walk-run-gait.png` (run cycle; turn and start-up).

## 0q. Confident gait (verified 11/11/2026)
- [x] `npm test`: **231 tests** (the four "walk keeps the guard up" cases replaced by one confident-gait test, SUP-06). Walk and run, sampled at 40 phases: hips high (walk > 0.70 m, run > 0.66 m), chest near upright (walk > −6°, run > −17°), head level (< 10°), fists between hips and head and within 0.4 m of the chest, elbows bent; legs still alternate, no locked knees, the run out-strides the walk.
- [x] V Frames: `docs/screenshots/confident-gait.png` (pose sheet and in-game run).

## 0r. Diagonal wall and walk-through door (verified 11/11/2026)
- [x] `npm test`: **232 tests**. The door starts shut and solid; a walk into it swings it open (not broken), the player walks through into the boss room, it swings shut once clear and opens again from the other side; a brush along it does not open it; jab and hook still do not break it; the finisher, a flying kick and a knocked-back body still smash it; office layout tests (connected rooms, no pockets, enterable cubicles) pass with the diagonal wall.
- [x] `npm run e2e`: **24 passed**. Walk into the door → open → boss room → it shuts; the 1-2-3 combo still smashes it.
- [x] V Screenshots: `docs/screenshots/office-curved-wall.png`, `docs/screenshots/office-door-walkthrough.png`.
- [ ] Owner on a phone: the door is easy to spot and walking through feels natural.

## 0s. Fire sounds and music (verified 11/11/2026)
- [x] `npm test`: **238 tests**. The menu has its own theme and every map its own different fight track; every track well formed (patterns, lengths, tempo, note range); fight tracks have a kick on every downbeat and are faster than the calmer menu theme (no snare); scale degrees and the loop; Fire Bolt plays `fireball-cast` and `fireball-impact`.
- [x] Browser: after the first key press the map's track plays (`yard-fight`, `office-fight`; `?music=menu-theme` plays the menu theme); Fire Bolt and Meteor Fist play their new sounds; no console errors.
- [ ] Owner on real speakers: fire punches/kicks, Fire Bolt and Meteor Fist sound like fire with fury; the music suits each map and the menu.

## 0t. Pickup, carry and throw, first slice (verified 11/11/2026)
- [x] `npm test`: **248 tests**. Utility action reads pick up near an object and throw while carrying; the object follows the fighter overhead; melee does nothing while carrying and walking slows; a short press throws it at the dummy, which is hurt, and the chair lands and is planted again; holding puts it down without hurting anyone; a monitor grabbed from a desk and thrown into a wall shatters; the touch utility button still jumps with nothing near; G/U keys, the interact queue and the throw tuning rules.
- [x] `npm run e2e`: **26 passed**. Desktop G picks up a boss-room chair and throws it over the meeting table into the dummy; touch utility button reads GRAB then THROW.
- [x] V Frames: carry overhead (arms up), flight over the table, the dummy floored.
- [ ] Owner playtest: throw feel (speed, range, damage), carry speed, the GRAB/THROW button on a phone.

## 0u. Furnished office (verified 11/11/2026)
- [x] `npm test` 248/248 with the new furniture: aisles walkable end to end, no solid props overlapping, every area connected, every prop kind has material, mass and durability.
- [x] `npm run e2e` 26/26. V Screenshot: `docs/screenshots/office-furnished.png`.

## 0v. 2.5D isometric view (verified 11/11/2026)
- [x] `npm test`: **253 tests** (new: projection round trip and floor matrix, height straight up, depth = x + y, screen-relative keys at full speed, sideways screen offsets). Camera, occlusion and office tests updated to the view's units; combat suite unchanged and passing with free facing and soft lock.
- [x] `npm run e2e`: **26 passed** (movement tests now in screen terms: D right, W up, D+S into the door; camera zoom-out by on-screen gap; touch ultimate leap up the screen from a clear spot).
- [x] V Screenshots: `docs/screenshots/iso-office-overview.png`, `docs/screenshots/iso-office-play.png`.
- [ ] Owner on a phone: frame rate and readability; the fire head; walking feel with screen-relative controls.

## 0w. Dodge button and tough metal (verified 11/11/2026)
- [x] `npm test`: **256 tests**. Dodge cooldown grows with weight (55 < 70 < 140 kg; the heavy fighter still waits when the light one can dodge again); the default stickman's Dodge clip is the roll and Inferno's the flame; weight flows from the stats profile; a steel drawer takes 45% of each blow and needs more combos than wood; a steel cabinet keeps 450 − 45% of a combo.
- [x] `npm run e2e`: **27 passed** (new: the touch DODGE button dodges and refills).
- [x] V Frames: `docs/screenshots/dodge-roll-and-flame.png`.
- [ ] Owner: dodge feel on a phone; the roll and the flame.

## 0x. Phase 7 slice 2 (verified 11/11/2026)
- [x] `npm test`: **261 tests**. Lift limit (a 5 kg limit cannot lift a 12 kg chair); the aim indicator points at the target and lands within throw range; Inferno's thrown chair hits and sets the dummy alight; a broken extinguisher plays the foam sound; every desk has an extra throwable and extinguishers stand by the walls.
- [x] `npm run e2e`: **27 passed**.
- [x] V Screenshots: `docs/screenshots/throw-aim-indicator.png`, `docs/screenshots/fire-throw.png`.
- [ ] Owner playtest: throw arc readability; fire throws; foam.

## 0y. Furniture facing, glass door, breakable wall (verified 11/11/2026)
- [x] `npm test`: **263 tests**. A full combo chips one wall section a little; it takes at least five combos to break it, and only that section breaks; one broken section stops a fighter; two side by side let them walk into the boss room.
- [x] `npm run e2e`: **27 passed**.
- [x] V Screenshots: `docs/screenshots/office-tall-glass-door.png`, `docs/screenshots/wall-hole-and-cracks.png`.
- [ ] Owner: furniture now faces the room; the wall height and glass door; punching a hole.

## 0z. Desktop controls, Settings, four-hit combo, quick dodge (verified 11/11/2026)
- [x] `npm test`: **280 tests**. Default bindings match the owner table; every conflict refused with the action named; the launch key may share only with attack or ultimate; reserved keys refused; settings saved, restored and repaired; rebinds apply at once; paused input ignored; sprint ≈ ×1.45; mouse-hovered ultimate lands where hovered and the click never punches; four-strike combos (base and Inferno).
- [x] `npm run e2e`: right click dodges with no context menu; dodges follow the held key and back-step with none; F + hover + click launches Meteor Fist; Settings pauses, saves volumes and keys across a reload, shows the conflict message, resets.
- [x] V Screenshots: `docs/screenshots/quick-dodge-forward-back-side.png`, `docs/screenshots/settings-controls-conflict.png`.
- [ ] Owner: feel of sprint, quick dodge and four-hit combo; settings layout; physical mouse right click in your browser.

## 0za. Running and sprinting (verified 11/11/2026)
- [x] `npm test`: run and sprint have a flight phase, heel kick, knee drive and arm pump, never lock the knees; sprint leans harder, strides longer and blends in at sprint speed; feet keep pace with the ground.
- [x] V `docs/screenshots/run-sprint-cycle.png`, `docs/screenshots/sprint-in-game.png`.
- [ ] Owner: run and sprint feel in the browser.

## 0zb. Inferno redesign and Magic Attack VFX Standard (verified 11/11/2026)
- [x] `npm test` **289**:
  - Fire Beam charges for 2 s with no damage, then hits at least 5 times, pushes and burns;
  - close hits deal more than 1.5× far hits; it does not reach 8.5 m;
  - walls stop it; the falloff rule is bounded and never rises with distance;
  - Inferno's numbers: Eruption 300 to 135, Fire Beam about 135 to 60.
- [x] Doorway: the posts meet the leaf and the wall flush; no wall reaches into the doorway.
- [x] V `docs/screenshots/inferno-fx-sheet-1.png`, `inferno-fx-sheet-2.png`, `inferno-flame-body.png`, `doorway-office-side.png`, `doorway-boss-side.png`.
- [ ] Owner: the feel of the Fireball, Fire Beam and Eruption; Inferno's new look; death by fire.

## 0zc. Phase 8 presentation targets (verified 12/11/2026)
- [x] Combo count and MISS (PRS-4); shield flare (PRS-5); stunned stars and status chips (PRS-6); ultimate showcase (PRS-8); top HUD with portraits, clock and last action (PRS-10).
- [x] The kit's animation set is complete; every built-in character validates.
- [x] V `docs/screenshots/phase8-top-hud.png` (desktop and Pixel 7).
- [ ] Owner: HUD layout on your phone; the showcase flash; the combo callouts.

## 0zd. Rampage, menu, phone layout (verified 12/11/2026)
- [x] Rampage: slower than Inferno; a 3-hit combo with a knockdown finisher; Ground Smash knockback; Crushing Strike stun; Rhino Charge breaks a wall section and keeps its line; lifts a drawer unit (Inferno cannot) and throws it for over 200; Rampage Mode +15% speed and -15% damage for 8 s.
- [x] Main menu → Rampage in the Colosseum → Leave game back to the menu (e2e).
- [ ] Owner: Rampage's feel and look; fullscreen and layout on your phone.

## 0o. Office centre cubicles and breakables (verified 11/11/2026)
- [x] `npm test`: **220 tests**. 12 cubicles as six back-to-back pairs (north and south partners share a back panel, in the centre); every cubicle has chair, computer, keyboard, mouse and drawer pedestal; aisles and every walkway connected; every cubicle enterable; boss room sealed until the door breaks; tough tables, drawers and cabinets; a table survives a full combo and breaks on the second (wood sound, keyboard falls); a punch shatters a monitor into glass shards; a surviving desk item is knocked off; a steel drawer rings when hit, survives a combo and breaks with a metal sound; a cabinet takes 240 and moves.
- [x] `npm run e2e`: office door flow from the open area before the door.
- [x] V Screenshot: `docs/screenshots/office-centre-cubicles.png`.

## 0p. Data-driven characters (verified 11/11/2026)
- [x] `npm test`: **234 tests**. Owner's seven cases: Base Stickman with shared profiles; Inferno (fire, taekwondo, its own and fallback animations, moveset, multipliers, effects, audio, kit); aerial attacks disabled (moves and starters removed, still valid, nothing happens in the air); Punch Clash disabled (a sustained exchange never clashes, in the arena); missing custom animation (style then default); fallback animations (safe clip with a warning; unknown clip skipped and reported); invalid moves (clear messages; the game falls back to the Base Stickman without crashing). Plus validation limits and references, impossible combo routes, all built-ins valid, MoveController routes, inputs, aerial once per jump and variants, and **no character names in shared code**. In the arena: Inferno's fist flames, forward-tap kick string, burning fire roundhouse, downward fire kick with ground bounce, jump/block/disintegration off, wall bounce.
- [x] `npm run e2e`: **24 passed** (new: editor validates, capability toggle, clear stat error, Try in game plays the draft; `?character=` picks the fighter; an unknown character shows a message and stays playable).
- [x] V Screenshots: `docs/screenshots/character-editor.png`, `docs/screenshots/inferno-data-driven.png`.

## 1. Build and code health (every change)
- [ ] `npm run lint` passes (Biome)
- [ ] U `npm run typecheck` exits 0
- [ ] U/I `npm test` passes; no skipped tests without a recorded reason
- [ ] `npm run build` exits 0; no bundler warnings left untriaged
- [ ] B smoke test: app loads, canvas renders, **zero console errors**, no failed network requests
- [ ] No secrets, `.env` files or credentials in the diff

## 2. Movement and physics (REQ-PHY)
- [ ] U forward, backward, lateral, diagonal movement (diagonal not faster than cardinal)
- [ ] U acceleration, deceleration, turning rate per fighter data
- [ ] U/B jump, gravity, ground detection, landing
- [ ] B slopes, steps and stairs; no getting stuck on furniture edges
- [ ] B wall collision with no tunnelling at max speed and max knockback
- [ ] U knockback scales with Knockback Resistance and weight
- [ ] I rigid bodies sleep when idle; cosmetic objects use no expensive physics

## 3. Camera (REQ-CAM)
- [ ] B top-down follow with smoothing; auto-zoom keeps all fighters framed within zoom limits
- [ ] B wall obstruction and furniture obstruction (no clipping), recovery after obstruction
- [ ] B opponent framing in combat
- [ ] B stability during knockback and fast movement
- [ ] V screenshots at desktop and mobile aspect ratios

## 4. Combat (REQ-CMB)
- [ ] U hit, miss, block, dodge, interrupt, counter, recovery outcomes
- [ ] U hits depend on 2D position (plus airborne state), facing, range, timing; obstruction blocks hits; **no guaranteed hits**
- [ ] U melee (Button 1) has **no stamina cost**
- [ ] U stamina spend and regeneration; ability refused when stamina is insufficient
- [ ] U cooldowns start, tick and reset correctly; not bypassable by input spam
- [ ] U critical chance and critical damage applied
- [ ] U knockback direction and magnitude
- [ ] U defeat state triggers exactly once
- [ ] I combo chains and windows (if adopted)
- [ ] I pairwise fighter matchup regression (Phase 9)

## 5. Abilities and ultimates (REQ-ABL)
- [ ] U each ability: target validation, stamina, cooldown, range, hit detection, interruption
- [ ] I animation events trigger hitboxes, VFX and SFX on the correct frame
- [ ] U ultimate charge or cooldown rule (per OQ-04)
- [ ] V presentation targets PRS-1 to PRS-11 (if adopted, OQ-15): readable wind-up, impact layering, callouts, trails, ultimate beat

## 6. Animation (REQ-ANI)
- [ ] I every required animation state exists for each fighter (asset validation test)
- [ ] V smooth blends: idle ↔ move ↔ attack ↔ hit reaction ↔ knockback ↔ pickup ↔ throw
- [ ] V no T-poses, foot sliding beyond tolerance, or snapping on transitions
- [ ] V each fighter's animation set is distinct (no recolour reuse)
- [ ] U every idle and movement pose keeps a fighting stance: fists at or above chest height and in front of the body; lead foot stays ahead and feet never cross (pattern: `tests/unit/animation/skeleton.test.ts`)
- [ ] I no two fighters reference the same idle, movement or attack clip (automated check over fighter data, REQ-ANI-7)
- [ ] V side-by-side capture of all fighters idling and walking shows clearly different stances and gaits

## 7. Environment and objects (REQ-ENV, REQ-PHY-5..13)
- [ ] B all office prop categories present; greybox labelled
- [ ] I reachability: every walkable zone reachable; nothing blocks incorrectly
- [ ] U/I pickup validity (mass limits per fighter), carry, aim, throw
- [ ] I thrown objects collide with fighters, walls, furniture and floors; bounce and roll
- [ ] I glass shatters, wood topples or breaks, metal resists, indestructible movables never break
- [ ] I debris cleanup and limits; no runaway object counts
- [ ] I sand impairs visibility or accuracy temporarily (per OQ-12)
- [ ] I fighter-specific object interactions (Titan, Shadowfang, Ronin, Phantom, Inferno)

## 8. AI (REQ-AI)
- [ ] I navigation around office furniture; unstuck recovery
- [ ] I approach, retreat, circling, dodge, block, counter, object use
- [ ] I respects cooldowns and stamina (same rules as players)
- [ ] I difficulty levels differ in behaviour quality; personalities distinct
- [ ] I no single-behaviour spam over a 3-minute soak test

## 9. Controls and HUD (REQ-CTL)
- [ ] B desktop: **no** joystick and **no** mobile combat buttons visible
- [ ] B mobile/tablet emulation: left joystick + **exactly five** right buttons in order (melee, A1, A2, A3, ultimate)
- [ ] D simultaneous touch (move + attack) on a real phone and a real tablet
- [ ] D landscape layout; safe areas and notches
- [ ] B key rebinding, conflict prevention, reset defaults, persistence of bindings
- [ ] B cooldown and stamina indicators update correctly
- [ ] B multiple viewport sizes; accessibility (contrast, touch target size)
- [ ] U tap Button 1 = melee; hold ≥ threshold (0.2 s) = block; release ends block (REQ-CTL-11)
- [ ] U stick flick triggers dodge in the flick direction; ordinary steering never does; double-tap mode works (REQ-CTL-12)
- [ ] B utility button: jump by default; pick-up icon near a throwable; throw while carrying; hold to drop; visually distinct from combat buttons (REQ-CTL-13)
- [ ] B soft target lock: nearest visible opponent; tap or Tab switches; aim assist never guarantees a hit (REQ-CTL-14)
- [ ] B both desktop presets (keyboard + mouse, keyboard only) work and rebind (REQ-CTL-15)
- [ ] B touch laptop: HUD switches to touch on first touch and back on keyboard or mouse input

## 10. Tutorial (REQ-TUT)
- [ ] B new player: tutorial starts; covers every REQ-TUT-2 topic
- [ ] B instructions adapt to keyboard vs touch
- [ ] I completion persisted server-side; returning player not forced through it again
- [ ] B replay from menu
- [ ] I Skip visible **only** for server-verified admins; a forged client flag is rejected
- [ ] I skip does not mark an ordinary user's tutorial complete

## 11. Game modes (REQ-MOD)
- [ ] I Practice Zone: fighter select, health restore, dummy config, dummy attacks toggle, respawn, restart
- [ ] I 1v1 entry cost and rewards from config
- [ ] I 3v3: random pool of five, select exactly three
- [ ] I Ladder Run difficulty increases per step
- [ ] I Story Mode: opponents, arenas, challenges, bosses
- [ ] I win, loss, draw, exit flows; rewards settled exactly once (idempotent)

## 12. Persistence, backend and security (REQ-BE, REQ-ECO, REQ-PRG)
- [ ] I profile persists across sessions and devices
- [ ] I stats tracked: matches, wins, losses, win rate, damage, KOs, ability and ultimate usage, unlocks
- [ ] I token ledger: every change is an auditable transaction; no negative balances; no double-spend
- [ ] I rewards, purchases, unlocks, tutorial completion server-validated; tampered client requests rejected
- [ ] I admin role verified server-side; the `admin128` username alone grants nothing
- [ ] I published config: defaults, versioning, audit history, rollback
- [ ] I migrations reversible in dev; access policies tested
- [ ] Security review: no secrets client-side; dependency audit

## 13. Performance (REQ-PRF; targets pending OQ-10)
- [ ] D frame rate on target desktop and mobile devices during a 3v3 with destruction
- [ ] D memory stable over a 20-minute session (no leaks)
- [ ] B initial load time and asset sizes within budget
- [ ] D input latency acceptable on touch devices
- [ ] I particle and debris budgets enforced on mobile

## 13b. Rampage Buffer and Inferno updates (owner, 12/11/2026)
- [x] Rampage Buffer: grey muscular human, round head with glowing eyes, twice Inferno's size (browser check)
- [x] Rampage Charge: 0.5 s two-legged wind-up, long fast run on two legs, stops in the target or a wall with a collision burst (`rampage.test.ts`)
- [x] Heavier objects take longer to lift; rooted while lifting; no throw until overhead (`throwing.test.ts`)
- [x] Fire Beam follows the mouse or a swipe while it pours; Inferno stays rooted (`ability-world.test.ts`, `input.test.ts`, browser check)
- [ ] Real-device check of swipe steering on a phone (manual)
- [x] Rampage Buffer at 1.6x, bodybuilder V-taper, wearing pants (browser check, `rampage.test.ts`)
- [x] Rampage Buffer heavyweight idle, walk and run: forward lean, low planted steps, less bounce, arms opposite legs (`heavyweight-motion.test.ts`, browser check)
- [x] Admin editor: the Opponent selector opens Try in game against the chosen character (browser check)

## 13c. Necro and summons (owner, 12/11/2026)
- [x] Necro: 3-hit staff combo ending in a knockdown; slightly slower than Inferno (`necro.test.ts`)
- [x] Soul Drain heals half its damage; Death Eruption lands at the target and traps; Undead Army raises 3 allied skeletons that hunt enemies, never hit him, and crumble; never more than 4; never inside walls or furniture; Death's Dominion ×1.5 ability damage and +2 skeletons (`necro.test.ts`)
- [x] Mage idle upright with straight legs; summon pose levitates with the free arm raised (`necro-motion.test.ts`)
- [x] Bone staff in his left hand planted at rest, skull eyes glowing while casting, purple energy (browser check)
- [x] No eyes on any stickman (browser check)

## 13a. HUD buttons (owner, 12/11/2026)
- [x] Ability bar and touch ability buttons show each ability's picture; the name appears on hover
- [x] No button's text goes outside its button on desktop, a portrait phone or a sideways phone (`tests/e2e/button-fit.spec.ts`)

## 13d. Controls, abilities, movement and climbing (owner, 12/11/2026)
- [x] J/K/L/F/R defaults; K only the ultimate; saved layouts reset to the new defaults (`bindings.test.ts`, `input.test.ts`)
- [x] Aimed abilities: own key enters and confirms, WASD/joystick moves the target (Teleport faster), Escape/✕ cancels, on-screen instructions (`abilities.test.ts`, `necro.test.ts`, `controls.spec.ts`, `phase6.spec.ts`)
- [x] Fourth abilities: Flame Detonation, Grapple Slam, Grave Chains (`fourth-abilities.test.ts`)
- [x] Walk without Shift, run with Shift, relaxed idle after 3 s (`walk-run-relax.test.ts`, `fourth-abilities.test.ts`)
- [x] Braxon's charge runs until a wall (`rampage.test.ts`); Braxon head and pelvis (browser check)
- [x] Jump onto a desk, ledge grab and climb with Space, hit at ~70% falls, fall damage by height and weight (`climbing.test.ts`); climb poses with the elbow press (`walk-run-relax.test.ts`, browser check)
- [x] Fighter details: stat bars in the fighter's colour, unique combo icons; top HUD restyle (browser check, desktop and phone)
- [ ] Heavy steel cabinet sound: listen on a real device (not verifiable in the cloud browser)

## 13e. Necro and Shroud reworks, throws, music (owner, 12/11/2026)
- [x] Undead Army skeletons crumble after 10 s (`necro.test.ts`)
- [x] Curse of Decay: hit applies -30% damage dealt, -20% defence for 6 s; miss does nothing; fade effect and sound at the end (`necro.test.ts`, `combatant.test.ts`); rot and chevrons visible (browser)
- [x] ~~Shadow Escape~~ replaced by Bloodfade (SUP-34)
- [x] Bloodfade: darts in, one stab (60–90 direct), bleeding (~30 more, never more), flinch, springs >3.5 m back still facing the foe, `blade-pierce` sound (`shroud.test.ts`)
- [x] Stalker Lunge: three separate stabs, each its own sound and blood; bleeding refreshed never stacked; both abilities back to back stay between 150 and 260 total (`shroud.test.ts`)
- [x] Rampage Mode: other cooldowns 25% shorter (running and new), the ultimate's untouched, normal after (`rampage.test.ts`, `ability-caster.test.ts`)
- [x] Browser: Stalker Lunge plays blade-stab-1/2/3 with blood spray; Bloodfade -77 and spring back; no console errors (13/11/2026)
- [x] Hunting Frenzy: bulb sound, opponent sight 1.6 m for 8 s, Shroud unlimited, knife +10% (`shroud.test.ts`); night vision and darkened view (browser)
- [x] Thrown furniture: no yaw spin, at most a quarter-turn pitch, same throw same turn (`throwing.test.ts`)
- [x] Battle music starts at FIGHT and keeps playing (`music.spec.ts`); loop points and format choice (`music.test.ts`)
- [ ] Listen: music balance under combat sounds, loop seam, stinger timing with the voice (real device)

## 13f. Grapple Slam, traversal, falls and landings (owner, 13/11/2026)
- [x] Grapple Slam hit: arms overhead while hoisting, a fast drop into the slam pose, dust, screen shake, knockdown and knockback (`tests/integration/scenes/fourth-abilities.test.ts`, `tests/unit/animation/grab-poses.test.ts`, browser screenshots).
- [x] Grapple Slam miss: hands close on air, stumble forward; no slam, no damage (same tests, browser screenshots).
- [x] Walking along neighbouring bookshelves across a small gap stays on top, never hangs (`tests/integration/scenes/climbing.test.ts`, office browser run: height stayed 2 m).
- [x] Gap too wide drops; a slightly taller neighbour is stepped onto; the floor never borrows support from nearby furniture (`tests/unit/physics/climbing-rules.test.ts`).
- [x] Walking off a bookshelf: firm squat, no damage, no dizzy, acting again within 0.5 s.
- [x] Jumping off a bookshelf: damage once by the real drop, collapse flat, get-up, no acting until up.
- [ ] Owner playtest: the feel of the falling pose, the squat depth and the face-down push-up get-up on a phone.

## 13g. Redesign default, damage balance, rising walls (owner, 13/11/2026)
- [x] Every fighter shows its redesign without a page option (browser screenshots of Inferno, Titan, Necro, Shroud).
- [x] Tap strings light then a moderate finisher; whole string under 20% HP (`tests/unit/characters/damage-balance.test.ts`).
- [x] Each heavy below the fighter's damaging abilities and still knocks down (`tests/integration/scenes/fourth-abilities.test.ts`).
- [x] Furniture keeps its feel under melee (`tests/integration/scenes/props.test.ts`).
- [x] Taller walls always shown; the front glass never hides the fight (browser screenshot of the office).
- [ ] Owner playtest: fight length and feel with the new damage; wall rise look on a phone.

## 13h. Thrown furniture and AI opponents (owner, 13/11/2026)
- [x] Thrown furniture breaks where it lands (`tests/integration/scenes/throwing.test.ts`).
- [x] Each fighter as the AI uses melee, its heavy and at least two abilities in a 25 s fight (`tests/integration/scenes/ai-opponent.test.ts`).
- [x] The AI climbs onto a desk after the player; the training dummy stays still (same file).
- [x] Menu opponent picker: dummy by default; picking Shroud starts a fight against Shroud (`tests/e2e/menu.spec.ts`).
- [ ] Owner playtest: AI difficulty and feel on a phone; AI getting stuck behind furniture (no path-finding yet).

## 13i. AI path-finding, difficulty, Tournament (owner, 13/11/2026)
- [x] A* routes round a wall, never through it; sealed walls give no route (`tests/unit/ai/nav-grid.test.ts`).
- [x] The AI walks round a wall to the player; Hard attacks more than Easy (`tests/integration/scenes/ai-opponent.test.ts`).
- [x] Bracket rules: sizes 4/8/16, random draw, byes, results final, eliminated never return, stage advance, placements, flow and record (`tests/unit/modes/tournament.test.ts`).
- [x] Match mode: AI battles end once, KO ends a match with no respawn, Skip battle settles on health (`tests/integration/scenes/match-mode.test.ts`).
- [x] Full tournament in the browser: menu, bracket, fight, skip, final, champion; watch an AI battle and skip it (`tests/e2e/tournament.spec.ts`).
- [x] Bracket entries never clipped (16-fighter bracket and champion screen screenshots).
- [x] Fighters square up about 3 m apart, facing each other, through READY... FIGHT! (`tests/integration/scenes/fight-start.test.ts`, office screenshot).
- [x] Landscape menu fits a Pixel 7 in landscape without scrolling; portrait shows the turn-your-phone screen; details show the new lore (screenshots).
- [ ] Owner playtest: tournament pacing on a phone, AI difficulty feel; full-screen and landscape lock on the owner's phone (browser support varies, iPhone Safari cannot lock).

## 14. Regression (every milestone)
- [ ] Full automated suite green
- [ ] Previous milestones' acceptance tests re-run
- [ ] QA specialist read-only review recorded with pass/fail
- [ ] `docs/project/DEVELOPMENT_PROGRESS.md` updated with evidence, branch and commit hash

## Landscape, settings, controls, tournament watching (13/11/2026; REQ-UI-31, REQ-MOD-8)
- [x] Upright phone (Pixel 7): game laid out in landscape, no rotate screen, joystick drag follows the turned screen (e2e `landscape.spec.ts`, screenshot)
- [x] Combat controls hidden on the menu after touching and scrolling; Settings button visible (e2e)
- [x] No combat controls on the tournament draw or in watched battles; shown in the player's fight (e2e)
- [x] Watch 4+ AI battles in one stage; one Skip under the draw moves on (unit + e2e)
- [x] Leaving a watched battle or your own fight settles it, shows the result, bracket moves on (e2e)
- [x] Punch Clash in a watched battle: both fighters mash (unit + integration; failed before the fix)
- [ ] Real device: Android Chrome and iPhone Safari held upright and sideways (manual)

## Front end, name, admin screen, fighter select, menu music (13/11/2026; REQ-UI-32..34, REQ-AUD-11)
- [x] Title is the owner's art covering the screen on desktop, a Pixel 7 and a wide window; plates never cropped (e2e `front-end.spec.ts`, screenshots)
- [x] Only Story Mode (locked, explains), Game Modes, Settings, Quit Game; no Admin Panel for players (e2e)
- [x] Name required before Game Modes; empty, unsafe and over-10 names refused; saved; changed in Settings → Profile (unit + e2e)
- [x] Only `addmen1280` (exact) shows the Admin Panel; it holds fighter settings and Move Config (unit + e2e)
- [x] Game Modes: Tournament and 3 vs 3 (coming soon) only; no Ladder (e2e)
- [x] Fighter select: name, title, style, story, 6 stats, 4 abilities and ultimate update on every pick; each fighter's stance shown (e2e)
- [x] Every playable fighter has a distinct stance that fits its rig, feet on the floor, breathing (unit)
- [x] Tournament from fighter select; the draw shows "Name (Fighter)"; HUD shows "Name · Fighter" (e2e)
- [x] One click sound per interface press, none on combat buttons (debug counter, e2e)
- [x] Music rules: menus → menu music; fight → battle music; battle over → menu music (unit `musicFor`)
- [ ] Listen on a real phone: menu music loop seam, ducking on fighter select, fade back after a tournament fight (manual)
- [x] Dodge with a projectile incoming sidesteps to the nearer side; no shot → back-step (unit `dodge.test.ts`)
- [x] Dodge spam: chained dodges cost more, wait longer, lose invulnerability; rest resets (unit)
- [x] Tournament stages Top 16 / Top 8 / Top 4 / Top 2, then a Champion slot (unit + e2e)
- [x] Select stances turned 30-45°, Titan ≥ 1.2× larger with hands on his hips, elbows out (unit, screenshots)

## Practice, tutorial, watched battles, icon (13/11/2026; REQ-UI-35, REQ-AI-9)
- [x] Title has Practice under Game Modes; Practice offers Tutorial and Open Zone (e2e)
- [x] Tutorial: every step finishes only when done, in order; device wording; skip (unit + e2e)
- [x] Open Zone: pick fighter and AI opponent, ENTER, Leave returns to Practice (e2e)
- [x] Watched battles close: winner's mean health left < 35% over four matchups, each > 20 s (integration)
- [x] Showmanship changes only decisions, never damage/health/speed; level fights untouched (unit)
- [x] Title: Titan's head visible on a 2400×1080 fullscreen phone shape (screenshot)
- [ ] Home-screen icon on a real Android and iPhone (manual)

## 3 vs 3 tag team (13/11/2026; REQ-MOD-2)
- [x] Pool of five (all four + one repeat), AI team of three, next standing teammate, bench recovery, AI tag choice, wipe and team health (unit)
- [x] Player tag swaps at the same spot; cooldown blocks a second tag; bench recovers; KO brings the next in; match ends only when a team is down; AI-vs-AI 3 vs 3 plays out with tags (integration)
- [x] Pick three in order (FIGHT disabled until then), fight, tag with H / TAG, leave to Game Modes (e2e desktop + mobile)
- [ ] Play a full 3 vs 3 on a real phone (manual)

## Owner batch 13/11/2026: Titan, Shroud, countdown, fullscreen, Leave, Quit, grab
- [x] Countdown 3, 2, 1, FIGHT (no READY), timed from the supplied clip; combat locked until FIGHT (`fourth-abilities.test.ts`, `music.test.ts`)
- [x] Countdown words one second apart, 0.5 s hold after FIGHT, one clock for text and voice (`fight-intro-timeline.test.ts`, `fourth-abilities.test.ts`, `online-countdown.test.ts`); spectating a 1 vs 1 hides every fighter control (`battle.spec.ts`)
- [x] Tutorial starts with no countdown (`front-end.spec.ts`)
- [x] Fullscreen survives a page change inside the shell (`shell.spec.ts`; also checked by hand in Chromium)
- [x] Leave is labelled "Leave" and returns to the main menu from Open Zone, 3 vs 3 and tournament fights (tournament fight settled first) (`front-end.spec.ts`, `tournament.spec.ts`)
- [x] Quit: no Thanks screen; a tab it cannot close leaves for the referrer or an empty page (`front-end.spec.ts`, `quit-game.test.ts`)
- [x] Grapple Slam on a fighter mid-charge: the charge stops, nothing new can start while held (`fourth-abilities.test.ts`, fails without the fix)
- [x] Rampage Mode: 10% bigger while it lasts, back after; shockwave about 10 damage and a push once, nothing beyond 2.2 m (`rampage.test.ts`)
- [x] Titan's new body (no eyes) and Shroud's hood and mask checked in Chromium (game and fighter select); title art checked
- [x] LOCKED tag on Story Mode no longer clipped
- [ ] Owner check on a phone: fullscreen kept through Practice, Open Zone, Tournament, Tutorial; Quit behaviour on Android
- [x] Undead Army: four skeletons in front of the enemy (the side it faces), 1.8–3.7 m off, facing it (`necro.test.ts`)
- [x] No eyes or mouths on Inferno, Titan, Necro, the dummy (skeleton warriors unchanged); Shroud keeps his mask; flames move on fighter select (strip frames differ); checked in Chromium
- [x] Shroud on fighter select: mask inside the hood; robe has no crossing lines; trim follows the torn hem; checked in Chromium
- [x] Titan after the second reference (ball joints, chest panel, one eye), checked on fighter select and in a fight; no stray line from the head's rim light
- [x] Fighter-select strips (30 frames) render for every fighter (not blank)
- [x] Names with symbols and emojis accepted and shown (fighter select, tournament draw); an emoji counts as one; too long refused (`player-name.test.ts`, `front-end.spec.ts`)
- [x] Typing W A S D, Q E R F and Space into the name screen and the Settings name box writes them as text (`front-end.spec.ts`)
- [x] Game Modes shows Tag Team (no '3 vs 3'); team-pick title and Tag key label renamed (`front-end.spec.ts`)
- [x] Desktop: the first click on the title screen enters fullscreen; the canvas fills the window, nothing scrolls (`shell.spec.ts`)
- [ ] Owner check on a phone and a desktop browser: fullscreen from the first tap, kept across every screen

## AI engagement and blindness (16/11/2026)
- [x] Every pairing of the four fighters, 90 s watched fight: no AI idle over 1.5 s outside a Punch Clash (`tests/integration/ai/engagement.test.ts`; 6 of 10 failed before the fix, up to 8.4 s idle)
- [x] Blinded AI does not track a circling player, keeps moving, tracks again after (`blindness.test.ts`)
- [x] Blinded player: no lock-on, no ability aim help, Bloodfade finds no one, faces the way it walks; help returns after (`blindness.test.ts`)

## Per-fighter controls and Settings split (17/11/2026, Phase 1 A3)
- [x] Rebind, clash refusal, tap/hold, per-fighter independence, persistence and reset (`fighter-controls.spec.ts`, `fighter-controls.test.ts`)
- [x] General Settings has only Audio and Profile; no Fullscreen, Fire Beam or touch-size controls (`fighter-controls.spec.ts`, `controls.spec.ts`)
- [x] In a fight, Esc opens Settings and "Change Fighter Keybinds" opens the fighter being played
- [x] Story Mode gone; Admin lists all characters (`roster.test.ts`, `admin-roster.test.ts`, `menu.spec.ts`)
- [ ] Owner check: Esc behaviour in other browsers (Keyboard Lock support varies) and Hold controls on a real keyboard

## Status-effect registry and bleeding (17/11/2026, Phase 1 B8, B7)
- [x] Registry: damage over time, refresh to strongest, stacking cap, tick intervals, multipliers and slows, sight limit, immunity, cleanse, ended-once, zero duration (`status-effects.test.ts`)
- [x] Combatant keeps burn, KO by burn, reset cleanse; bleeding is x1.1 for 6 s, refreshed never raised, no damage of its own, also scales burn
- [x] Shroud's Bloodfade, Stalker Lunge, Rending Flurry and Hunting Frenzy bleed through the new rule (`shroud.test.ts`)

## Stat pipeline (17/11/2026, Phase 1 B1-B2)
- [x] No buff or status: every final value equals the base, for all four fighters (`final-stats.test.ts`)
- [x] Layer order buff, status, sprint; a slow in the registry reaches final speed
- [x] The damage a hit does matches the pipeline's damage-taken factor
- [x] Rating totals stay within the balance tolerance (`balance.test.ts`)

## Damage relationships, HUD names, furniture (17/11/2026, Phase 1 B3)
- [x] Heavy beats any single light hit; the combo's last hit is above the heavy and within 25% of it, for all four fighters (`damage-relationships.test.ts`)
- [x] Damaging abilities beat the heavy unless they control; damage per second of cooldown inside the ranged (24) and close (32) budgets
- [x] Desktop ability bar shows key, name, icon and cost; no text outside a button (`button-fit.spec.ts`)
- [x] A grounded fighter is never more than 3 cm inside a wall or planted furniture over four 60 s watched fights; the test fails without the fix (`furniture-collision.test.ts`, `depenetrate.test.ts`)
- [x] A step that cancels several actions does not crash the ability world (`ability-world.test.ts`)
- [ ] Owner check: shoving fighters against walls and furniture in the office by hand; the ability names at 1280x720 and on a small laptop

## Fire Beam (17/11/2026, Phase 1 B4)
- [x] Pours 2.4 s with Inferno rooted, frees him a moment after (`fire-beam.test.ts`)
- [x] A hit on Inferno during the pour removes the beam, its ticks and his cast at once; a stun or knockdown from any source does the same; a hit during the charge still interrupts it (fail without `breaksOnHit`)
- [x] AI beam: not a lock. A standing player is always hit; Easy loses a stroll, Normal a walk, Hard a brisk circle, Expert mostly a full-speed circle (`beam-tracker.test.ts`); an Easy AI whose target sidesteps during the charge fires where it last read them and misses (`fire-beam.test.ts`)
- [x] Total beam damage about 31% above the old beam at every range (measured; recorded in TD-076)
- [ ] Owner check: how the beam feels in play against Easy, Normal, Hard and Expert Inferno, and the extra second of rooted pouring

## Necro skeletons (17/11/2026, Phase 1 B5)
- [x] Exactly four; only free slots are raised; a fifth is refused with the meter unspent; a defeated skeleton frees one slot (`necro-skeletons.test.ts`)
- [x] Four skeletons on one target: damage lands, but no stun, knockdown, push or interrupted wind-up (fails without `staggersTargets: false`)
- [x] One hit per swing: no two blows from one skeleton under 0.2 s apart
- [x] Skeletons are frail (67 health)
- [ ] Owner check: four skeletons against a player in play; that it never feels stun-locked

## Shroud stabbing and recovery (17/11/2026, Phase 1 B6)
- [x] A no-flinch hit damages without stun or knockdown, even a heavy one (`combatant.test.ts`)
- [x] A chain of hits on a downed fighter does not extend the fall; it stands up on time (fails without the rule)
- [x] Hits while getting up do not stun or re-knock-down
- [x] Bloodfade bleeds without stunning (`shroud.test.ts`)
- [ ] Owner check: stab-spamming a downed or recovering fighter in play

## Titan grab, AI furniture, Rampage Mode (17/11/2026, Phase 1 B9)
- [x] Grab: no direction reversals, no jump over 0.2 m per frame, never touching his body (`titan-grab.test.ts`)
- [x] A 12 m/s shove moves Titan, the target stays held, the slam still lands
- [x] AI decision rules (`prop-plan.test.ts`); a Hard Titan picks up and throws furniture in a long office fight (`ai-furniture.test.ts`)
- [x] Rampage Mode damage taken is 1/1.4 (`rampage.test.ts`)
- [ ] Owner check: how often the AI throws at each difficulty, and that carrying furniture feels fair to fight

## Blue Inferno (17/11/2026, Phase 1 B10, TD-080)
- [x] The ultimate is the transformation; Eruption is a nerfed a5 and not in the ultimate slot (`blue-inferno.test.ts`)
- [x] Needs a full meter; lasts 10 s; look eases in and out; normal values return after
- [x] +70% ability and melee damage, cooldowns 30% sooner, +15% speed, no defence bonus; a Fireball hits 70% harder
- [x] The aimed leap ultimate mechanic still works (labelled fixture in `abilities.test.ts`)
- [x] Telegraph and beam loops survive several cancels in one step
- [ ] Owner check: how Blue Inferno looks and feels in play (screenshots checked: skin and flames are blue; the floor aura ring is still orange), and its numbers

## B10 rest: charge by strength, AI vs summons, Hunting Frenzy (18/11/2026)
- [x] A stronger ultimate takes proportionally longer to charge; all four kits use the table (`ultimate-charge.test.ts`)
- [x] AI target choice rules and stickiness (`target-choice.test.ts`); a Titan AI clears skeletons on top of it while Necro is far, and goes for Necro when he is close (fails without the wiring)
- [x] Hunting Frenzy: 4 s, +17% speed, enemy sees 1 m; spectators are never darkened (`shroud.test.ts`, `vision-veil.test.ts`)
- [ ] Owner check: Hunting Frenzy as the player being darkened (the whole screen near black except around your fighter), and Shroud's feel at the new crit values
- [x] Coyote time: a jump just after stepping off a ledge works, never twice (`coyote.test.ts`, `coyote-jump.test.ts`)
- [x] A sprinting jump keeps sprint speed in the air (`coyote-jump.test.ts`)
- [ ] Owner check: running jumps and ledge jumps feel natural; report any remaining "floating"
- [x] Every kit has a fifth ability naming its slot; standard loadout unchanged; equipping benches exactly one ability (`loadout.test.ts`)
- [x] Bastion Anchor, Soul Tether and Umbral Feint work in a fight through the normal ability button (`fifth-abilities.test.ts`)
- [ ] Owner check: feel and balance of the three new abilities (greybox visuals and sounds until B18; B17 measures balance)
- [x] Fighter select shows four equipped, the ultimate and one alternative; Equip, Swap and desktop drag and drop swap them and the choice is saved; the fight bar shows the equipped four (`front-end.spec.ts`, desktop and phone)
- [ ] Owner check: loadout screen look and feel on a real phone; cast-name notice and a separate info control on the fight HUD still to build
- [x] Shroud's string is five distinct cuts ending in the knockdown finisher; the four cuts never knock down and the target is free after them (`shroud.test.ts`)
- [ ] Owner check: the two new knife animations (rising cut, cross slash) read well in play
- [x] A dodge pressed just before the cooldown ends still happens; one pressed long before does not; one press = one dodge (`dodge-buffer.test.ts`)
- [ ] Owner check: dodge feel on desktop and phone; swing direction commitment (B16 tail) if it still feels wrong
- [x] Watched Hard AI fights are at least 15% longer (median) and 10% longer (mean) than the recorded baseline; no fighter wins over 80% or under 15% (`fight-length.test.ts`)
- [ ] Owner check: fights feel longer yet still hit hard; AI dodge rate (1.5%) seems low?
- [x] Every melee move and every ability, ultimate and fifth ability has its own sound; Shroud's five cuts sound different, once each, none on a whiff (`move-sounds.test.ts`, `shroud.test.ts`)
- [ ] Owner check: listen to the synthesised attack sounds (all four fighters); say which should be replaced by recorded clips

## Phase 2: Hide and Seek Nightmare (master plan section L; ticked when covered by a test)
- [x] 1. Player movement; the exact 20 second countdown (`rules.test.ts`, `game.test.ts`, `hide-seek.spec.ts`)
- [x] 2. Running, crouching (speeds and footstep loudness; `game.test.ts`). Hiding: P2-3
- [x] 3. Progressive room visibility (`visibility.test.ts`, `hide-seek.spec.ts`)
- [x] 4. Upstairs and downstairs visibility (`visibility.test.ts`, `hide-seek.spec.ts`)
- [x] 5. Direct sightlines through open doorways (`world.test.ts`, `visibility.test.ts`)
- [x] 6. Visibility blocked by walls and shut doors (`world.test.ts`)
- [x] 7. Doorway peeking and camera behaviour (`visibility.test.ts`); the hunter never reads the peek view (`hunter.test.ts`: identical awareness with and without peeking)
- [x] 8. Throwable distractions and sound detection (`stealth.test.ts`; `hunter.test.ts`: a loud impact is walked to, a faint step is ignored)
- [x] 9. Hiding entry and exit noises are events with loudness by kind (`stealth.test.ts`); the sounds themselves: P2-5
- [x] 10. Shroud's vision radius, cone and obstacle detection (`hunter.test.ts`: no sight through walls or behind him; cone clipped by walls)
- [x] 11. Shroud navigation across both floors and outdoors (`hunter.test.ts`, `house-scale.test.ts`: searches both floors and stays on the floor plan)
- [x] 12. Room searches and hiding inspections, with memory (`hunter.test.ts`, `house-scale.test.ts`)
- [x] 13. Visual detection, sound investigation and pursuit (`hunter.test.ts`: catches a player in plain view; a well-hidden player survives a short look)
- [x] 14. Positional footsteps and horror audio (`hide-seek-audio.test.ts`; owner to listen)
- [x] 15. Killing animation (the player collapses, the screen reddens) and Game Over, once (`rules.test.ts`, `hide-seek.spec.ts`)
- [x] 16. Two minute survival timer and Victory (`rules.test.ts`, `hide-seek.spec.ts`)
- [x] 17. Restart and Return to Menu (`hide-seek.spec.ts`: countdown restarts, kill count resets, menu leaves the mode)
- [ ] Owner check: the house is bigger and bungalow-like, only the current room is visible (TD-100); the hunter and his cone are drawn when seen (run `?mode=hide-seek`)
- [x] Nightmare House art pass (TD-102): HIDE bubbles near hiding places (`horror-house.test.ts`, `hide-seek.spec.ts`); walls and furniture in front of the player fade (`occlusion-fader.test.ts`); lamp flicker deterministic and bounded
- [ ] Owner check: furniture looks modelled (not blocks), the house feels eerie yet readable, the player is never hidden by a wall (run `?mode=hide-seek`)
- [x] Furniture facing (TD-102): sofa shorter, at and facing the coffee table; armchairs, dining chairs, beds and storage oriented from the layout (`furniture-facing.test.ts`)
- [x] Front walls of the occupied room see-through (`horror-house.test.ts`, `occlusion-fader.test.ts`); long furniture never hides the player in front of it (`depth-sort.test.ts`)
- [x] Hunter search animations and behaviour (TD-103): pose tests (`hunter-actions.test.ts`), thorough vs glance, suspicion from sounds, listening, knife scrape, determinism, finds a player in a cupboard he opens (`hunter.test.ts`)
- [ ] Owner check: the hunter opens cupboards, kneels under beds, lifts lids, listens and scrapes his knife, and feels threatening but fair (play `?mode=hide-seek`)
- [x] Under-sofa hiding, Shroud faster than a runner, no cone shown (TD-104): `horror-house.test.ts`, `stealth.test.ts`
- [x] Compact house (TD-110): rooms and the single locked front door, no corridor, player spawns in the hall by the front door, hunter starts inside (`world.test.ts`, `game.test.ts`, `house-validate.test.ts`)
- [x] Stairs (TD-110): smooth climb and descent with no teleport and continuous height (`world.test.ts`); barrier rails and landing block never fade (`stair-barrier.test.ts`)
- [x] Shroud's senses (TD-110): knows nothing at the start; no sight through walls, shut doors or the fridge; forgets after 22 s (`hunter.test.ts`); walker never snags on furniture corners (`world.test.ts`)
- [x] Settings gear at the top right, panel opens, canvas fills the window with no scrolling, front door stays locked (`hide-seek.spec.ts`)
- [ ] Owner check on the phone: the house is compact, the stairs climb smoothly and look solid, the gear is top right, fullscreen starts on the first tap (play `?mode=hide-seek`)
- [x] No floating furniture: a long piece only moves under or over a nearby person as needed (`depth-sort.test.ts`); no floating wall at the head of the stairs, only the hall's back wall behind the flight is drawn low (`stair-barrier.test.ts`)
- [x] Back wall full height and behind the whole flight (`stair-barrier.test.ts`)
- [x] Settings Leave in Hide and Seek returns to the main menu title (`hide-seek.spec.ts`)
- [x] Hide and Seek background music loops, and recorded door, chest and catch sounds are wired with the positional chain (`house-sfx.test.ts`; owner ear-check pending)
- [ ] Owner check: the background track, the door, chest and catch sounds, and the figure on the upstairs stairs (play `?mode=hide-seek`)
- [x] No sofa hiding place; under the table keeps the normal view and peeking does nothing (`stealth.test.ts`, `horror-house.test.ts`)
- [x] A fighter put outside the map is put back inside, and one inside is left alone (`stay-inside-map.test.ts`)
- [ ] Owner check: the fighter-outside-the-map bug does not come back (say which ability and where if it does)
- [x] Hide and Seek execution (TD-111): found hiding means open, drag out, throw down, stabs, Game Over (`kill-sequence.test.ts`, `kill-game.test.ts`, `hide-seek.spec.ts`); hiding shows the view circle by itself and Shroud's sight ignores it (`stealth.test.ts`)
- [ ] Owner check: the execution's pacing, camera, blood and sounds feel threatening and not too long (play `?mode=hide-seek`, get caught in a wardrobe, a bed and in the open)


## Hide and Seek: entrance, tuning, sounds (19/11/2026)
- [ ] Shroud walks in through the front door after the 20 s preparation, then the door closes behind him.
- [ ] He does not spot a player in plain view instantly; he is a little slower than before but still faster than a runner.
- [ ] A hider he is sure of is grabbed by the neck and stabbed in the stomach (no walking at the table without grabbing).
- [ ] No high-pitched whistle or shriek in the kill; opening a wardrobe, cupboard, chest or door plays a short creak-knock that ends with the animation; closing is one short clunk.

## Nightmare House fixes and Rending Flurry (20/11/2026)
- [ ] In every room the faded front walls never cover furniture or the player, including when standing on or beside furniture.
- [ ] Running at the staircase from any side never gets onto the ramp except through its ends, and never leaves the house.
- [ ] The hunt clock goes from 2:00 to 0:00 and the win comes at exactly 0:00.
- [ ] With a bottle or can on the floor beside a hiding place, G hides (not picks up); carrying something, G still hides and the item is set down.
- [ ] Rending Flurry: three quick slashes (two across, the last low-to-high), a red ribbon on each, the last the biggest, and a different sound for each.

## Shroud mask, Death Mark, cooldown rule, back walls (20/11/2026)
- [ ] The mask shows two slim, sharp slits with a clear gap, and a short flat mouth.
- [ ] Death Mark: red sigil on the enemy, he crouches and creeps for 5 s; a hit on him or any attack of his breaks it; if it holds his eyes glow red and his next hit does triple, then the glow goes.
- [ ] No ability's cooldown ticks while it is still running (dash, beam, buff, stalk); the ultimate does not recharge until its effect ends.
- [ ] In the house, walking along the north and west walls never fades them, and the player is always drawn in front of them.

## Shared wall occlusion and the stair fix (20/11/2026)
- [ ] In the house and in each arena, walking along a north or west wall never fades it and never draws it over the player or furniture beside it.
- [ ] A wall or partition between the camera and the player (south or east of him) still fades.
- [ ] Going down the stairs and pushing any direction never leaves the player stuck or under the floor.

## Falls and ledge grabs (20/11/2026)
- [ ] Falling or jumping off any furniture never reduces health; every landing plays a squat or knee bend and the fighter can act again at once.
- [ ] Jumping from one piece of furniture to another lands on it with no hanging and no pulling up with Space.
- [ ] A long jump that brings the head level with a high edge (a bookshelf from the floor) still grabs it, and Space pulls up.

## Vexoris (20/11/2026)
- [ ] Vexoris appears on the select screen, in Practice, Tournament and the Admin Panel, with his stance and five abilities (four equipped).
- [ ] The four-hit karate string: only a landed fourth hit adds a poison stack; a missed or interrupted string never splashes.
- [ ] Toxic Jar and Chemical Trap clouds poison each enemy once, however long it stands in them; the slow never exceeds 10% and poison never stuns.
- [ ] Plague Bloom shows its one-second warning ring before bursting.

### Vexoris karate and jar smash (20/11/2026)
- [ ] Tapping J chains knife-hand, backfist and kicks with green wisps on the limbs and a coat flare; no jar appears.
- [ ] Heavy (K): he reaches behind into the coat, a glowing jar appears in the rear hand, the swing smashes it on the foe with glass shards, a green splash and a lingering mist.

### Vexoris abilities rework (20/11/2026, TD-121)
- [ ] F plants a visible landmine; it stays until an enemy steps on it, then bursts with damage, poison and a gas cloud; two at a time.
- [ ] E throws a visible tumbling jar after an arm-back wind-up (jar in hand); it shatters with glass and green liquid, damage and poison.
- [ ] I makes a 10 s green fog: enemies inside see only about 1.2 m through a green haze, move slower, take slow chip damage and get one poison stack after 3 s; Vexoris sees clearly in green.

### Vexoris: Grenade, Vapour Step, tighter fog (21/11/2026, TD-122)
- [ ] Equip Grenade on the select screen (E slot): it arcs forward; a direct hit sticks and blinks for 0.5 s then explodes; a miss explodes 1 s after landing; high damage and knockback within 3 m, no poison.
- [ ] Vapour Step (R) dashes backwards, leaving a 3 s poison mist where he stood: enemies entering are poisoned, he is not.
- [ ] Plague Bloom: an enemy inside sees only about 1 m round themselves.

### Aerion (21/11/2026, TD-123)
- [ ] Aerion appears on the select screen (stance, details with passive), Practice, Tournament and the Admin Panel; he hovers and his wings change with movement, air, Tailwind and Feather Guard.
- [ ] Light combo: palm, spinning kick, wing slash, upward launcher; heavy wing smash with a wind ring; momentum stacks speed up his run.
- [ ] Q dives on the aimed spot; E throws three blades; F raises a tornado, lifts a close enemy and flings them; R Tailwind; the fifth ability swaps for R; I Hailing Light: he rises on the spot (cannot move), a circle is drawn round the aimed spot and bolts of light fall inside it; only fighters inside a bolt's own circle and the big circle are hurt.

### Kenshiro (21/11/2026, TD-124)
- [ ] Kenshiro appears on the select screen, in Practice, Tournament and the Admin Panel with two swords, a kabuto, and a crimson waist cloth.
- [ ] Light combo of four distinct cuts; heavy is an overhead slash; mastery stacks glow the blades when ready.
- [ ] Q Twin Fang (two cuts), E Perfect Parry (stance ring; deflect and counter an attack from the front, wasted if nothing comes), F Blade Tempest (six different cuts), R Focus Stance (red glow, parry lasts longer), the fifth ability Iaido Draw (5 m cut line), I Final Judgement (rush, unseen cuts, return, one huge blow).

### Aerion rework (21/11/2026, TD-125)
- [ ] Q Sky Dive: he flies up steeply, arcs over and dives onto the aimed spot with a wind burst (an upside-down J).
- [ ] E Wind Blade: he spins with his wings spread as blades and cuts everyone close four times.
- [ ] F Tornado Surge: a tornado leaves his hands, lifts the enemy it hits, vanishes, and they fall and take damage.
- [ ] No ability description anywhere says it is an alternative to another ability.

### Kenshiro stance and combo, unique idles and attacks (21/11/2026, TD-126)
- [ ] Kenshiro carries one katana, held in both hands, blade pointing forward at the belly in idle; walking glides with the sword steady; relaxed it lowers.
- [ ] J combo: horizontal slash, second horizontal slash back the other way, rising diagonal slash, then a downward finishing cut that knocks down.
- [ ] Vexoris (karate), Aerion (airy), Inferno (restless bounce), Kenshiro (samurai) each stand differently, and no two fighters share an attack animation.

### Portraits, picker, Kenshiro rework (21/11/2026, TD-127)
- [ ] Every fighter's face shows on the select screen and in the fight top bar; the picker is four to a row and scrolls.
- [ ] Kenshiro's tap: slash, second slash, rising diagonal slash, downward finishing cut; forward and air taps are slashes too, nothing pokes.
- [ ] Q Sliding Slice slides a very short way, cutting through everyone in the path; a target at 15% health or less takes 60% more.
- [ ] The fifth ability Iaido rushes forward cutting every opponent in the line without knocking anyone back.

### Select layout and Kenshiro's slow strikes (21/11/2026, TD-128)
- [ ] Select screen: stats on the left, a big stickman in the middle, the four-per-row picker on the right.
- [ ] Kenshiro's J chain is three slow slashes (horizontal, horizontal back, rising diagonal) that hit hard; heavy is a slow overhead slice with big damage.
- [ ] Open Zone: the opponent is a dropdown; choosing a fighter in it starts that fight.
- [ ] Open Zone: the opponent is a dropdown; choosing a fighter in it starts that fight.
- [ ] Select screens: Arena, Opponent and Difficulty are dropdowns, defaulting to Colosseum and Easy.

### Psion and uniqueness (21/11/2026, TD-129)
- [ ] Psion: Mind Crush ring closes in then hits; Telekinetic Throw lifts then hurls; Psychic Barrier dome absorbs and breaks into fragments; Floating Prison cage lifts, drops, and cannot be re-cast on the same foe for 4 s; Mindstorm flings eight objects then detonates.
- [ ] Some fighters have no passive; no two fighters share any move or ability.

### Geargrind (21/11/2026, TD-130)
- [ ] Geargrind: dark steel/orange body with machine arm and backpack; Overdrive plating slides out and locks, then folds away.
- [ ] Rocket Fist extends on a cable and retracts; Combat Drone hovers, shoots for 10 s and can be shot down; Magnetic Mine pulls metal props and drags in a foe before bursting; Overdrive rushes, hits four times and ends in a big blast.
- [ ] Admin menu scrolls to the arena buttons on a small landscape phone.

### Animation and balance batch (21/11/2026, TD-131)
- [ ] Kenshiro's J chain: a high swing, a rising mid diagonal, then a low sweep, each travelling across the opponent, none a forward poke.
- [ ] Psion and Aerion float in every direction (legs hang, body bobs, no footsteps); Aerion's wings beat slowly.
- [ ] Geargrind walks and runs upright, clearly unlike Kenshiro's low stance.
- [ ] Watching an AI battle in Tournament: Soul Drain, Hunting Frenzy and fog never darken the spectator's screen.

### Reson (21/11/2026, TD-132)
- [ ] Reson: charcoal body with cyan forearm devices and shoulder emitters; rocks on the beat when idle.
- [ ] Sonic Boom passes through two opponents in a line; Vibration Punch only hits at arm length; Resonance Barrier shows sound rings, ripples when hit and shatters; Resonance Dash leaves distortion rings and no damage.
- [ ] Feedback Pulse pushes opponents and makes their steering waver for about a second without stunning.

### Chronos (21/11/2026, TD-133)
- [ ] Chronos: dark silver with bronze and cyan, clock face behind him, dial on one forearm; weight swings like a pendulum when idle.
- [ ] Temporal Acceleration leaves afterimages and quickens dodges; Echo Strike lands twice 0.6 s apart; Temporal Collapse slows opponents (clock face on the floor) and never tints his own screen; Rewind Step returns him about 2.5 s back; Afterimage Decoy leaves a pale copy for 3 s; End of Time lays a field, hits six times, ends with a shockwave.

### Reson update (21/11/2026, TD-134)
- [ ] Sonic Boom: Reson opens his mouth and screams for 3 s rooted; rings of sound travel to the enemy; a target is interrupted once and cannot walk toward him while held.
- [ ] Vibration Punch launches a light fighter (Chronos, Psion) clearly further than a heavy one (Rampage).
- [ ] Resonance Break: a thin screech flies out; the victim shows a crossed speaker for 4 s, cannot use abilities, and takes about 43% more damage from hits for those 4 s.
- [ ] Select screen: Reson stands upright, Aerion's hands are attached.

### Chronos rework (21/11/2026, TD-135)
- [ ] Rewind Time: a blow, a gold home mark for 4 s, then ghosts run back along his path and he is back at the mark with 50% of the damage he really dealt restored.
- [ ] Time Snare (blue and gold clock field) slows opponents 60% for 3 s; Chrono Slash is a wide crescent that staggers; Afterimage leaves gold afterimages along the dash and hurts and slows whoever he passes through; Age Acceleration greys and hunches the target for 4 s, drains it and lowers its defence.
- [ ] Time Stop: the screen drains to blue and gold, opponents, their cooldowns, projectiles and furniture stop; blows struck meanwhile are held and all land together when time resumes; nothing stays frozen.

### Distinct stances (21/11/2026, TD-136)
- [ ] Standing side by side, each of the eleven fighters has a different silhouette; Vexoris's face is clear (front hand low, back hand up); Psion floats with a visible gap under his feet in the arena and on the select screen and keeps floating through movement and combat.

## Prismor, stances and Sonic Boom (21/11/2026)
- [ ] Prismor: each weapon visibly grows from the right arm or hand, stays attached through attack, block and walk, and shatters at the end.
- [ ] Prism Guard blocks only frontal damage, drains faster on heavy blows, is bypassed by grabs; Crystal Sovereign armour and shield break after a few hits.
- [ ] Select screen: Vexoris, Aerion, Reson, Chronos show both arms in a guard; Kenshiro holds the katana in both hands, blade diagonal.
- [ ] Sonic Boom leaves the mouth, many strong shaking rings, camera trembles, no stray line.

## Offline play (21/11/2026)
- [ ] Open the live game once online, close it, switch to flight mode, open it again: menus, a fight, audio and the training yard all work.
- [ ] After a new deploy, the first online visit shows the new version (pages are fetched network first).

## Prismor rework (22/11/2026)
- [ ] Crystal Arsenal: over many casts all five weapons appear; each weapon grows into his hands and follows his swings.
- [ ] Tap counts: Great Sword 2, War Hammer 2, Lance 3, Dual Blades 5, Crystal Guard 2, each with a different heavy; the Guard's second tap is a bash.
- [ ] Being hit, or using another ability, shatters the weapon and his punches return; Arsenal again gives a new one.
- [ ] Unarmed taps are plain punches with normal hands (no oversized fist) and no button, cost or cooldown.
- [ ] Crystal Guard blocks frontal damage without HP loss, wears down, bursts and hurts nearby enemies at zero.
- [ ] Crystal Slide leaves a trail, knocks the foe off balance and thorns erupt and hurt where it stops.
- [ ] Shard Volley fires a fan of shards; Crystal Groundstrike marks exactly four zones, then erupts four times.
- [ ] Crystal Prison: a grounded foe that jumps in time escapes; otherwise legs are held exactly 4 s (also a flier or hoverer, dragged down); hits do not free them; the cuffs shatter at 4 s.
- [ ] The Sovereign armour looks like one fitted crystal suit (chest, shoulders, forearms, legs, boots, helm) and forms in stages.

## Prismor contact and Crystal Fists (22/11/2026)
- [ ] Prismor's taps and heavy hit only when the fist touches a body; a foe a step beyond the fist takes no damage and no hit sound.
- [ ] Crystal Fists: crystal knuckles appear, every punch is heavy, and they end after 8 s.
- [ ] Being hit does not end the fists; another ability or a KO does.

## Batch 0 stabilise (24/11/2026)
- [ ] Crystal Prison cast in the real scene locks a grounded foe (`crystal-prison.test.ts`); browser: legs held, shatters at the end.
- [ ] Crystal Sovereign: armour absorbs blows and breaks after its hits; no Crystal Monster anywhere.
- [ ] Necro Undead Army raises exactly four skeletons.
- [ ] Fighters squeezed against a fixed prop end each frame within 3 cm (`furniture-collision.test.ts`).

## Batch 1 combat correctness (24/11/2026)
- [ ] Punching a target a visible gap beyond the fist does nothing; touching it hits (all fighters).
- [ ] Combos still chain at normal standing distance (about 0.75 m gap).
- [ ] No fighter regains HP by waiting or tagging; Soul Drain heals only what it removed.
- [ ] Clash banner reads "<WINNER> WON!".

## Crystal Prison v2 (24/11/2026)
- [ ] Two crystal formations with a hole each rise round both legs; they hold a grounded foe for exactly 6 s, then shatter.
- [ ] Jumping, leaping or being launched when the crystals lock misses; a hovering fighter (Aerion, Psion) is caught.
- [ ] While held: no walking, jumping, dodging or movement abilities; other abilities and damage work.

## Psion Toss and Slam (24/11/2026)
- [ ] E with nothing in reach shows "NO OBJECT IN REACH" and costs nothing; F with nothing held shows "NOTHING HELD".
- [ ] E lifts a chair, monitor or desk to his hand; F hurls it and hurts only where it hits; heavier hits harder.

## Tournament rules, Skip Battle and Spectate (25/11/2026)
- [ ] A fight with no KO reaches OVERTIME after 120 s of combat (the intro does not count): banner shows, damage rises, the AI keeps engaging, nothing heals.
- [ ] If overtime ends without a KO, the winner follows health share, damage, hits, knockdowns, first hit; Leave on a watched fight uses the same score.
- [ ] Skip Battle in a watched fight shows "Skipping…", cannot be pressed twice, and returns to the bracket with the result recorded once.
- [ ] Skip (bracket) shows progress and settles each remaining battle by a real fight; a second tap does nothing.
- [ ] Tournament select has a Spectate toggle: your fighter is played by the AI, its match is a watched fight ("Following <name>"), the draw button says WATCH.

## Inkmaster (25/11/2026)
- [ ] Ink Slash: a wide wave leaves the brush and pushes the first opponent it reaches.
- [ ] Ink Serpent: drawn stroke by stroke, then hunts; a sidestep throws it off; a bite wraps the legs about 1 s and the target can still guard.
- [ ] Ink Dragon: wings, whiskers and horns; a lit lane on the floor warns a full second before each breath; it leaves after 12 s.
- [ ] Ink Clone: sword or bow chosen at random and fixed for the summon; the bow clone keeps its distance; both dissolve at 14 s.
- [ ] Ink Cyclone (fifth ability): a gentle pull, repeated damage, a collapsing explosion; walking out frees you.
- [ ] The Masterpiece: the light dims, a scroll appears, the monster is drawn stroke by stroke, tears out of the scroll, fights up to 16 s and dissolves.
- [ ] Everything he drew disappears when he is knocked out or the battle resets.

## Arenas and House Fight (25/11/2026)
- [ ] The arena list shows Office first (the default) and Tutorial Zone second; no arena is called Colosseum.
- [ ] A fighter standing on or beside a bookshelf or cabinet does not make it transparent; one standing behind it (north-west) does.
- [ ] The curved office wall meets the top and bottom walls with no gap or poke-through, from any camera position.
- [ ] Admin: Game Modes shows "House of Nightmare: Fight"; it starts a fight on the house ground floor; the stairs are closed; furniture breaks; chairs can be thrown. Non-admins do not see it. Hide and Seek is unchanged.

## Owner updates 25/11/2026
- [ ] Ink Monster has 450 health; Ink Slash is a clear brush swipe that blinds for 3 s and slows 40 %.
- [ ] Ink Dragon rears with a red lane, lunges mouth open along it, bites for damage with a 1.5 s slow and a black splash over the centre of the target's screen, then bursts.
- [ ] No orange line under Geargrind's Magnetic Mine, Reson's abilities or the Ink Monster's ultimate.
- [ ] Skip Battle ends a watched fight at once with the right result; the draw Skip settles only the stage on screen.
- [ ] Psion: Toss raises an object straight up from where it stands on a purple glow and throws it; Psychic Rupture builds up visibly, then a distortion wave hits for damage, knockback and stagger.
- [ ] Each fighter's current move shows beside their own portrait; an ultimate shows a large themed banner.
- [ ] The curved office wall meets the north wall with no patch.
- [ ] Fighter select: the picked fighter's animation shows within a few seconds on a phone; a second visit is near instant.
- [ ] Open Zone: Settings -> Change Character swaps the fighter on the spot, repeatedly, with no reload; HUD, keys and abilities follow.

## Colosseum (25/11/2026)
- [ ] The menu offers Colosseum first and selects it by default; it opens as a large round arena.
- [ ] Grey stone floor with thin uneven sand, golden brick walls with arches, banners, torches and seating with a subtle crowd; no weapons.
- [ ] Ruins, crates, barrels and amphorae stand around the edge, solid and opaque, nothing floating or overlapping; the middle is open.
- [ ] Fighters cannot leave the circle; the near wall never hides the fight.
- [ ] Tournaments and the AI fight normally in it.

## Tournament draw and House of Nightmare (25/11/2026)
- [ ] The draw is symmetrical: Top 16 at the far left and right, moving in to the Grand Final in the centre; portraits and names in every slot; lines join each match to the next.
- [ ] After a match the winner glides along the line into the next round; the loser shows OUT and is greyed and struck out.
- [ ] The champion has a prominent place above the Grand Final.
- [ ] The House of Nightmare is selectable as an arena (Open Zone and tournament); there is no separate admin House Fight mode; its doors are wooden.


- [ ] Colosseum props: walk into each from all sides (blocked); jump onto climbable ones; a fighter behind a column makes it see-through, walking away restores it, and it keeps blocking while see-through (automated: `prop-fade.test.ts`).

- [ ] Music: each screen plays only its own track (menu track in every menu and the tournament screen, battle track after FIGHT!, house track in Hide and Seek); rapid screen changes never layer tracks; leaving a page or returning via Back never leaves the wrong track playing (automated: `music-director.test.ts`, `music-transitions.spec.ts`). Real-device check on Android Chrome still to do.

- [ ] Ink Bull: rises from ink, paws and snorts, charges and curves after a moving opponent, can be sidestepped or dodged, rams with knockback and screen shake, a miss slows and scatters (automated: `ink-world.test.ts`, `inkmaster.test.ts`; look checked by screenshot).
- [ ] Ink Serpent: wraps the body for exactly 4 s; the target cannot attack, use abilities, jump or dodge but can walk; it cannot be refreshed; ink seal over the head while bound; unwinds into ink on release.

- [ ] Colosseum is solid: nobody (player, dummy, AI) reaches or crosses the wall by walking, jumping, dodging, knockback or teleport; ruins keep clear of the wall; the floor visibly meets the wall; Titan and Psion can lift the columns, arch pieces and blocks (automated: `colosseum-solid.test.ts`; look checked by screenshot).

- [ ] Psion Hypnosis: spiral flies and only a hit makes a copy; the copy looks like the original, has no ultimate and weaker health and damage; the player controls it while Psion is out of the fight; one copy at a time; it hands control back after 9 s or when either side falls (automated: `hypnosis.test.ts`, `psion.test.ts`; look checked by screenshot). Not checked: an AI Psion hypnotising the player, and real-device play.
- [ ] Necro Soul Drain: grey bolt with a red core; returning life particles on a hit (look checked by screenshot).

- [ ] Magix: top hat, red band, bow tie, grin and wand drawn (screenshot); idle and walk are his own; each kick and tap has its own clip (automated: `unique-animation`).
- [ ] Magix Disappearing Act: invisible and 35% faster for up to 4 s, faint to himself, an AI opponent loses him beyond 1.6 m, both end the moment he lands a blow (automated: `magix.test.ts`; the AI's behaviour is not browser-verified).
- [ ] Magix A Rabbit: hops at the opponent, 1 s fuse, confetti burst hurts and pushes, hitting it sets it off early (automated).
- [ ] Magix Card Barrage: 52 cards spin on trails, light damage, some extra knockback, an interruption stops it (automated for count and damage; screenshot of the spin).
- [ ] Magix Wand of Misfortune: one random ability (ultimate included) sealed for exactly 12 s, padlock and countdown on the HUD, never two locks, no cooldown change (automated).
- [ ] Magix Lucky Hat: one of seven results, a stat label above the bar, the boost ends by itself with nothing left changed (automated).
- [ ] Magix Mirror Act: dust, then an exact copy of the opponent (look, moves, abilities, no ultimate) for 12 s with a shield, real health kept, the opponent untouched, the magician restored (automated; screenshot).

- [ ] Bohemeth four arms: all four visible and animated in idle, walk, every tap, heavy and ability; none overlap unnaturally or vanish (screenshots; automated: rig solves the lower pair).
- [ ] Bohemeth tap: four different arms, four animations, the fourth hardest; heavy: both upper fists together, higher damage and push (automated: move data).
- [ ] Directional Charge: short, locked direction, hits the first fighter, dodgeable (automated); Four Arm Uppercut: held, then launched by weight (automated: light vs heavy); Thunder Clap: area hit and stops a charge from 8 m (automated); Ground Smash: jump, landing hit stronger up close (automated); Chain Grab: chain flies, drags in (slower for heavy), arrival punch (automated); Fiery Fists: +20% attack speed, flames on four fists, gone after 12 s (automated).
- [ ] Not browser-verified: AI Bohemeth against varied opponents, every ability pose in motion, real-device play, a matrix balance run.
- [ ] Ink Slash: three cuts, each its own ink streak and brush swing, about 54 damage in all at 1.6 m (automated: integration test); not browser-verified by eye.
- [ ] Bohemeth rework (26/11/2026): Spin Cycle both forms, more turns for lighter fighters, collision damage (automated); Uppercut Combo two hits (automated); Thunder Clap 7.5 m (automated); Ground Smash normal vs ultimate range and +15% (automated); ultimate +5% size and back to normal (automated); heave slower than Titan, quicker in the ultimate (automated); select stance seen in a browser screenshot. Not verified: phone play, AI use of Spin Cycle in long fights, sounds by ear.
- [ ] Voltar (26/11/2026): Flashstep passes through but stops at walls, Arc Lash stuns 3 s and passes through, Voltage Rush five hits, Static Break counters, Thunder Circuit 3 s charge / 8 m beam / stun only in contact, Overdrive limits and clean end, chained Flashsteps limited to 2, Lightning Execution (automated: tests/integration/scenes/voltar.test.ts); screenshots of select screen and Flashstep. Not verified: AI Voltar in long fights, sounds by ear, phone play, Thunder Circuit's sky-current charge visuals beyond the generic gather, matrix balance.
- [ ] Gunsmith and Sickle Wielder (26/11/2026): every ability in a real 1v1 scene (tests/integration/scenes/gunsmith-sickle.test.ts); Necro's Skeletal Brute and Soul Drain absorption (necro.test.ts). Not verified: animations of the new fighters in motion, the new sounds by ear, AI use over long fights, phone play, matrix balance.
- [ ] Gunsmith tuxedo and weapons (26/11/2026): swap pose and jab-cross-kick combo (tests/unit/animation/gunsmith-weapons.test.ts); machine gun drop/draw/fire/stow, aimed muzzle and select idle checked by screenshot. Kamaw ape posture, curved throw and steel chain (tests/unit/animation/kamaw-ape.test.ts); select stance, walk, Understrike, Reaper Sweep, Hook and Drag and Gravehook Launch checked by screenshot. Not verified: Grave Reaper ultimate and Shadow Crawl frame by frame, phone play.
- [ ] Kamaw combat kit (26/11/2026): melee combo and heavy, all five abilities and the ultimate in a real 1v1 scene (tests/integration/scenes/kamaw.test.ts: slingshot speed, two throws and refreshed bleed, steered rush, snare, crescent, wrap/steer/end/wall for the beyblade); predator posture (tests/unit/animation/kamaw-ape.test.ts). Checked by screenshot: Reaper Hook, Double Pounce, Predator Rush, Ground Snare, the beyblade wrap and spin. Not verified: against dodging or fleeing AI over long fights, sounds by ear, phone play, new ability icons.
- [ ] Magix Reaper Hook and Lucky Hat (26/11/2026): tests/integration/scenes/magix.test.ts (slingshot speed, backwards kick, tether released, misfortune outcome seals exactly one ability for 12 s, the hat's eight outcomes); Kamaw absent from the roster (tests/unit/characters/roster.test.ts). Checked by screenshot: the scarf line leaving the sleeve, taut, the kick and the scarves gathering back. Not verified: sounds by ear, against dodging AI opponents.

- [x] Tournament stage Skip (26/11/2026): a battle that cannot be simulated is settled from its match seed so the stage never sticks; the Skip shows "Simulating battles… 0/N" at once, simulates in longer slices, and always re-enables. Unit test added; browser run of a 16-fighter bracket (player out, Skip) moved Top 16 to Top 8 with no page errors.

- [x] Lore store (30/11/2026): tests/unit/lore/lore-store.test.ts (layer order, reset, presets, versions, key validation, publish payload). Admin Console panel itself checked by typecheck and build only; no browser check yet.

- [x] 2 vs 2 (30/11/2026): tests/integration/scenes/squad-battle.test.ts (four fighters on two teams and not in Tag Team, AI partner and second foe fight, ends only when both of a side are down). One browser screenshot in the Colosseum, no console errors. Not checked: the menu card flow, phone play, a team HUD for the partner (only the over-head bars), the camera keeping the partner in view.

- [x] 2 vs 2 team rings (01/12/2026): squad-battle.test.ts (blue under you and partner, red under both foes, none in a one-on-one). Colosseum screenshot checked. Not checked: other arenas, phone play.

- [x] 2 vs 2 HUD (01/12/2026): squad-battle.test.ts (full health entry for each second fighter, none in a one-on-one, no stamina strip on the player). Side-by-side layout and no head bars checked in a Colosseum screenshot at 1100x650. Not checked: the move pills under the bars during a fight, phone-size screens.

- [x] Office expansion (01/12/2026): tests/unit/arenas/office.test.ts (20 desks, eight in the bay and reachable, four clear 2 vs 2 starts, one connected floor, no furniture touching a partition wall, the bays join through the opening); the office tests that assumed 12 m now use the original room's height (OFFICE_MAIN_HEIGHT_M) and the 12 m cap became 20 m (owner spec 7.3). Screenshots of the whole office and a 2 vs 2 start checked. Not checked: AI pathing through the opening over a long fight, phone play.

- [x] Fighter Settings layout (01/12/2026): tests/e2e/fighter-settings.spec.ts (no lore, one panel after repeated opens, stats and all six ability cards present with descriptions, tab row / body / action row stacked without overlap, cards inside the body, last ability reachable by scrolling the body; at 1280x720, 1024x600 and 844x390) and tests/unit/characters/overrides.test.ts (the alternate ability can be edited). Screenshots at 1280x720 and 844x390 checked.
- [x] Touch controls (01/12/2026): tests/unit/input/joystick-origin.test.ts and tests/e2e/gameplay-buttons.spec.ts (the stick appears at the left edge fully on screen, moves the fighter, a second finger casts an ability while it is held, it hides on release; no gameplay button is covered; a click on the desktop ability bar casts). I could not reproduce "buttons do not respond" in any mode (1v1, 2v2, a Clash) in an emulated phone: no console errors and no covered buttons. Not checked: a real phone.
- [x] Clash numbers (01/12/2026): tests/unit/interface/clash-hud.test.ts (whole numbers).

- [x] The House (02/12/2026): tests/unit/arenas/house-fight.test.ts (props inside, no overlaps, nothing touching a wall, starts and 2 vs 2 starts walkable, every door wooden with the wall at least 30 cm above it, each doorway sits in a wall gap, one connected flat with doors open) and tests/integration/scenes/house-fight.test.ts (a 40 s AI fight stays inside). Checked in screenshots from the overview and from the kitchen, living room, master bedroom and dressing room at 1300x760 and zoomed 2x and 3x on doorways. Not checked: a real phone, and AI pathing through every door over a long match.

- [x] Furniture orientation (02/12/2026): tests/unit/arenas/furniture-rules.test.ts (no fronted piece faces a wall in The House or the Office; an incorrectly faced nightstand is turned back to the wall). Not yet done: wall decorations and extra pieces (TV console, lamps), and the Office is only checked by the rule, not room by room.
- [x] Game Modes carousel (02/12/2026): tests/e2e/front-end.spec.ts (arrows step, a mouse drag browses and does not open a mode, Tag Team and 2 vs 2 have different images). Checked in screenshots at 1280x720 and 844x390 with a touch scroll. Not checked: a real phone swipe.

- [x] Ground beyond the arena (02/12/2026): tests/unit/rendering/ground-view.test.ts (only the Office and Colosseum ask for it; the layer reaches the margin on every side; deterministic). Checked in screenshots of both arenas (normal and overview camera). Not checked: a real phone, and frame-time evidence on a low-end phone (the layer is static, drawn once).
- [x] Touch running (02/12/2026): tests/unit/input/joystick-origin.test.ts (`stickRuns` thresholds). Not checked by hand on a real phone.
- [x] 2 vs 2 picks (02/12/2026): checked in screenshots (desktop). Not checked: the picker at phone size, and a fight started with chosen partner/opponents end to end.

- [x] Colosseum walkway shading (02/12/2026): checked in screenshots (overview camera). Not checked: phone size, and a unit test (pure drawing, covered by the existing Colosseum view/arena tests running without errors).

- [x] No climbing (02/12/2026): tests/integration/scenes/climbing.test.ts rewritten (a 2 m bookshelf cannot be reached from the floor by Inferno, Rampage or Titan; desk jumps, firm landings and walking along neighbouring shelves still work); the ledge-grab and climb-pose unit tests are removed with the code.
- [x] Open Zone moving dummy (02/12/2026): tests/integration/scenes/moving-dummy.test.ts (still and harmless by default; walks more than 3 m and hits the player when on).
- [x] Compact panels (02/12/2026): checked in screenshots (Settings at 1280x720 and 844x390; Fighter Controls at 1280x720, no scrolling). Not checked: the other small panels (quit dialog, tutorial), a real phone.

- [x] Mobile hold-and-drag aiming (02/12/2026): tests/unit/input/joystick-origin.test.ts (`dragAim`); checked in an emulated 844x390 touch browser with Aerion's ultimate (press → targeting, drag → target moves, lift → fires, meter spent). Not checked: a real phone, and the cancel-by-returning-to-centre path in a browser.

- [x] 2 vs 2 partner screen (02/12/2026): checked in an emulated 844x390 touch browser (fighter screen → FIGHT → partner screen → pick → the fight URL carries the chosen partner and opponents). Not covered by an automated test.

- [x] Vesper (02/12/2026): tests/integration/scenes/vesper-flight.test.ts (5 s bat form with a speed factor over 1.5, absorb equals the damage really dealt and is capped at 20 % of max HP per flight, abilities blocked in bat form, one blow ends it); the roster, balance, unique-animation, unique-sound, loadout and icon unit tests include him. Checked in screenshots (select screen, in the Colosseum, bat form running). Not checked: Vesper against the full roster in the balance matrix, a real phone, bat form in a long AI fight.

- [x] Rawa (02/12/2026): tests/unit/abilities/ability-caster.test.ts (Wither Spores slows cooldown recovery and ends cleanly); the roster, balance, unique-animation, unique-sound, loadout and icon unit tests include him. Checked in screenshots (in the Colosseum, all five abilities cast, ultimate ready). Not checked: a root really catching a moving AI fighter (slow, mist, spores, pull), Akar Bisa's poison and weakness on a target in a browser, Rawa against the roster in the balance matrix, a real phone.

- [x] Vesper and Rawa effects (02/12/2026): tests/unit/vfx/creature-vfx.test.ts (each ability's effect id is its own, the bat/vine/spore looks are set only on their abilities, every event spawns drawing, pools expire and stay bounded, other abilities are untouched). Checked in screenshots in the Training Yard (volley, flight transformation, cage, requiem, kelp snare, bog mist, spores, Akar Bisa). Not checked: Bloodfang Rend and Sabit Flow rakes and Belit Akar's root burst on a hit in a browser, phone frame rate with many bats.

- [x] Rawa redesign (02/12/2026): tests/unit/abilities/rawa.test.ts (kit shape and sounds, Belati Rantai leap on a hit and nothing on a miss, Pusaran Sabit blows, Jerat Rawa data, Bisa Bertakung pool, Langkah Payau data, Raja Paya roots and sweep, outside the ring untouched); tests/unit/vfx/creature-vfx.test.ts for the new marks. Checked in screenshots in the Training Yard: Belati Rantai swing, haul, landing slash and bleed on a dummy; Pusaran Sabit with the chain whirling; Jerat Rawa chain and drag; Bisa Bertakung glob and pool; Raja Paya roots and mist; the new body colour and hanging hair. Not checked: Langkah Payau and the ultimate sweep on a moving target, a real phone.

- [x] Online lobby foundation (02/12/2026): tests/unit/online/room.test.ts (seats, host, readiness, reconnect grace, expiry, no secret in another player's view), tests/unit/online/online-client.test.ts (no server configured, create/join, token reuse, malformed frames). Checked: `wrangler dev` with two WebSocket clients: create a room, both join, pick fighters, set arena, ready, host starts, no errors. Not checked: deployed Worker, the lobby page in two real browsers, any fight synchronisation (slice B), phone.

- [x] Online Free-plan setup (02/12/2026): tests/unit/online/room.test.ts (60 s inactivity and empty-room expiry, touch restarts the clock, next deadline, snapshot round trip) and tick.test.ts (20 Hz, no burst after a stall, one frame per recipient). Checked: `wrangler dev` with two WebSocket clients: lobby flow works through a hibernating object; two idle players were told `expired` and disconnected at about 60 s. Not checked: actual hibernation eviction on Cloudflare (local dev may not evict), free-plan quotas under load, the deployed Worker.

- [x] Online fight sync pieces (02/12/2026): tests/integration/combat/human-opponent.test.ts (a second human drives the opponent through the player controls: no AI movement without input, walks and punches when fed, `onlineSnapshot` is read-only and under 420 bytes), tests/unit/online/snapshot.test.ts (interpolation, late/duplicate snapshots ignored, bounded buffer, hold on stall, smooth reconciliation, snap on big displacement). Not built or checked yet: the server tick loop, the client wiring, two real browsers, measured lag.

- [x] Online server fight (02/12/2026): tests/integration/online/fight-sim.test.ts (20 snapshots a second, input acknowledgement, a second human walks, fights and wins through input frames only, a stall does not replay a burst), tests/unit/online/net-input.test.ts (input frames, validation), room seat tests, tests/integration/combat/human-opponent.test.ts (regression: the second human faces a standing foe). Checked: wrangler dev with two WebSocket clients ran a full fight to a KO (rate, gaps and size in TD-188). Not checked: the browser client, two real browsers, a deployed Worker, Free plan limits under load.

- [x] Online client (02/12/2026): tests/unit/online/online-session.test.ts (20 numbered input frames a second, presses sent at once and once, the scene gets the server's view of both seats), snapshot tests (lag dead zone, snap on a big displacement), `Combatant.syncFromServer` (the one place a client sets health outright; healing-paths gate passes). Checked in two real Chromium pages against a local Worker (backend/worker/scripts/two-browser-check.mjs): after one player walks and stops, both pages show that fighter at the same spot (0.00 m apart), no console errors. Not checked: the lobby screens in a browser (the room code keypad, fighter and arena pickers), a deployed Worker, real network latency, frame rate on a real phone (this sandbox renders about 3 fps in software even offline, so frame cost could not be measured here), a fight to the end in the browser, effects and projectiles online.
- [x] Champion screen (02/12/2026): tests/e2e/tournament.spec.ts asserts the winner's card sits inside its place and nothing beside it overlaps (checked on a 4-fighter bracket; the 16-fighter layout uses the same place).

- [x] Vampiric Devour (02/12/2026): tests/integration/combat/vampiric-devour.test.ts (name and 100 % lifesteal, heals exactly the health removed, never above max, nothing when out of reach, nothing when a hit interrupts before the bite, victim held close, AI Vesper). Checked in screenshots (training yard): pull-in, bite burst, drain, victim pose. Not checked: sound.
- [x] Spinning anchor (02/12/2026): tests/unit/rendering/spin-chain-anchor.test.ts; checked in screenshots of Pusaran Sabit (chain starts at the hand in every frame).
- [x] Select screen on small devices (02/12/2026): tests/unit/rendering/device-tier.test.ts; measured in an emulated phone and tablet (0.8 to 60 fps). Not checked: a real phone or tablet.
- [x] Open Zone switch (02/12/2026): tests/e2e/open-zone-switch.spec.ts (desktop and mobile).
- [x] Walls (02/12/2026): tests/unit/rendering/occlusion-fader.test.ts (`wallHides`), tests/integration/combat/wall-blocks-hits.test.ts (no hit through a wall, melee included), tests/integration/ai/door-navigation.test.ts (AI leaves the bedroom by its door, no hit through the wall). Not checked: every House room pairing.
- [x] Kurojin serpent (02/12/2026): tests/unit/abilities/ink-world.test.ts (gathered on the prey during the wrap, finished after it). Not checked in a browser.
- [x] Colosseum pilasters (02/12/2026): screenshot of the near wall.

- [x] Multiplayer menu (02/12/2026): tests/e2e/multiplayer-menu.spec.ts (title entry, no Online card in Game Modes, page opens and closes; desktop and mobile). Checked with two browsers against a local Worker: Host game shows the code, Copy code puts it on the clipboard, Join game takes it by Paste code, both appear in the room, the modes are listed. Not checked: a deployed server, typing the code on the keypad in a browser, a real phone.
- [x] Voltar Static (02/12/2026): tests/unit/combat/electric-stun.test.ts (stage thresholds, chance rising with the bar, 25+ hits to stage 5), tests/integration/combat/voltar-electric.test.ts (one check per hit, no chaining, a melee string and an ability under way are cut off by paralysis). Note: a stun already cancelled an attack under way; the new code also cancels an active ability sequence explicitly (dash, burst) and spares ultimates.

## CI repairs (02/12/2026, TD-189)
- [x] Fighter settings menu open: the arena is not drawn (`arenaFramesDrawn` still); PLAY with the same choices draws it again (e2e, menu.spec.ts).
- [x] Game Modes carousel: arrow, then an immediate mouse drag, moves one card on (e2e, front-end.spec.ts).
- [ ] Real phone: fighter settings menu scrolls smoothly over a running fight.

## Online sync (02/12/2026, TD-190)
- [x] The opponent's attacks and abilities play on the other screen (integration test, two-phone script).
- [x] Health bars equal the server's on both screens; no local KO (integration test, two-phone script).
- [x] A steered beam points the same way on server and the other screen (integration test).
- [x] Seat 2 starts on the right side: no snap at the first snapshot (two-phone script).
- [ ] Two real phones on different networks: smooth movement, attacks, abilities, hits, KO and result.
- [x] A friend who dropped can join the host's room again after more than 60 s (TD-191: unit test, local Worker run).
- [ ] Real phones: drop one phone's connection in the lobby, then rejoin with the same code.
- [x] An ultimate the server allows plays on the other screen; your meter follows the server (TD-192, integration test).
- [x] The host leaving or dropping in the lobby disconnects the friend with "The host left." (TD-192, unit tests and local Worker run).
- [ ] Real phones: both players use abilities and ultimates; the host presses Leave room and the friend is disconnected.
- [x] Every movement (walk, sprint, touch jump, key jump, dodge, block, punches, heavy) plays on the server and the other screen in the same order (TD-193, integration test; two-phone script for the touch jump).
- [ ] Real phones: jump with the JUMP button; the other phone shows the jump.
- [x] Game Config: Local Save is private (no network requests), the review lists every change against public, restore and discard work (TD-194, e2e and unit tests).
- [x] Public Save: wrong token refused, button locked until review, box, PUBLISH and token; stale review gives 409 (TD-194, unit tests and local check script).
- [ ] Real GitHub: set the two Worker secrets, publish one small change, see the commit on the deploy branch and the live game change after deploy.
- [x] Typed fields open the in-game keypad (number pad, text keypad, hidden password) and never the phone keyboard path in the browser test (TD-195, unit and e2e tests with `?keypad=1`).
- [ ] Real phone: tap the admin token box, a setting box and a text area; only the game's keypad appears, Done keeps the text, Cancel restores it.
- [x] Copy and Paste on the field keypad (unit tests, e2e copy then paste into a number box).
- [ ] Real phone: copy text from another app and paste it into the admin token box and a text area; Android may show its own Paste prompt the first time.
- [x] Keypad caret: tap to place it, type, Backspace and paste at the caret; long text scrolls to the first word (unit and e2e tests).
- [ ] Real phone: tap in the middle of a long lore text, type and delete there; drag the field to scroll.
- [x] Lore Public Save: review, confirmation, token, one commit to the lore file only; wrong token and stale review refused; history loads as temporary edits (TD-196, unit tests and local check script).
- [x] Admin Console on a phone: full screen, 44 px targets, no sideways scrolling on any tab, landscape and portrait (TD-196, e2e).
- [ ] Real GitHub: publish one lore text from the Permanent Configuration tab and see the commit and the live game change after the deploy.
- [ ] Real phone: use every Admin Console tab; nothing cramped or cut off.
- [x] Online 2 vs 2 (03/12/2026, TD-197): tests/unit/online/room.test.ts (mode and team rules, start needs two a side, seat order, restore), tests/integration/online/online-2v2.test.ts (four phones plus the server fight: every fighter within 1.2 m of the server, a leaver is knocked out and the other side wins), backend/worker/scripts/four-player-check.mjs (11 checks against a local Worker, all pass). Not checked: the lobby (mode, team buttons) and a 2 vs 2 fight in four real browsers, a deployed Worker, real phones.
- [x] Online rooms that persist (03/12/2026, TD-198): room.test.ts (host away keeps seat and room, abandoned fight lost once, back to lobby and replay), saved-room.test.ts, online-client.test.ts (disconnect, reconnect, discard), online-session.test.ts (round trip and lag zone), snapshot.test.ts, fight-sim.test.ts (stale input released), backend/worker/scripts/room-persistence-check.mjs (10 checks, local Worker). Not checked: the lobby rejoin, Back to lobby and the fight page's reconnect in a browser; real phones and networks.
- [x] Multiplayer Open Zone and instant keypad (03/12/2026, TD-199): room.test.ts, key-tap.test.ts, tests/integration/online/online-open-zone.test.ts, backend/worker/scripts/open-zone-check.mjs and open-zone-browser-check.mjs (two real browsers: swap seen on the other screen, KO gets back up, Leave returns both to the same lobby). Not checked: real phones.
- [x] Multiplayer chat (03/12/2026, TD-200): chat-lobby-check.mjs (lobby, three window sizes: chat display never overlaps the keypad, 15 checks pass); room.test.ts (clean text, rate limit, history, per-recipient mine flag), backend/worker/scripts/chat-browser-check.mjs (two real browsers at 844x390 with ?keypad=1: 34 px button top left, keypad types into the box, red count on the other player, read clears it, button again closes panel and keypad together, 15 checks pass). Not checked: real phones, the lobby chat by hand, a deployed Worker.
- [x] Online Tag Team (03/12/2026, TD-201): room.test.ts (mode, team of three rules, ready/start, restore, message validation), tests/integration/online/online-tag-team.test.ts (server fight plus two phone scenes: leads, a tag on the server and both screens once per press with the cooldown, KO replacement and bench health equal on every screen, a whole team down ends the match), backend/worker/scripts/tag-team-browser-check.mjs (two real browsers at 844x390 with touch: leads, team strips and TAG button, a keyboard tag seen on the other phone, a TAG-button tap seen on the other phone; 7 checks pass), tag-team-lobby-check.mjs (mode button, three pickers, duplicate refused, Ready opens). Not checked: real phones and networks, a deployed Worker, a full Tag Team match played to the end by hand, the 300 s time-up.
- [x] Tutorial rewrite (03/12/2026, TD-202): tests/unit/tutorial/tutorial.test.ts (tips wait for Next, each action step needs the real action, both touch dodges only by their own way, one keyboard dodge, every ability in its own slot, clash lesson content), tests/e2e/tutorial-run.spec.ts (a real phone run through the whole tutorial: Shroud in the address still plays Inferno, highlights on the bars and controls, the swipe dodge, the DODGE button, four abilities, ultimate, a clash, complete card; no console errors), front-end.spec.ts tutorial test (desktop and mobile). Not checked: a desktop run through every step by hand, real phones, whether the wording suits new players.
- [x] 2 vs 2 with bots and the lobby redesign (03/12/2026, TD-203): tests/unit/online/room.test.ts (bots set by the host only, a bots game holds two players, seat order with bot seats, partners need a player each side, restore keeps bots), tests/integration/online/online-bots.test.ts (the server's AI moves the bot seats in both modes), backend/worker/scripts/bots-browser-check.mjs (real Chromium against a local Worker: server marks bot seats and level, the page's bots move and stay within 4 m of the server's copy, no console errors, both modes), backend/worker/scripts/lobby-fit-check.mjs (every lobby page and room kind on both tabs fits 844x390, 740x360, 667x375 and 568x320 with no scroll and nothing off screen), tag-team-lobby-check.mjs updated for the tabs. Not checked: real phones, a deployed Worker, a bot game played to the end, whether the bots feel right at each level.
- [x] Tutorial card, name gate and ultimates on every screen (03/12/2026, TD-204): tests/e2e/tutorial-run.spec.ts (no skip or keybinds button, a thin Next under 24 px, the finish card has only Open Zone and Main menu), tests/e2e/name-keypad.spec.ts (a new player gets the name page first with no Back, an empty name is refused, a saved name opens the menu straight away), tests/e2e/front-end.spec.ts (name first, then the menu), tests/integration/online/online-ultimates.test.ts (Duel and 2 vs 2, every seat), backend/worker/scripts/ultimates-browser-check.mjs (two real browsers). Not checked: real phones, ultimates of fighters other than Inferno and Shroud, a deployed Worker.
- [x] TAP TO PLAY phone start screen (03/12/2026, TD-205): tests/e2e/tap-to-play.spec.ts and the phone menu specs. Not checked: a real phone, iPhone Safari.
- [x] Custom controls and the multiplayer fighter picker (03/12/2026, TD-206): tests/e2e/custom-controls.spec.ts, backend/worker/scripts/selection-ui-check.mjs and tag-team-lobby-check.mjs (local Worker, two real browsers). Not checked: a real phone, the lobby and select screen on the smallest phones.
- [x] Goliath (03/12/2026, TD-207): tests/integration/scenes/goliath.test.ts (speed between Titan and the average, six-second barrage and 30% speed, catch holds and counters, wrong timing hurts, retaliation 1.5x of real damage and nothing when unattacked, unshakable no knockdown and ends after 7 s, sweep range, wrecking fist hit and miss); browser screenshots of the look, Humiliating Reversal, Hit Me If You Dare and Unshakable Stance. Not checked: Colossal Sweep and Barrage animation frames in a browser, tournament, 2v2 and tag team play with Goliath, online sync of the catch, a real phone.
- [x] Seat moves and Hit Me If You Dare payback (03/12/2026, TD-208): tests/unit/online/room.test.ts (bots-game join side, swap, move, protocol), tests/integration/scenes/goliath.test.ts (95%, payback factor and duration), backend/worker/scripts/seat-drag-check.mjs (real browser drag). Not checked: dragging by touch on a real phone, a deployed Worker, the payback numbers in a long fight.

## Countdown and audio gate (03/12/2026, TD-209)
- [ ] Open a fight with no prior click: TAP TO START shows; a tap or key starts the countdown, voice and then battle music right after "Fight".
- [ ] Countdown 3 to 2 and 2 to 1 gaps feel equal (0.85 s each).
- [ ] No gate when the player already clicked in the menus.

## Online connection on Safari (03/12/2026, TD-211)
- [ ] On an iPhone (Safari): create and join a room; a blocked connection shows its reason on screen instead of hanging.

## Multiplayer countdown, starts and furniture (03/12/2026, TD-212)
- [ ] Two real browsers: nobody can move or cast until FIGHT, on both screens, even when one joins late.
- [ ] Each arena (colosseum, office, house) starts the sides about 12 m apart on clear floor, Duel and 2 vs 2.
- [ ] Pushing, breaking furniture and breaking doors or walls on one screen shows on the other.
- [ ] Goliath ultimate: punches while chasing; uppercuts when close; last blow heavy.

## Goliath Overhand Smash (03/12/2026, TD-213)
- [ ] In a browser: windup pulls the arm back and up, the step and shoulder turn read as a boxer's overhand (not a ground slam), the crack sound and impact effect play, the enemy is floored.
- [ ] Two real browsers: the smash lands and hurts on both screens.

## Combat state sync and ability audit (03/12/2026, TD-214)
- [ ] Two real browsers or phones: a knockdown or stun lands and ends at the same moment on both screens (within the link delay).
- [ ] Goliath barrage: you can dodge or block between the heavier blows; the victim is not locked for 8 s.
- [ ] Look at the new cast poses: Flashstep, Arc Lash, Voltage Rush, Static Break, Disappearing Act, Card Barrage, Lucky Hat.
- [x] `tests/integration/scenes/ability-fuzz.test.ts`: all 210 fighter pairs, no stuck cast, stun or knockdown (see the progress file for the run).
- [x] `tests/integration/online/online-combat-state.test.ts`.

## Automatic updates (03/12/2026, TD-215)
- [x] `tests/unit/app/update-check.test.ts` and the version-gate tests in `tests/unit/online/online-client.test.ts`.
- [ ] Real browser: open an old build, deploy a new one, switch back to the tab: it shows "Updating to latest version..." and reloads.
- [ ] Real browser: in a practice fight the banner shows and the fight is not interrupted; Online Mode then reloads.
- [ ] iPhone Safari: a reload picks up the newest build.
- [ ] Live Worker: an old client is refused with 4001 and a new one connects.

## Goliath ultimate guard (03/12/2026)
- [x] `tests/integration/scenes/goliath.test.ts` (no swings at empty air, no drift without input) and `tests/unit/animation/goliath-guard.test.ts`.
- [ ] Look in a browser: guard stance when alone, legs moving while steered, punches only near an enemy.
- [ ] Fighter select: ability names no longer split mid-word and the table is taller (checked in CSS only).

- [ ] Aerion: Blinding Light (swap it in for R) whites out the opponent's view for 2.5 s, then slows them 1.5 s; for 3 s they cannot cast, cooldowns and the ultimate meter do not move; they can still walk, block and dodge. Both players see the flash.
- [ ] Voltar online: Thunder Circuit swapped in looks and plays the same on the opponent's screen.
- [ ] Inferno Fire Beam: he does not move from charge to end; reaches 8 m.
- [ ] Tutorial: the dummy never fights back, the stick never dodges, practice crates can be picked up and thrown, Next is large.
- [ ] Open Zone: the OPPONENT switch starts OFF; flipping it on makes the dummy fight back.
- [ ] Chronos (computer) uses Time Stop and keeps striking the frozen player without stepping away.
- Select screen: stick-figure preview scaled down (82%, 72% on short phones) so it is not squashed between the ability card and portraits (04/12/2026); screenshot-checked at 844x390 only.
- [ ] (05/12/2026) Tutorial HUD has no Keys button; the `i` button stays.
- [ ] In-match Settings shows **Main Menu**, which goes to the title. Online also shows **Back to Lobby**; Main Menu online leaves the others in the room.
- [ ] Tournament bracket **Main Menu** goes to the title; Game Modes then offers to continue the saved tournament or start a new one.
- [ ] Online lobby: a guest's **Main Menu** frees the seat and shows the title; the host's **Close room** asks first.
- [ ] Admin: fighter settings Back returns to the Admin Console; the console's ✕ shows the main menu.
- [ ] (05/12/2026) Chronos (computer) Time Stop: he walks in and lands a string of blows for the whole stop; on resume they all hit, even if the player was guarding.

- [ ] (05/12/2026, 1C) Fighter select on a phone: fighters appear without a freeze, flip between them smoothly, and on reload appear at once from the cache with the same look.
- [ ] (05/12/2026, 1D) On a phone, admin fighter settings: edit a field with the keypad, tap Done. The panel stays open with the edit kept (nothing under Done is pressed). Local Save shows "Saved on this device (Local Save)." Typing a name and tapping Confirm on the title screen does not start a fight.
- [ ] (05/12/2026, Q6) Chronos Time Stop: dodge just as time stops. On resume the blows whistle past you with afterimages and a small shake, and no damage lands.
- [ ] (06/12/2026, Phase 2) Admin Console on a phone: it opens on the Dashboard; each workspace has "‹ Dashboard"; typing lore text then leaving asks first; with the admin token typed, "Check live versions" shows the latest public save of each document.
- [ ] (06/12/2026, Phase 3) Fighter settings, Other tab: Opponent brain and Roster groups appear; a brain value out of range is refused; switching Inferno off is refused; switching another fighter off removes it from fighter select. A tuned AI fighter still plays with its own style (not the generic brain).
- [ ] (06/12/2026) Fighter select on a real phone: the fighter's idle animation plays smoothly, and flipping between fighters does not stutter.
- [ ] (09/12/2026, B4) Game Modes > 1 vs 1 Battle: Fight with a chosen opponent plays one fight and the result offers Fighter Select and Game Modes; Spectate (Expert by default) has two AI fighters and you control nobody; neither starts a second fight. Check on a real phone.
- [ ] (09/12/2026, B4 Vesper) Fight as Vesper on a real phone: Umbral Flight turns him into a small bat for 6 s; only the two bat buttons show icons, the others stay in place, grey and empty and do nothing when pressed; everything returns at once at the end. Echolocation hurts and disorients only opponents inside its ring; Blood Sucker heals him only when it lands. Bat Tempest: he cannot move, swings left, right, left, right, four swarms fly and hurt only what they touch.


## B4 part 3: Aerion, Rawa, Psion ultimates (Addendum 4 to 6, 09/12/2026)
- [x] Aerion Hailing Light: stays on the spot while it runs; circle centred on the aimed spot; no damage beyond the circle (tests/integration/scenes/aerion-hailing-light.test.ts, tests/unit/abilities/aerion.test.ts); browser cast on desktop and phone emulation (tests/e2e/ultimates-b4.spec.ts), screenshot read.
- [x] Rawa Raja Paya: root front grows from a fixed centre; gripped only when reached; nobody beyond 7.5 m held or hurt; Rawa cannot move while it runs (tests/unit/abilities/rawa.test.ts, tests/integration/scenes/rawa-raja-paya.test.ts); browser cast and screenshot.
- [x] Psion Mindstorm: objects never seen beyond the radius at 8 angles; foe outside takes nothing; foe inside is hit from several sides; Psion planted for the warning plus the longest flight (tests/unit/abilities/psion.test.ts).
- [ ] Owner check: how Hailing Light, Raja Paya and Mindstorm feel and look in real play; real phone.
- [x] Online: Aerion duel ultimate plays on server and both phones together (tests/integration/online/online-ultimates.test.ts).
- Note: a set of long white streaks across the screen appears during ultimates; it was already there before these changes (checked against the previous build), so it is not part of this work.

### B5 ability reworks (09/12/2026)
- [x] Voltar chain, Ink Breath cleanup, Goliath/Titan, Necro (no healing, skeletons, tether), Geargrind (Overdrive a3, Auto Repair, Mechanical Upgrade, stretched Rocket Fist) covered by unit and scene tests; online Geargrind duel sync (tests/integration/online/online-ultimates.test.ts); browser spec tests/e2e/geargrind-b5.spec.ts.
- [x] 3 vs 3 bench loadouts (tests/integration/scenes/team-battle.test.ts); landmine depth (tests/unit/vfx/landmine-depth.test.ts).
- [ ] Owner check: Rocket Fist arm at full reach, Soul Tether chain, mines in front of and behind fighters, all on a real phone.
- [ ] Online tag team per-crew loadouts (not done).
- [x] Tournament seeding and statistics (tests/unit/modes/tournament-seeding.test.ts; e2e tests/e2e/tournament.spec.ts: seed badges, counted once, PARTICIPANTS leaderboard).
- [ ] Owner check: PARTICIPANTS and seed badges on a real phone; two tournaments in a row changing the seeds.

- [ ] Admin > Lore & Content > Images: upload a picture to a game-mode button, restore an older one, Delete only enables after typing DELETE; the mode card and menu background follow (desktop and phone, no layout break).
- [ ] Tournament fighter select: Scoreboard opens the latest standings and Close returns; fits on a real phone.
- [ ] Tournament, your own fight waiting: no Skip button (TD-375, replaces the 09/12/2026 behaviour); after you fight it, Skip settles the rest.
- [ ] Top 16 draw on a phone: names and portraits readable, pairs not touching.
- [ ] Gear Grind: one launcher behind his head; wire and launcher stay attached when he is knocked down; opponents get time to stand between rockets.

- [ ] Admin > Assets > Audio: upload a sound for an ability, Play it, then fight with that ability and hear it instead of the built-in one; Reset brings the built-in one back (desktop and phone).

- [ ] Asset Public Save (owner, with the admin token): Admin > Assets > Public Save > Review, tick, type PUBLISH. After the site redeploys, a second browser (no draft) shows the picture on its mode card and plays the replacement sound. A wrong token, or a second publish of the same drafts, is refused with a clear message.
- [ ] Tournament auto-play: with Auto-play ticked, battles start in draw order from the top left down, then from the top right down, and the player's own battle starts when its turn comes.

## Stickman Builder (09/12/2026, TD-238)
- [x] Unit: custom fighter validation, kit composition, kit registration, storage round trip, part library (`tests/unit/builder/`).
- [x] e2e (desktop and mobile): create a fighter in Admin Console > Fighters > Stickman Builder, wear a part, pick an ability, saved on this device, plays via `?character=custom-…` with its name and borrowed ability in the HUD (`tests/e2e/builder.spec.ts`).
- [x] Screenshots read by eye (desktop 1280×720 and the mobile project): pane layout, no overlap with the status note.
- [ ] Owner check: how the worn parts and body colour look on a real phone; whether a custom fighter reads well in a longer fight.
- [ ] Not checked: the Parts' visual result in a fight screenshot (the e2e fight shot was Inferno-based and the part was not zoomed in on).

## Animation editor (09/12/2026, TD-239)
- [x] Unit: cleaning and clamping, seeding from a clip, registration without touching built-in clips, resolved clips for a custom fighter, base fighter resolves unchanged (`tests/unit/builder/custom-animation.test.ts`).
- [x] e2e (desktop and mobile): style, "Make my own" Jab, slider saved, fights without errors, Reset (`tests/e2e/builder-animation.spec.ts`). Screenshot of the editor read by eye.
- [ ] Not checked by eye: the edited Jab playing in a real fight (only that the fight loads without errors, and the unit test that the edited clip id resolves).
- [ ] Owner check: feel of edited moves on a phone.

## Game modes, Parkour, Zombie Survival (09/12/2026, TD-240, rebuilt on the real engine in TD-244)
- [x] Unit: registry (`registry.test.ts`), waves (`waves.test.ts`), the run rules and no-skip rule (`parkour-run.test.ts`), pad motion (`pad-motion.test.ts`), course reachability and variety (`parkour-courses.test.ts`).
- [x] Integration (real fight scene): a player-like bot finishes all three courses with kenshiro, goliath and aerion (`tests/integration/modes/parkour-courses.test.ts`); every movement ability spammed on every course never passes an unvisited gate (`parkour-exploit.test.ts`, 8 fighters x 3 courses); zombie survival waves (`zombie-survival.test.ts`).
- [x] e2e desktop and mobile: `run-modes.spec.ts` (loads, no console errors, the run HUD pill never overlaps the player's bars); screenshots read by eye.
- [ ] Owner checks: how the courses and zombie waves feel (difficulty untuned), touch play on a real phone and Safari, other fighters' abilities on the courses beyond the 8 tested.

## Lore and Content (09/12/2026, TD-241)
- [x] Unit: new key kinds accepted, unknown rejected. e2e: Lines and World categories, search, victory/defeat lines on the 1 vs 1 result (`lore-content.spec.ts`, `battle.spec.ts`).
- [ ] Owner check: first real Public Save of the new keys after the Worker redeploy; no relations or other line kinds yet.

## Copy accessories (09/12/2026, TD-242)
- [x] Unit (`copy-accessories.test.ts`) and e2e on desktop and mobile (`builder-copy.spec.ts`): copy Vesper's cape, add Aerion's wings, duplicate keeps both.
- [ ] Not checked by eye: how the copied parts look on the new fighter in a fight.

## Creator: body proportions and attributes (09/12/2026, TD-246)
- [x] Unit: `custom-body.test.ts` (clamping, old saves neutral, each part changes only its bones, each attribute changes the stat the engine reads, defence/power in the real combat maths, avoid and weight on the dodge, built-ins untouched).
- [x] e2e desktop and mobile: `builder-body.spec.ts` (live preview changes at once, saved on release, survives a reload, 1.5x HP shows as 1500 in the fight HUD).
- [ ] Owner checks: how unusual builds look and feel in a real fight; select-screen portraits update for a reshaped fighter (not checked).

## Game Modes hub (09/12/2026, TD-247)
- [x] e2e desktop and mobile (`front-end.spec.ts`): hub layout (Tournament left and largest, Battle above Other Game Modes, tap targets ≥ 44 px), the Other Game Modes grid (names and visible descriptions, 2 vs 2 and Tag Team art differ), Back returns to the hub; Tag Team and Hide and Seek (admin) reached through the grid.
- [ ] Owner checks: real phone and tablet layout of the hub and the grid; admin-replaced mode images on the new cards.

## Live names and custom Look (10/12/2026, TD-248)
- [x] e2e `tournament-records.spec.ts`: the Participants board shows a fighter's display name (Titan), not its id.
- [x] Unit `custom-body.test.ts`: look and head are validated, get their own effects profile, base fighter untouched.
- [ ] Owner checks: rename a fighter in the admin panel and confirm Participants and a saved bracket show the new name; try each Look in a test fight on a phone.

## Ability Studio (10/12/2026, TD-249)
- [x] Unit `custom-ability.test.ts` (clamping, mechanic independence, min/max, shapes, conditions, description follows settings, pool and drafts).
- [x] Integration `ability-studio.test.ts` (proportional damage, stun without damage or knockback, heal plus invulnerability, condition refusal spends nothing).
- [x] e2e desktop and mobile `ability-studio.spec.ts` (create, edit, duplicate, delete, draft hidden then ready and equippable, delete blocked in use, test bench fight).
- [ ] Owner checks: real phone use of the studio; long custom labels on the ability button; the v1 limits listed in TD-249.

## Refresh goes to the main menu (10/12/2026)
- [x] e2e `reload-menu.spec.ts`: a browser refresh on a fight page lands on the title; `tournament.spec.ts` updated (refresh leaves the champion page, record unchanged).
- [ ] Owner check: refresh on a real phone browser from a fight, the bracket, Hide and Seek and the lobby.

## Parkour jump readability and landings (10/12/2026, TD-250)
- [x] Unit `jump-forecast.test.ts` (landing spot, platform vs pit, arc, dip by drop and speed); integration `climbing.test.ts` (an ordinary hop has no hold and jumps again at once; a firm landing never blocks walking or jumping).
- [x] Desktop and mobile screenshots of the marker and stretch pose; `run-modes.spec.ts` passes on both.
- [ ] Owner checks: feel of the marker and landings on a real phone; whether the marker should also show outside Parkour.

## AI Stickman Generator (10/12/2026, TD-251)
- [x] Unit `generator/design.test.ts` (every recipe compiles; themes use real sounds, bases and recipes; description to six real abilities; deterministic per seed; unrecognised words reported; section regeneration touches only its section; colours). `generator/edit.test.ts` (longer arms change only the arms; five zombies instead of three; slower hunched walk; more damage but longer cooldown in one sentence; a new look keeping abilities; full redesign honouring "keep"; unplaceable text changes nothing; plan lists changes and kept). `generator/project.test.ts` (records, manual changes preserved, version cap, storage). `custom-ability.test.ts` (summon, cloud, slow).
- [x] Integration `generator.test.ts` (real fight scene: slot abilities and ultimate cast, summon recipe raises five named minions, cloud wears the dummy down, every theme builds).
- [x] e2e desktop and mobile `generator.spec.ts` (generate, plan before apply, only the arms change, regenerate waits for approval, restore, publish needs confirmation, preview opens a fight against Inferno).
- [ ] Owner checks: real phone use of the generator pane; descriptions outside the vocabulary (it should list them); play a generated fighter for balance; the fifth ability needs a loadout swap.
- [x] e2e `generator.spec.ts`: a Stickman Creator test fight has Back to Fighter Creator in Settings, which returns to the Builder tab (not the title).

## Gutrot infection stacks, Screech 4 s, bite animation (slimed redesign; select roster: 3 square tiles per row, scrolls), zombie lifetime, Necro six (10/12/2026)
- [x] `tests/integration/scenes/gutrot.test.ts` (four-zombie swarm spread, per-minion 20 s timers, pounces and their warning lane, Vomit Spill spitting back with no zombie, screech stun, infection chip and break) and the roster/balance tests with Gutrot.
- [x] `necro-skeletons.test.ts` and `necro.test.ts`: Undead Army raises six.
- [ ] Owner checks: play Gutrot on desktop and a phone; Zombie Survival zombies disappear 20 s after they appear; two-phone online match with Gutrot.

## Finishers (10/12/2026)
- [x] Unit `tests/unit/finishers/finishers.test.ts` (every fighter has a distinct look and sound, sane frames for all 21 looks, deterministic, no gore palettes, admin settings exist).
- [x] Integration `finisher.test.ts` (winner's finisher once, none when the winner was already down, a minion's blow credits its owner, minions get none, off switch, respawn reset, every finisher draws to the end).
- [x] Integration `online-finisher.test.ts` (server decision reaches the loser's phone; none when the winner was down).
- [x] Browser screenshots of Inferno, Titan, Necro, Vesper, Gutrot finishers on desktop.
- [ ] Owner checks: every finisher by eye and ear on a phone; two real players online; tournament, 2v2 and Tag Team finishes.

## Gutrot model and penthouse House (10/12/2026)
- [x] Gutrot idle, walk (both ways) and attack screenshots from the Office gameplay camera: plain featureless head (no eyes, mouth or teeth), arms and hands clear of the belly, about Bohemeth's height and below Titan's; compared side by side with Titan and Bohemeth.
- [x] House fight arena screenshots at 1280x720, 1600x900, 2400x1100 and 667x375: bright daylight, sky and city, sunlit floor, wall art, no console errors; the existing house-fight, door-navigation and furniture tests still pass (layout and colliders unchanged).
- [ ] Owner checks: Gutrot's damage, knockdown and victory poses; the House on a real phone and for frame rate; Gutrot in the Colosseum and the yard.
- [x] Unit `tests/unit/builder/roster-reference.test.ts`: Gutrot's skin has no eyes and he is no taller than Titan; a custom fighter carries the featureless flag, a face head becomes the plain round head, the roster measures and references work.
- [ ] Owner checks: a Generator fighter and a Builder fighter built on Titan and on Shroud show no eyes or mask in a real fight; glasses (an old owner-approved accessory part) remain available in the Builder: say if they should go too.
- [ ] Crazella: Heartbreaker bat only during cast; Sweet Kiss heart bursts at 2 s; Lights Out follow-up undodgeable once; Ex Boyfriend lasts 8 s with a random roster fighter; ponytails/chest spring settings in admin.

## Geargrind rework and Quarrion quake (13/12/2026)
- [ ] Repulsion Blaster: three blasts, the third knocks down, recoil pushes him back, three distinct sounds (browser check by eye and ear).
- [ ] Siege Protocol: kneeling charge, locked beam hits all opponents on the line, he cannot move or turn while it fires.
- [ ] Laser Pylons (ult): two 80-durability pylons fall near the arena middle (apart, off furniture), each charges exactly 4 s then fires a heavy laser through walls (line shown only for the last 0.4 s), last 16 s, can be destroyed by shots or blows, AI goes for them, they vanish on his defeat.
- [ ] Attack Drone (a4): chip-damage drone for 10 s, destroyable by shots or blows.
- [ ] House arena: walls and door lintels never fade for a fighter they are not in front of.
- [ ] Online: ultimates duel test covers Geargrind; two-player play still to be checked by hand.
- [ ] Quarrion Tectonic Cataclysm: no crack lines inside the circle; people thrown up take fall damage on landing.

## Aerion Gust Impact (13/12/2026)
- [ ] Hand gathers air during the charge; the shot is fast and leaves from the hand.
- [ ] Impact shows the stretched, pointed wind cocoon with swirling layers; the target is launched backwards.
- [ ] A shot that misses flies to its range; sidestepping avoids it.
- [ ] Tailwind is gone from the HUD, select screen and tutorial text.

## Admin Panel redesign (13/12/2026, TD-267)
- [ ] Sidebar lists every workspace; collapses; works at 1280x720, 805x360 and portrait (admin-mobile, admin-overlap).
- [ ] Game Configuration: Previous/Next, page chips, typed values survive page changes, unsaved warning on close (admin-config-pages).
- [ ] Info buttons open inside the viewport and close on outside click/Escape.
- [ ] Local Save, review, Public Save, restore, discard-all (with confirm) still work (config-manager).

## Stacey, game dialogs and menu buttons (13/12/2026, TD-268, TD-269)
- [ ] Stacey: heels visible on kicks, Showstopper is a travelling cartwheel only (three heel blows, bleed, miss recovers, no helicopter or finisher), heels visible when idle/walking/jumping, standing height unchanged, Rage tints face and body, Sweet Kiss stuns 2 s then bursts (crazella integration tests).
- [ ] No browser alert/confirm/prompt anywhere; the game's own dialog shows instead (no-native-dialogs, admin e2e specs).
- [ ] Admin Console > Game Modes > Menu Buttons lists all 10 buttons with Original / Saved / Published; Edit on the menu drags, resizes and rewords live, Save locally survives a refresh, Cancel restores (menu-buttons e2e, desktop and mobile).

## Parkour movement and camera (13/12/2026, TD-270)
- [ ] Jumping in Parkour shows a dark blob under the player on the platform or pit below; no red/green landing marker or arc appears.
- [ ] A jump pressed just before landing fires on touch-down; running off an edge still allows a jump for 0.12 s; feet just short of a platform edge are lifted onto it.
- [ ] The camera pulls back and looks ahead at ledges and in the air, and eases back (about 0.4 s) on a pad; fights and Zombie Survival are unchanged.
- [ ] Holding Backspace on the in-game keypad deletes letter by letter and stops on release; Delete all clears the field; empty lore text can be saved.

## Knockdown interrupts abilities, clash styles (13/12/2026, TD-271)
- [ ] Aerion Sky Dive hit by Titan in the air or on the ground: the dive stops, no landing smash or damage.
- [ ] Knock a fighter down mid-ability (charge, dash, beam, spin, multi-hit, delayed blast): nothing continues; after getting up every ability works.
- [ ] Rawa's ultimate keeps going when Rawa is knocked down after the roots start.
- [ ] A normal (non-knockdown) hit behaves as before.
- [ ] In a clash every fighter, Aerion included, throws strikes in its own style.
- [ ] Online (two browsers): the interruption looks the same on both screens.
- [ ] Admin: every ability's Move Config has "Allow Ability Activation While Knocked Down" (off by default); Local Save keeps it after a refresh; the review lists it; Public Save publishes it.
- [ ] On: ultimate pressed, then knocked down by Titan: it still executes; off: it is cancelled. A new ability cannot be started while down.
- [ ] Admin Dashboard search finds characters, abilities, ultimates, modes, arenas, combat settings and stats by name or keyword.
- [ ] Quarrion AI: after raising a wall with a foe behind it, it kicks the wall; with no foe behind it, it does not.
- [ ] Admin fighter settings: only Preview and Back; Local Save stays on the menu.
- [ ] Geargrind ultimate: three slow drones; one shot destroys any of them; no melee drone.
- [ ] AI does not jump at random with an obstacle in front; it still hops a low crate that blocks it, and finds its way round tall ones.
- [ ] Siege Protocol (14/12/2026): aim follows input while charging (smooth, 2.2 rad/s), single long shot, no steering after release; hits at close, medium and maximum range.
- [ ] Tournament variety (14/12/2026): across 25 consecutive tournaments no pair meets a third time when a clean draw exists; "Reset tournament history" in the admin clears it.
- [ ] Admin IA (14/12/2026): Dashboard, ten Game Configuration categories, Lore, Publishing Centre; ability directory search and filters; Back returns to the previous place; no overlap at 1280x720, 805x360, 667x375.
- [ ] Admin pictures (14/12/2026): a game-mode button can be set to "No picture" even with nothing uploaded; it shows the plain button look after a reload; "Use built-in" brings the picture back; Public Save carries the no-picture state.
- [ ] Quarrion (14/12/2026): punching his Ground Wall launches it fast and straight; it breaks on an opponent (damage once) or on furniture/walls and vanishes; a hit on Quarrion mid-volley makes the rocks still waiting sink into the floor and stop, while rocks already fired fly on.
- [ ] Finishers (14/12/2026): after any KO finisher (Titan slam, Kurojin ink, Vexoris melt, Magix card) the stickman keeps its shape and is never flat.
- [ ] Ultimates (14/12/2026): after any ultimate ends (Goliath barrage included) it cannot fire again until its meter is full again and the player presses it; damage during the ultimate does not charge it.
- [ ] Admin console (14/12/2026): on a phone in landscape the page scrolls as one with the headings above it, the selected page button stays orange under the finger or pointer, fighter and ability lists show two cards per row where there is room, no console errors.
- [ ] Quarrion (14/12/2026): Ground Step raises four overlapping leaning peaks (small to towering) with no gap, glowing seams and dust, and throws the target up and away once; Ground Wall is a mountain silhouette; Ground Cannons are smooth rocks with no lines; the Cataclysm pulls struck opponents to the centre of its circle. Check on desktop and on a phone.
- [ ] 15/12/2026: Local Save in the admin keeps the panel open on the same tab and scroll; thrown furniture arcs onto the target; AI aims at the foe's real position through wind-up; Magix is invisible to the opponent online (no shadow, name or bar) and only a ring for spectators; training dummy visible after respawn; Quarrion's wall is a wide ridge and his ultimate leaves no safe spot. Check on desktop and phone.
- [ ] 15/12/2026 (batch 52): save an ability with a very long description (no error); trigger a bad value and press 'Show me the field'; knock a fighter down with the strongest hit (slides at most about 9 m, hits on a downed fighter barely shove); a released ability finishes after a knockdown; ticking 'Allow Ability Activation While Knocked Down' lets that ability start from the floor; Rawa casts her smaller, faster ultimate while down. Check on desktop and phone.
- [ ] Admin "What I changed": change a setting, open the list, "Go to setting" lands on the glowing field (e2e `admin-changes`). Paste a picture on an image card (paste event verified; the real clipboard button is not).
- [ ] Titan's Charge: an ordinary blow does not stop it; lightning, a stun or an `interrupts` hit does; another fighter's dash is still stopped (`titan-charge-resistance`).
- [ ] Rawa: Langkah Payau reads as footwork plus a pivoting sweep; Jerat Rawa's knee is clear and floors; Pusaran Sabit's last slash floors; Belit Akar vines hold the legs and a jump avoids them (`rawa-rework`, `leg-trap`).
- [x] Prismor (superseded 16/12/2026): Crystal Shield was replaced by Crystal Wall (TD-289).
- [ ] Titan naming: ability board shows Titan's Charge / Titan Mode; saved loadouts still load (TD-287).
- [ ] Admin > fighter > Other: every Opponent behaviour/brain setting has an i button with a note.
- [ ] Tectonic Cataclysm: pillars stop walkers and shots while they stand, nobody is dragged through them, Quarrion's combo hits foes in the circle (TD-288).
- [ ] Crystal Wall (TD-289): a curved crystal arc rises in front, blocks the opponent, shots and rays, cannot be hurt or pushed, and is gone after exactly 4 s; a fighter walking in front is drawn over it and one behind it is hidden (`prismor-sovereign`, screenshots).
- [ ] Crystal Sovereign (TD-289): 200 armour health and 12 s shown on the bar; damage wears the armour first, overflow goes through; Shard Blade switches dual swords and longsword without changing either number; the armour bursts when it breaks or runs out; the longsword reads as two-handed in every cut (`prismor-sovereign`, `armour-hud`).
- [ ] AI Prismor in Sovereign switches weapon for a reason (nearly beaten foe, open foe, range), not at random (`prismor-ai-weapon`).
- [ ] Rawa (TD-290): Empat Tetak shows four different swipes and bleeds a moving target; Jerat Rawa's knee jumps up into the head (`rawa-rework`). Shroud keeps away while Death Mark charges, then spends it (`shroud-death-mark-ai`).
- [ ] Aquaris: Surf circles at about 3.4 m and steers with the movement keys, a second press within 3 s dashes through and hurts once, no press ends it; Water Cannon slows only while on the target; Water Vortex stops shots for exactly 4 s but not blows; Water Orb knocks down, blinds 3 s and slows 3 s; Rising Currents ripples then erupts three pillars that launch once each; Ocean's Wrath carries, ticks and knocks down, and misses anyone out of its path; the fifth tap hit and the heavy have their own animations. Quarrion shows as Brock everywhere.
- 4 vs 4 (TD-299): setup screen opens from Other Game Modes, a slot opens the picker, FIGHT starts eight fighters with a roster strip (`tests/e2e/four-v-four.spec.ts`); scene tests in `four-v-four.test.ts`.
- [ ] Online 4 vs 4 (TD-301): host picks 4 vs 4, players pick Team A/B, a lone human starts against seven AI, a ninth joiner is refused; all fighters stand where the server puts them. Automated: `tests/unit/online/four-v-four.test.ts`, `tests/integration/online/online-4v4.test.ts`. Real two-phone check pending.
- [ ] TD-302: office and house doors are as tall as their walls with no wall over them; furniture behind a wall never draws over it; no damage through a wall at 8 m or through a faded wall; Aerion's Wind Blade stops with no leftover wing spin when he is knocked down. Automated: `wall-blocks-hits.test.ts`, `knockdown-interrupts-ability.test.ts`, `wall-occlusion.test.ts`, `house-fight.test.ts`.
- [ ] TD-303: Other Game Modes → Boss Battle opens its own screen (boss figures shown, partner optional, FIGHT starts the boss fight); walls stay solid with nobody behind them in the yard, office, Colosseum and house, with flames or glows on a fighter; the top-left update bar lists all updates newest first and the NEW tag stays gone after a refresh. Automated: `battle.spec.ts`, `occlusion-fader.test.ts`, `wall-fade-opaque.test.ts`, `updates.test.ts`, `updates.spec.ts`.
- [ ] TD-304: the boss is never knocked down or pushed by any ability but loses health; Boss screen has no stat row and the YOU slot is whole; in 2 vs 2 / 4 vs 4 your fighter is gold, allies blue, foes red (floor ring, head marker, roster); 4 vs 4 Spectate sets Expert. Automated: `boss-battle.test.ts`, `squad-battle.test.ts`, `battle.spec.ts`, `four-v-four.spec.ts`.
- [ ] TD-307: in the house, stand just past the end of a wall on its far (north or west) side with the whole stickman in view: the wall stays solid. Walk behind it until it covers the body: only that section fades; touching or walking along any side of a wall without it covering the body never fades it. Automated: `occlusion-fader.test.ts`, `wall-fade-paths.test.ts`, `wall-fade-opaque.test.ts`.
- [ ] TD-308: Admin Panel, Game Configuration, Arenas and environments: set an arena to 0 and Local Save: it is gone from the Open Zone, Battle, Boss Battle and 4 vs 4 arena pickers. After a Public Save and Worker deploy it is gone from the online lobby too. Hiding every arena is refused. Automated: `arena-visibility.test.ts`, `admin-arenas.spec.ts`.
- [ ] TD-317: duplicate fighters: in a 1v1, 2v2 or 4v4 pick the same fighter for every seat (also in the single-player 2 vs 2 partner and opponent picks); the teams are told apart by colour (gold you, blue allies, red foes), abilities and damage behave per fighter, and online every phone sees the same. Automated: `duplicate-fighters` scene and online tests.
- [ ] TD-315/316: Tokyo Streets v2: the street is about twice as large; pools have uneven edges and mirror the neon, rings and splashes land in them; light the parked car with Inferno (fireball or a flame dash across it) and watch it dent, burn and explode once (blast hurts and throws back by distance); Titan, Goliath, Bohemeth or Gutrot can lift it, others cannot; online, both players see the same damage, fire and explosion. Automated: `parked-car` scene test, `online-car` test, `tokyo-streets` unit tests.
- [ ] TD-314: Tokyo Streets: pick it on the arena picker (solo, boss, 4 vs 4); rain falls, signs flicker, puddles ripple, the wet road shows violet and pink streaks; fight and walk into barriers, lamps and vending machines (they stop you); on a phone it stays smooth. Automated: `tokyo-streets` unit and scene tests.
- [ ] TD-313: Aquaris Ocean's Wrath: stand behind a pillar or a desk and it misses; dodge into it and it misses. Automated: `aquaris.test.ts`.
- [ ] TD-312: 4 vs 4 performance: an 8-fighter match (online and offline) stays smooth on a phone and a desktop with every fighter casting; no late attacks or rubberbanding. Automated: `crowd-nav.test.ts`, `occlusion-fader.test.ts`, `graphics-wipe.test.ts`; probe `CROWD_PERF_OUT=… npx vitest run tests/integration/balance/crowd-perf.probe.test.ts`.
- [ ] TD-311: Tutorial Zone: neon training hall (mat, pillars, blocks, four throwing bays); pick up and throw a foam block, sandbag, crate and barrel; climb a block; the tutorial still runs. Automated: `tutorial-zone.test.ts` (unit and scene), `tutorial-run.spec.ts`.
- [ ] TD-310: Boss Battle: each boss lists its own signature strength and weakness, and its figures differ (e.g. Aerion fast but light, Goliath tanky but slow-swinging). Automated: `boss.test.ts` ("every boss is different"), `boss-battle.test.ts`.
- [ ] TD-309: Boss Battle, Be the boss: your fighter is framed in red with its strengths and weaknesses listed; fight one hero, two heroes, or Boss vs boss. As the boss you are big and slow, never floored by ordinary blows, pushed a little, open briefly after a missed heavy blow; heroes can dodge and punish. Automated: `boss-battle.test.ts`, `boss.test.ts`, `online-boss.test.ts`, `boss-player.spec.ts`; probe `boss-probe.probe.test.ts`.
- [ ] TD-305: walk a stickman behind and out from behind walls in the house and office: only the wall section hiding it fades, and it is solid again as soon as it steps out; no wall fades for someone nearby but uncovered. Automated: `occlusion-fader.test.ts`, `wall-fade-opaque.test.ts`, `wall-fade-paths.test.ts` (walking along, toward and past ends of house walls).
- [ ] TD-306: host picks 2 vs 2 → Boss Battle → a boss; one or two players start; the boss never falls; a lone player has an AI partner; result screen shows. Automated: `online-boss.test.ts`. Needs a real two-device check.
- [ ] TD-318: arena cards: Open Zone, 1 vs 1 Battle, 2 vs 2 and Zombie Survival show picture cards after the fighter pick (no fighters in the pictures, no Zombie banner); the card picked is the arena that loads; on a phone the cards fit without sideways scrolling. Automated: `arena-selection.spec.ts`. Showstopper: heels visibly come down on the foe from above, last one floors them face first. Barrels: look like casks in every arena that has them. A pouncer hit down or killed mid-leap stops where it falls; minions put down by a fighter play that fighter's finisher. Automated: `cartwheel.test.ts`, `barrel-view.test.ts`, `minion-ko.test.ts`.
- [ ] TD-319: single-player AI fighters bring different random four-of-five abilities each fight (not your loadout; tutorial unchanged); every mode button shows its own gameplay picture with different fighters (Tournament unchanged); in a 4 vs 4 on a phone the side health bars sit clear of DODGE, JUMP and the ability buttons; faces show in the top bar and roster within a second or two; Crystal Wall crystals look like faceted crystals. Automated: `random-loadout.test.ts`, `ai-random-loadout.test.ts`, `roster-layout.spec.ts`.
- [ ] Boulder Snare: one boulder is drawn behind the trapped fighter and one in front, overlapping the legs, whichever way they face. Automated: `ground-snare-depth.test.ts`.
- [ ] Boulder Snare: when it traps a foe, mounds and stone fingers wrap round their legs (near ones in front, far ones behind); loose furniture in the circle slides out to both sides as the ground erupts. Automated: `quarrion.test.ts` (furniture slide).
- [ ] Boulder Snare: light furniture under a rising boulder breaks; heavy furniture does not. Automated: `quarrion.test.ts`.
- [ ] Props in every arena show panel seams and trim like the barrels; Tokyo lamp arms hang over the road from both pavements. Automated: `prop-finish.test.ts`.
- [ ] Ruined City (Zombie Survival, arena picker): large daytime street of ruined buildings, weeds, trees, wrecks; hop up the rubble steps onto the raised deck; zombies reach its street edge; daytime wind ambience. Automated: `ruined-city.test.ts`, `zombie-survival.test.ts` (Ruined City).
- [ ] Clash: only one clash runs at a time in 2v2/4v4; the whole scene (teammates, zombies, particles) slows while it plays and eases back; fighters glide face to face and hold; punches meet; finisher in slow motion. Automated: `clash-controller.test.ts`, `clash.test.ts`. Not covered: online (no clash online), real-speed feel.
- [ ] Ruined City v2: wide open street with buildings only behind the edges; jump into walls, shells, wrecks, rubble and trees (never climb them); hop onto the five platforms; tyres (lying, stacked, standing) layer correctly with fighters. Automated: `ruined-city.test.ts`, `ruined-city-collision.test.ts`, `zombie-survival.test.ts`.
- [ ] Ruined City decay: ground shows varied branching cracks, collapsed holes with rubble, grass and moss in the cracks; platforms look like broken building sections (layered faces, rusted rebar, chipped edges, vines) and are still walkable only on their own tops. Automated: `ruined-ground.test.ts`.
- [ ] Ruined City wrecks: trucks and cars look crushed and burnt out with wheels on the body in both orientations; edge ruins read as collapsed buildings (columns, beams, rubble, plants); fighters cannot walk through or onto them; only the piece covering a fighter fades. Automated: `ruined-city.test.ts`, `ruined-city-collision.test.ts`.
- [ ] Foliage: trees and bushes show real pointed leaves; dead trees look dead (bare forking limbs, stubs, peeling bark). Automated: `foliage.test.ts`.
- [ ] Clash contrast: the two clashers punch and animate at full speed while everyone else and the effects crawl. Automated: `clash-controller.test.ts` (real-time cadence).
- [ ] Ruined City streetscape: trunks are thick and fork; vines branch with leaves; lamps stand on pavements with bent arms and fallen ones lie by the kerb; signs are cracked and crooked; nothing upright stands on a road. Automated: `ruined-city.test.ts`.
- [ ] 2.5D look: every fighter shows form shading and a ground pose shadow; Inferno's hair is flowing flame; platforms stay opaque under a fighter standing on them and fade only when they cover the body; trailers have doors, wheels and torn roofs and block movement. Automated: `occlusion-fader.test.ts`, `ruined-city-collision.test.ts`.
- [ ] Feet on the floor: in idle, run, jump, punch and ability only the soles touch the ground, the ankles and shins are clear of it (every fighter). Inferno shows core shadow, specular streak and lava cracks. Automated: `ankle-clearance.test.ts`.
- [ ] Settings > Graphics: Auto, Low, Standard and High each apply at once to fighters (Low is flat with no pose shadow, High is the most shaded with a rim light and contact shadow), the choice is kept after a reload, and buttons are at least 44 px on a phone. Automated: `graphics-quality.test.ts`.
- [ ] Solid bodies: no limb, bone or shading shows through the torso, near limbs or outfits on any fighter in idle, walking, running, jumping, attacking, casting, clash and knockdown (check each; only idle and punch poses were checked so far). Automated: `solid-body.test.ts` (shading order per part).
- [ ] Zombie Survival select screen: Length (10 Waves / Endless) and Difficulty both work; 10 Waves ends with SURVIVED after wave 10, Endless shows `WAVE n` with no total, never wins, and the result card reports the wave reached. Automated: `waves.test.ts` (director); the select-screen flow still needs a browser check.
- [ ] Gutrot looks as he did before the outline changes (owner, 20/12/2026), with no triangular collar or loincloth.
- [ ] Inferno's flame is short and full (about 1.5 head radii), layered, not spiky, and stays that size in every pose; Necro's hood is a peaked hood with a forward upright arch. Check select screen and play. Automated: `jump-through-scenery.test.ts` for the scenery rule; the three looks are visual checks only.
- [ ] Nobody can jump into or through a wrecked trailer or truck; Aerion can clear one. Automated: `jump-through-scenery.test.ts`.
- [ ] Gutrot (select screen, walk, run, jump, punch): one bulky silhouette, small belly pouch and fists, no joint circles or triangles (TD-335). Unit: `tests/unit/rendering/solid-body.test.ts` joint discs off for heavy builds only. Owner check: phones, other camera angles.
- [ ] Inferno (select screen, roster tile, idle, walk, run, punch): leaner build, one smooth flame crown, tile matches the model (TD-336). Owner check: all ability poses, clash, ultimate, phones.
- [ ] Blind veil colours per fighter (Aquaris, Necro, Inkmaster), Shroud blackout with bulb flicker, Vexoris Plague Bloom melee minions walk into the fog, running boots keep their shape (TD-337). Owner checks: real devices, online (no veil online), other camera angles.
- [ ] Arena Select button (e2e `arena-selection.spec.ts`, desktop-chromium passed), Zombie Survival Hard/Expert harder (unit tested; not played through), Kenshiro tassets and Gutrot fist (screenshots) (TD-338). Owner checks: phones and tablets, a full Expert run.
- [ ] Necro matches the owner reference (select screen and play): pointed black hood with violet rim, wide purple cloak with torn glowing hem, brooch, belt, knotted bone staff with a skull in purple flame that fits the select frame; no green (TD-339). Unit: `necro-look.test.ts`. Owner checks: phones, clash, ultimate.
- [ ] Ruined City lamp posts (standing and fallen) break after enough hits and can be picked up and thrown (TD-339). Unit: `lamp-posts.test.ts`; not played in a browser.
- [ ] Open Zone Change Opponent: CHANGE beside the OPPONENT switch and Settings > Change Opponent open the picker; a tap highlights, Cancel keeps the opponent, Confirm swaps it in place (no reload) about 7.5 m away, facing you; OPPONENT ON/OFF kept; the old opponent's minions vanish; no button in other modes or online (TD-340). Automated: `character-switch.test.ts`, e2e `open-zone-change-opponent.spec.ts`. Owner check: real phone and tablet.
- [ ] Faster selection screens: fighter select to the Arena screen opens without a pause; arena pictures appear as they are drawn and are instant on later visits; nothing stutters while picking fighters (TD-341). Automated: `arena-pictures.test.ts`, e2e `arena-selection.spec.ts`. Owner check: real phone.
- [ ] Fighters stay out of solid objects: a clash beside a car locks up clear of it; a carried car fades for other fighters it covers (TD-344). Automated: `solid-penetration.test.ts`, `occlusion-fader.test.ts`. Known open: brief overlaps with the Ruined City platform, Office printer and Tokyo car found by sweeps. Owner check: play Tokyo Streets near the cars.
- [ ] Graphics tab: Custom shows six Low/Standard/High rows; Performance Mode switch; kept after reload; Low texture looks softer, Low particles fewer sparks, Low arena detail hides Tokyo rain (TD-345). Automated: `graphics-quality.test.ts`, e2e `graphics-settings.spec.ts`. Owner check: real phones.
- [ ] Dr. Puncture: acupuncture poke stance (two fingers forward, front leg ahead, back leg low, lean) in idle, walk and run; kit casts, Critical Intervention ultimate, finisher, select stance (TD-346). Automated: unit suites for roster, brains, sounds, balance. Browser: idle and walk screenshot checked once; attacks and ultimate not yet played by eye. Owner check: the pose and the hand.
- [ ] Kahrok: hunter stance, club combo, Returning Tomahawk flies out and back, Hunter's Net wraps the legs in rope (not crystal), Spear Throw, Heavy Club, Hunter's Might, Call of the Ancients bison stampede (TD-347). Dr. Puncture taps never knock back and paralyse 30% for 1.5 s; heavy poke hits hard. Stacey's bat has nails. Automated: `kahrok` rows in roster, loadout, balance suites, `puncture-taps.test.ts`, `leg-net.test.ts`. Browser: idle, tomahawk, net and club checked by eye; spear, Hunter's Might and the stampede were not seen. Owner check: the stampede and finisher.
- [ ] Kahrok weapons and bison (TD-348): tomahawk, spear and net are visible in hand during the cast and in flight; club only in Whirling Club; the bison is a distinct bison (hump, mane, horns, red paint), prepares before charging, keeps charging through hits for 12 s, 400 HP. Automated: `ancient-bison.test.ts`. Dr. Puncture: syringe visible in Dead Arm.
- [ ] Acupuncture Side Dodge (TD-349): Kahrok slides round the flank and strikes only if it connects; walls block him. Admin Game Config > Fighter pool removes a fighter from the select screens but not the admin. Automated: `acupuncture-step.test.ts`, `fighter-pool.test.ts`.
- [ ] Sharp Boomerang and contact reach (TD-350): a clean throw comes back to the hand and is ready 1 s later; a hit, block or interception means no return; the tomahawk is held, its four swings differ and bleed; Puncture and Kahrok only hit on contact; no shoulder rings. Automated: `sharp-boomerang.test.ts`, `kahrok-weapons.test.ts`, `touch-reach.test.ts`.
- [ ] Teams and Spectate (TD-352): 2 vs 2 can be watched; 4 vs 4 and 2 vs 2 keep Spectate and every fighter after a fight and a reload; Tag Team picks any three and keeps its opponents until New opponents. Automated: `setup-memory.test.ts`, `setup-persistence.spec.ts`.
- [ ] Combat fixes (TD-353): dodge follows stick or keys (back-step with none); Whirling Club and the finger flurry run in and connect; the spear swings over the top and follows through; weapons have fine outlines; Kahrok's hand rests on his knee on select; shots pass over the fallen lamp post. Automated: `directional-dodge`, `flurry-footwork`, `spear-smash`, `weapon-outline`, `shots-over-fallen`. Owner check: dodge on a real phone; lamp post in Zombie Survival.
- [ ] Ancient Bison (TD-354): solid from every heading; jumps barrels, crates and chairs with its legs tucked; goes round walls, cars and pillars without grinding against them. Automated: `bison-volume.test.ts`, `ancient-bison.test.ts`, `bison-route.test.ts`, `shots-over-fallen.test.ts`.
- [ ] Tournament scoreboard (TD-355): Participants shows wins, losses, rank and progress right after each match; Admin Game modes > Rules has a LOCAL reset (this device) and a PUBLIC reset (after publishing), each saying which. Automated: `tournament-scoreboard.test.ts`, `tournament-records.spec.ts`.
- [ ] Admin fighter page (TD-356): Edit fighter opens the fighter's own page; switching sections keeps the fighter and typed values; Save persists after a reload; Back to the list returns; desktop and phone. Automated: `admin-fighter-page.spec.ts`, `fighter-settings.spec.ts`.
- [ ] Kahrok grip and roster cards (owner 22/12/2026): tomahawk upright in the fist at rest, walking and swinging, facing both ways; no large pale feathers on the chest; coloured card backdrops; Necro, Stacey, Kahrok and Dr. Puncture sized like the rest on desktop and phone. Automated: `tomahawk-grip.test.ts`.
- [ ] Kahrok select pose and belt (owner 22/12/2026): blade clear of the face on the large figure and the roster card; near knee on the ground, far leg bent in front; twisted rope belt with knot and tails, fringed hide flaps.
- [ ] Kahrok spear throw (owner 22/12/2026, four poses): aim, wind-up, overhead release, follow-through with an empty hand, facing both ways; the spear flies point-first in every direction; headband and whole tomahawk on the roster card. Automated: `spear-throw.test.ts`, `iso-angle.test.ts`.
- [ ] Call of the Ancients (owner 22/12/2026): horn raised to the lips and blown with its sound; bison unseen outside the map, fading in as it crosses the edge, never from the floor; no pop or jump; paws then charges as before; both facings; two-player online. Automated: `bison-arrival.test.ts`, `online-bison.test.ts`.
- [ ] Team-fight camera (owner 22/12/2026): in 2v2 and 4v4 taps and heavy attacks do not shake; ultimates and wall breaks shake gently without stacking; hit sparks and recoil unchanged; 1v1 unchanged. Automated: `calm-shake.test.ts`.
- [ ] Goliath and Bohemeth (owner 22/12/2026): the barrage's final uppercut happens at its set end and grows only with landed punches; payback adds all damage taken; Awakening tops out at +50% damage. Automated: `goliath.test.ts`, `berserk.test.ts`, `bohemeth.test.ts`.
- [ ] Zombie Survival (owner 22/12/2026): zombies appear off-screen but near, move at once, never time out; on Expert they resist stun, push and repeat knockdown but can still be floored. Automated: `zombie-survival.test.ts`, `steady.test.ts`.
- [ ] Dr. Puncture (owner 22/12/2026): needle paralysis adds up; Dead Arm counts only hits that land, slows lastingly and the third removes one regular ability with a message; Nerve Lock stops tap and heavy for 8 s only; check all three online. Automated: `puncture-needles.test.ts`.
- [ ] X-Ray Precision (owner 22/12/2026): skeleton and lit point show on every opponent; only taps from the lit side hit harder; it ends after 10 s, at a KO and on a new round; readable on phone and online. Automated: `puncture-xray.test.ts`.
- [ ] Kenshiro (owner 22/12/2026): sheathed at rest and walking, both facings; One Cut charges 1 s, cannot be re-pressed, one hit, no pass-through, resheathes; heavy unchanged. Automated: `one-cut.test.ts`.
- [ ] Chain Cage (owner 22/12/2026): 1v1, 2v2 and 4v4 on desktop and a real phone; nobody leaves the cage; fence never hides the fight; playable online. Automated: `chain-cage.test.ts`, `online-countdown.test.ts`.
- [ ] Ancient Bison coat (owner 22/12/2026): fur, horns and hooves read well pawing and charging, facing both ways, and stay smooth on a real phone. Automated: `bison-volume.test.ts`.
- [ ] Dr. Puncture agile kit and Hunter's Net (owner 22/12/2026): dashes look fluid, Adrenaline Point feels faster, netted fighters can use abilities but not walk, jump, guard or attack; solo and online. Automated: `puncture-agile.test.ts`, `puncture-needles.test.ts`, `hunters-net.test.ts`.
- [ ] Ancient Bison on the floor (owner 23/12/2026): in the Chain Cage and the Colosseum it arrives, charges and turns with its hooves on the floor, never on a wall or fence; both facings, online. Automated: `bison-arrival.test.ts`.
- [ ] Chain Cage venue (owner 23/12/2026): crowd moves out of step and erupts at big hits; upper floor and boss room read well; no blank area on phone, tablet, desktop or ultrawide; smooth on a real phone. Automated: `cage-crowd.test.ts`.
- [ ] Adrenaline Point damage (owner 23/12/2026): while it runs tap attacks use 40 and heavy attacks 130 as base damage, casting again does not stack, and ordinary damage returns when it ends; online. Automated: `puncture-agile.test.ts`.
- [ ] Hunter's Net drawing (owner 23/12/2026): the net drapes the whole body and follows it through every pose and facing, readable on a phone. Automated: `body-net.test.ts`, `leg-net.test.ts`.
- [ ] Countdown circles (owner 23/12/2026): they start fading on the FIGHT call with no freeze, on a real phone and desktop, solo and online. Automated: `fight-start.test.ts`.
- [ ] Bison, camera, needles (owner 23/12/2026): the bison leaps cars (side and end on) without floating or clipping, smashes crates and vases without slowing, turns from furniture; Needle Fan reads as needles; the camera feels close enough in every arena on a real phone without losing the opponent; a fighter behind a car does not look inside it. Automated: `bison-objects.test.ts`, `needle-fan.test.ts`, `solid-fade.test.ts`, `chain-cage.test.ts`.
- [ ] Desktop fullscreen setting (owner 23/12/2026): Enabled behaves as before; Disabled keeps every screen in the window, proportionally scaled, clickable, with no scrolling, through window resizes and screen changes; phones unchanged. Automated: `desktop-window.test.ts`.
- [ ] Stat bars (owner 23/12/2026): on the selection and details screens no stat reads 100 and no bar is full; Dr. Puncture feels only slightly faster than Shroud. Automated: `stat-bars.test.ts`.
- [ ] Phone heat (owner 23/12/2026): on a real phone play 4 vs 4 and a Boss Battle for 5 minutes and compare warmth and smoothness with before; on Ruined City and Office watch the screen edges for objects appearing late. Automated: `view-culler.test.ts`, `render-cap.test.ts`.
- [ ] Knock down a fighter who is carrying an object: it lands beside them, not inside anyone. Automated: `solid-penetration.test.ts`.
- [ ] Dr. Pulse (owner 23/12/2026): the name shows everywhere; Needle Fan is on button 3, Nerve Lock can be swapped in.
- [ ] Countdown on a slow phone (TD-373): 3, 2, 1, FIGHT about a second apart, none skipped.

## Dr. Pulse: Adrenaline Point, paralysis and slows (TD-377, TD-378)

- [ ] Adrenaline Point is on an ordinary button, costs stamina and lasts a short while
- [ ] Tap attacks paralyse only now and then
- [ ] Each syringe jab raises the SLOWED figure by one step

## Fighter stats out of 100 (TD-379)

- [ ] Select screen, fighter details and admin note: every stat from 10 to 90, bars out of 100

## Illusion Surgery, arena-wide (TD-381)

- [ ] Casts from anywhere; about ten of him around the arena, standing, walking, running and charging; gone after 8 seconds
- [ ] As the opponent: all look alike, none hurts you; hitting a fake fades it and stuns you for a second; another appears
- [ ] Fakes get out of the way of a beam and of thrown shots, and do not get stuck on furniture in any arena
- [ ] As Dr. Pulse: fakes are faint, the button reads SWAP and trades places
- [ ] Hitting the real one: he fades from your sight and neither can hit the other until it ends
- [ ] On a phone: smooth with all of them out
- [ ] Two real devices online: same positions on both, same 8 seconds

## Floor effects in the right place

- [ ] Bison, ink bull, Geargrind sentries, bat swarm: shadow or ring lies under the thing itself


## Riftwalker (TD-383)
- [ ] (TD-384) Same size as Brock; ready, relaxed, walk, back-step, run, dodge, hit, knockdown, get-up, victory and defeat look his own
- [ ] (TD-384) Jab, backhand, cross, spinning kick; moving in gives thrust kick and uppercut; jump kick comes down
- [ ] (TD-384) Heavy punches through a portal from a distance; stepping off the ring avoids it
- [ ] (TD-384) Onslaught: each blow's arm or leg goes into a portal beside him as it comes out at the target

- [ ] Looks like the reference sheet on the select screen and in a fight; every ability animates differently
- [ ] Infinite Drop: stand on the ring to be caught, four falls, then let go; step off the ring to avoid it
- [ ] Dimensional Return: Place, walk away, Use; portal closes by itself after its time; cooldown starts only then
- [ ] Reverse Dimension: backs into the doorway, punches from behind; moving after he vanishes avoids it
- [ ] Dimensional Kick: a hit sends the target out of the second portal; a miss does nothing
- [ ] Dimensional Reflect (swap it in): fireballs, spears, boomerangs and beams go in and come back after 2 s (TD-459)
- [ ] Onslaught: refused up close; each blow can be stepped away from; knocking him down stops it; slam shakes the screen
- [ ] On a phone: smooth, including in 4 v 4
- [ ] Two real devices online: same portals at the same moment

## Countdown, music, gallery, grabs (TD-385 to TD-387)
- [ ] 3, 2, 1 and FIGHT heard once each, in step, on a phone and a computer; no stutter when the start circles fade
- [ ] Every arena plays music; leaving the match stops it
- [ ] Gallery: import, listen, view, use for a slot, download; still there after a refresh
- [ ] Gutrot, Behemoth and Titan grabs: no sliding or snapping afterwards; Chronos rewinds out; also with two devices online
- [ ] Nocturne Cage: walk out for one blow, then safe
- [ ] No Cooldowns (admin): ultimate ready at once; hidden online, in tournaments and for players

## Kenshiro saya and walk (TD-388)
- [ ] The scabbard is on his hip at rest, walking, running, jumping, dodging, in every attack and the ultimate, facing both ways
- [ ] The sword visibly comes out of it and goes back in
- [ ] The walk looks calm: no sliding feet or bouncing

## Bison curved charge, Nocturne Cage revert (TD-389)

- [x] The path is fixed and drawn before the run; a sidestep or jump avoids it; after a miss it slows, turns and winds up again (`bison-curve.test.ts`).
- [x] Warning arrows seen in a desktop browser.
- [ ] Owner: play against it on a phone; is it dodgeable but still threatening?

## Riftwalker: Infinite Drop and Rift Emergence (TD-390)

- [x] Eight loops, each faster, then the slam; also against Gutrot, Behemoth and Titan (`riftwalker.test.ts`).
- [x] Nothing from eight different fighters reaches him inside the portal; he can be hurt once out (`rift-emergence.test.ts`).
- [x] Exit steerable for the whole 2.5 s, beside heavy furniture, through weak furniture, on the floor.
- [ ] Owner: phone play — is the exit easy to steer with the joystick, and is it fair to play against?
- [ ] Owner: two devices online — the opponent must not see the exit.

## Riftwalker's gateways (TD-391)

- [x] Arms crossed, sinks without jumping; exit starts faint, rises and turns solid; no jump to the landing spot (`rift-emergence.test.ts`).
- [x] Entrance sealing and exit seen in a desktop browser.
- [ ] Owner: watch it at full speed on a phone; does it look fluid and keep the frame rate?

## Tribal Spear Warriors (TD-392) and Riftwalker's pose (TD-393)

- [x] Two different warriors beside him, separate approach, light blows, no flinch or knockdown, occasional shove, twelve seconds, gone at once on his knockout (`tribal-warriors.test.ts`).
- [x] Warriors and the select pose seen in a desktop browser.
- [ ] Owner: play it on a phone and in 2v2 and 4v4; is the damage fair and the spear poke clear?
- [ ] Owner: do the four new sounds fit?

## Riftwalker AI (TD-394)

- [x] Kick on a rush, behind-punch on a recovery, mirror only for shots, safe returns, ultimate only on a pinned foe, no casts while busy, escape from a crowd, variety, memory, difficulty (`portal-brain.test.ts`).
- [x] Real fights on every difficulty and 2 vs 2 (`riftwalker-ai.test.ts`).
- [ ] Owner: fight him on Expert and Easy; does he feel clever rather than random?

## Hit Me If You Dare counts hits (24/12/2026)

- [x] Three hits taken give +30 per blow; none gives nothing (`goliath.test.ts`).
- [ ] Owner: is 10 per hit with no limit about right?

## Ultimate against a fallen fighter (TD-395)

- [x] Held down, not dodgeable, rises afterwards; every damaging ultimate connects (`ult-knockdown.test.ts`).
- [ ] Owner: play it; is the longer time on the floor acceptable?

## Spear warrior nudge and admin signposts (TD-396)

- [x] A nudge moves a still target under 1 m; ability and minion pages name the knockback and link to each other (`tribal-warriors.test.ts`, `spear-knockback.test.ts`).
- [ ] Owner: is the short nudge the right strength?

## Local Saves Only (TD-397)

- [x] Held changes leave Review Changes and publishing, survive reload, search and filter, restore (`local-only.test.ts`, `admin-local-saves.spec.ts`).
- [ ] Owner: one live Publish to GitHub with something held, then check it is not in the published file.

## Infinite Drop against several opponents

- [x] Two on the portal both loop and are slammed; a late arrival joins; the ally is left (`riftwalker.test.ts`).
- [ ] Owner: 2 vs 2 or 4 vs 4, look at several bodies falling together.

## Rawa knockdown, furniture depth, spears, ranks and the Admin name (TD-398)

- [x] A knockdown cancels each Rawa attack; no later damage or movement (`knockdown-interrupts-ability.test.ts`).
- [x] In front of and behind loose and fixed Colosseum pieces (`furniture-depth.test.ts`, screenshots).
- [x] Spears point forward in both directions while fighting (screenshots).
- [x] No two participants share a rank; the admin username is shown and sent as Admin (unit tests).
- [ ] Owner: walk around furniture on a phone; look at the participants board after a tournament.

## Tournament size and admin line-up (TD-399)

- [x] No size choice; Admin ticks 16 (own fighter locked), Start stays off until the field is full (`tournament.spec.ts`).
- [ ] Owner: tick a line-up on your phone and start it.

## AI reading the opponent (TD-400)
- [ ] Expert sometimes steps in and out to draw a move, and not the same way twice running (unit: `combat-reading.test.ts`)
- [ ] An AI backing up to a wall or desk slides along it; long retreats end in a fight (unit)
- [ ] Human play-test: Expert punishes a wasted ultimate and feels beatable
- [ ] 4v4 and tournament frame rate on a real phone

## Blue Inferno burst (TD-401)
- [ ] Turning blue knocks back and burns a close enemy, not a far one (unit: `blue-inferno.test.ts`)
- [ ] While blue, Flame Detonation and Fire Beam reach visibly a little wider
- [ ] Human play-test: the burst and the lost speed feel right

## AI against Geargrind (TD-402)
- [ ] Charged cannon: a near AI breaks the charge, a far one gets behind cover (scene: `ai-vs-geargrind.test.ts`)
- [ ] Pylons are destroyed by the AI and a locked laser is avoided (scene)
- [ ] Human play-test on Normal, Hard and Expert, including 4v4

## Grand Illusion and Dr. Pulse (TD-403, TD-404)
- [ ] Grand Illusion: copies attack from several sides, a tapped copy vanishes, stepping clear avoids blows, the reveal launches (scene: `magix.test.ts`)
- [ ] Nerve Lock locks for 10 s without renewal; Dead Arm +40% once; a missed Nerve Lock leaves him open (scene: `puncture-needles.test.ts`)
- [ ] Curved dashes strike (scene: `puncture-agile.test.ts`)
- [ ] Human play-test of both against the roster on desktop, a real phone, each AI difficulty and two players online

## Mimic (TD-406, TD-410)
- [ ] The old man is weak on purpose; each animal has its own health, 15 s, attacks and three abilities; losing its health or its time gives the old man back with his own (`mimic.test.ts`)
- [ ] Ability cooldowns are shared between the animals and kept apart from his own; a transformation starts its own 30 s when used and leaves the other transformations ready (`mimic.test.ts`, `online-mimic.test.ts`)
- [ ] Each animal stands, walks, runs, taps, strikes, lands and is knocked down in its own way (`beasts.test.ts`, browser)
- [ ] The animals look like the bison's kin from every heading; the crocodile's mouth is shut at rest and opens to bite (`beasts.test.ts`, browser)
- [ ] Expert Kahrok blows the horn over a downed, distant or recovering foe, not beside a free one; in 2 vs 2 he minds both enemies (`move-timing.test.ts`, `ability-timing.test.ts`)
- [ ] Stolen Persona copies the foe, deals 90%, shields 20%, ends at 12 s or a knockdown, and never changes the foe (`mimic.test.ts`, `online-mimic.test.ts`)
- [ ] Human play-test: feel, balance, each AI difficulty, a real phone, two players online

## Puncture Point and the Magix crowd (TD-407)
- [ ] A landed injection locks all abilities and the ultimate for 12 s; a dodged one does nothing (`puncture-point.test.ts`, `online-puncture-point.test.ts`)
- [ ] Magix's copies walk and run in; a struck copy staggers and fades (`magix-illusion.test.ts`)

## Sorcerer (TD-405)
- [ ] Arcane Bolt staggers and never floors; a foe rising from Cataclysm stays up (`sorcerer.test.ts`); online get-ups do not flicker (`combatant.test.ts`)
- [ ] Each spell hits across the room; hands are weak; a hit breaks Cataclysm and the ultimate; a second press releases Cataclysm early (scene: `sorcerer.test.ts`)
- [ ] The second press travels online (`online-sorcerer.test.ts`)
- [ ] Human play-test: feel and balance against the roster, each AI difficulty, a real phone, two players online

## 3D fighters (TD-411)

- [ ] Ink Monster: horns, open toothed jaw, white eyes, whiskers, spines, claws, tail and ink; Kurojin's white band and ribbons (TD-412).
- [ ] Mimic looks ahead, hunched and a little smaller than the others, in fights and in his portrait; Kamaw appears nowhere (TD-412).
- [x] Fists and head land exactly on the original points and no joint comes apart, for every fighter in idle, walk, run, every strike and every ability (`figure3d.test.ts`)
- [x] The head is level in every pose (`figure3d.test.ts`)
- [x] Every body style has a baked model on the game's own bones, or is listed as flat (`figure3d.test.ts`)
- [x] Kahrok: tomahawk in hand in idle, movement, all strikes, Spear Warriors; boomerang, net, spear, club and horn only during their own ability (side-by-side sheets, 25/12/2026)
- [x] Magix's rabbit hops on four legs in a real fight (browser, 25/12/2026)
- [ ] Frame rate on a real phone in 4v4 (owner check)

## Held items in 3D and portraits (TD-415)
- [x] Every item viewed in the hand (browser contact sheets, 25/12/2026)
- [x] Items lie on the lines of the flat drawings (`held-items.test.ts`)
- [x] All portraits viewed large and at card size; Dr. Pulse's two fingers readable (browser, 25/12/2026)
- [ ] A real phone: weapons in a 4v4, portraits on the select screen (owner check)

## The Sorcerer's spells (TD-414)
- [x] Each of the six spells viewed alone and in a fight: cast, shot, burst, floor mark (browser: Chain Cage, office, Colosseum, 25/12/2026)
- [x] Shots, burst and mark numbers stay capped and clear themselves (`spell-vfx.test.ts`)
- [x] Selection screen: both hands glow, face stays dark (browser, 25/12/2026)
- [x] Eight Sorcerers in a 4v4: same script time per frame as before (25/12/2026)
- [ ] Two real players online, and a real phone (owner check)

## Arena light (TD-418)

- [x] Tokyo Streets: dark fighters are easy to see on the road.
- [x] Each arena has its own light colour and floor texture.
- [x] Chain Cage: spectators are rounded and lit, cheer, and stay behind the fence.
- [x] House: the master bedroom's corner is joined with fighters in the living room.
- [ ] Real phone: frame rate and brightness.

## Animals (TD-417)

- [x] Gorilla on all fours when moving; punches with either fist and smashes down on two feet; fists stop above the floor.
- [x] Bear and panther: taps rake with either paw, heavy with both.
- [x] Trading blows with an animal never starts a clash; the old man can still clash.
- [x] Death Roll: the opponent is in the jaws, turns with the crocodile and is thrown down.
- [x] Bison: knees, hocks, hooves, jaw and beard from every side, running and pawing.
- [x] Sweet Kiss: lower pompom behind the waist.
- [ ] Online with two people; real phone.

## Painted light (TD-416)
- [x] Shade keeps its colour, greys stay grey, floor light stays inside the walls (`painted-light.test.ts`)
- [x] Fighters stand out in the Ruined City and the Colosseum; abilities glow without hiding fighters (browser, 25/12/2026)
- [x] Necro's, Shroud's and the Sorcerer's hoods are low, differ and are empty, in 3D and flat (browser, 25/12/2026)
- [x] No mask on Shroud in portrait, fight, icons or menu picture (browser, 25/12/2026)
- [x] Prismor's portrait shows no weapon; Stacey's face is clear (browser, 25/12/2026)
- [ ] Look and frame rate on a real phone (owner check)

## Graphic Black look (TD-413; palette and shadows replaced by TD-416)
- [x] Every fighter's portrait has its own pose, framed on the head (all portraits viewed, 25/12/2026)
- [x] Office, House, Tokyo Streets and Ruined City keep fighters readable (browser, 25/12/2026)
- [x] Strokes and scuffs come from the piece's own measurements, so they are the same every time (`painted-light.test.ts`)
- [x] Mimic's neck, Vesper's collar, the Ink Monster's eyes, tail and stance (browser, 25/12/2026)
- [ ] Frame rate with the paper pass on a real phone (owner check)

## Gorilla and bear, Fatal Stitch, pickers (TD-422)
- [x] Feet stay on the floor, one arm swings and is in front as the blow lands, the heavy throws more of the body (`beasts.test.ts`)
- [x] Gorilla tap and heavy, bear heavy landing in a real fight (browser, 25/12/2026)
- [x] Fatal Stitch with a wall, corner or pillar behind the target (`magix.test.ts`)
- [x] Every picker card is full size and gets its picture while open (`open-zone-change-opponent.spec.ts`; browser, phone size, 25/12/2026)

## Running, hovering, grips, skeletons (TD-421)
- [x] Planted feet never slide, legs extend and fold, both legs alike, floating fighters never step (`natural-walk.test.ts`)
- [x] A hilt crosses the fist and stays clear of the face (`weapon-grip.test.ts`)
- [x] Every body style has a 3D model (`figure3d.test.ts`)
- [x] Titan and Psion moving in a real fight (browser, 25/12/2026)
- [ ] Running and skeletons on a real phone (owner check)

## Solid animals, select-screen routines (TD-419, TD-420)
- [x] Every fighter's animals have a model; the bison's joints stay sound at every speed and heading (`animal-models.test.ts`)
- [x] Every routine loops without a jump and is its own (`select-stances.test.ts`)
- [x] Gorilla, bear, panther, Death Roll and bison in a real fight (browser, 25/12/2026)
- [x] Select screen, desktop and phone size (browser, 25/12/2026)
- [ ] Frame rate and first drawing of the strips on a real phone (owner check)

## Heat and lag on phones (TD-423, 25/12/2026)

- [x] Every body keeps its size, fists and fire in the light version. Automated: `thin-body`.
- [x] Nothing that moves, breaks or fights is part of the painted scenery. Automated: `painted-scenery`.
- [x] Sharpness steps down only when it helps and comes back. Automated: `sharpness-governor`.
- [x] Colosseum, House, Tokyo Streets, Ruined City, Chain Cage and Tutorial Zone look the same painted and drawn live (side by side in the browser).
- [ ] Owner, on the phone: play several fights in a row; the phone stays cooler and the fight smooth.

## Reactions by style and Reson's Shatterwave (TD-427, TD-428, 25/12/2026)
- [x] Guards differ by style; every rise starts lying and ends standing, with no jump between frames (unit tests).
- [x] Daze, knockdown and getting up seen in a fight for Titan, Necro, Kenshiro, Quarrion, Rawa and Stacey.
- [ ] Blocking and the new back-steps seen in a fight for every style.
- [x] Shatterwave: three waves, 95 / 95 / 150, side and range limits, walls, and a stop holds back the rest (unit tests); seen landing in a fight.
- [ ] Shatterwave seen in an online match between two players.

## Effects drawn like the fighters (TD-426, 25/12/2026)

- [x] Every material draws its own shapes; a wall of fire stays inside its blast radius. Automated: `element-fx`.
- [x] Aquaris: orb is clear water, the beam has no orb and no black outline, wave, pillar, vortex and ride read as water.
- [x] Every other fighter's four main abilities and ultimate seen in a fight (stills).
- [ ] Every fifth ability seen in a fight.
- [ ] Real phone: heat and frame rate with the new effects.

## Textures on the 2D stickmen (TD-425, 25/12/2026)

- [x] Side by side at High and Low lighting: Mimic, both skeletons, Shroud, Kahrok, Necro, Sorcerer, Inferno. Same hoods, ribs and textures in both.
- [x] The old man's outline is thinner and his head bigger; his beard still hangs from it.

## Stickmen as flat 2D art (TD-424, 25/12/2026)

- [x] Flat fills keep every detail in another colour; fire keeps its fade; animals are left alone. Automated: `flat-colours`.
- [x] 24 fighters seen side by side with the old drawings; seen in a fight at phone size, on the selection screen and in the portraits.

## Select-screen arms (TD-429, 25/12/2026)

- [x] No fighter folds a raised back arm the wrong way or whips a forearm round (unit test over every playable fighter).
- [x] Loops of the thirteen changed fighters seen as stills in a browser.
- [ ] Playback smooth on a real phone.

## Body-driven animation, Gear Grind, water, Prismor (TD-430 to TD-433, 25/12/2026)

- [x] Unit tests: weapon grip and wrists, growing crystals, arm aim, wet floor, the armour body.
- [x] Prismor's sword combo, longsword, hammer, armour, slide and Groundstrike seen in a real fight in a browser.
- [x] Gear Grind's rocket arm and cannon seen facing left and right.
- [ ] Smoothness on a real phone.

## Instant select screens, lighter fights, drawn animals and ink (TD-434 to TD-437)

- [x] Shipped fighter and arena pictures match the game's data (unit tests).
- [x] Select screen timed on desktop and phone sizes in a browser: no long tasks, nothing blank.
- [x] Each animal, the bison, the serpent and the bull seen in a real fight in a browser.
- [x] A hit ruins the painting; finishing it brings the monster (integration test).
- [ ] Frame rate and heat on a real phone.

## Steady picture, dummy, labels, Customize Abilities, ink thorns (TD-438)
- [x] No empty frame when the picture's sharpness changes (`open-zone-customize.spec.ts`).
- [x] The dummy reaches the player in four arenas, hops a low piece and walks round a tall one (`dummy-obstacles.test.ts`).
- [x] Names and health numbers do not meet at four window sizes, in 1 against 1 and 4 against 4.
- [x] Abilities chosen on fighter select and again in the fight; health kept.
- [x] Far thorns behind the fighters, near ones in front (seen in a browser).
- [ ] Real phone. Two real players online.
- [x] 4 against 4: your own bar only, none when spectating, all eight fighters in the side strips (`four-v-four.spec.ts`, `online-4v4.test.ts`).

### Effects list, Gear Grind's look, lost graphics (TD-440 to TD-442, 26/12/2026)
- [x] Effects list at 805×360, 667×375 and 1280×720 in 1 vs 1, 2 vs 2 and 4 vs 4: clear of every control (browser)
- [x] Hammer arms, pylons, warning line, laser and floor scar viewed up close (browser)
- [x] Graphics context lost and restored in a fight: the floor is painted again (browser)
- [ ] A long fight on a real phone: no black screen, no heat (owner)
- [ ] Effects list in an online match between two people (owner)

### Clash condition, bison, Crystal Wall, rabbit (TD-443 to TD-445, 26/12/2026)
- [x] Clash HUD at 805×360, 667×375 and 1280×720: both sides' condition and what it costs you (browser)
- [x] Worst shape against a healthy fighter still wins some clashes; equal shape is even (automated)
- [x] Bison in the Colosseum: on the floor, clear of ruins, lands every leap (automated)
- [x] Every playable fighter's abilities against Prismor behind his wall (automated); no gaps seen (browser)
- [x] Rabbit bowled over onto its back (browser)
- [ ] The same in an online match between two people (owner)

## TD-447 and TD-448 (26/12/2026)

- [x] Infinite Drop on a knocked-down opponent: portal under the middle of the body, head and feet inside it (both ways of falling).
- [x] Settings → Main Menu from the tournament draw, a multiplayer room (guest and host), Hide and Seek and the finished tutorial.
- [ ] The same on a real phone.
## TD-449 (26/12/2026)

- [x] Each animal's strength and weakness holds only on its condition; the bear mends when left alone.
- [x] Both names on the effects list; form time shown correctly.
- [ ] Owner play test of the numbers (balance).
## TD-450 (26/12/2026)

- [x] The ink snake fades where it wrapped its foe; no part of it goes back to where it was painted.

## TD-451 (26/12/2026)

- [ ] Shatterwave: waves leave Reson's mouth; with an opponent touching him it still hits; grabbing, stunning or flooring him mid-cast does not stop it.

## TD-452 (26/12/2026)

- [ ] No animal regains health by itself. Gorilla is slow and its leap is a slow arc. Panther cuts and bite bleed. Eagle is hard to catch. Crocodile and bear hit hard; the bear's charge reaches far.

## TD-453 (26/12/2026)

- [ ] Gorilla lifts a crate from the floor to over its head, walks with it and throws it; its punch and slam read as heavy.
- [ ] Panther heavy is a pounce; Rending Claws alternates paws smoothly; the eagle beats its wings while standing.
- [ ] Mimic as himself cannot lift a crate; turning back from the gorilla or a copy drops the object.
- [ ] Select screen: Gutrot's hands stay clear of his belly; Gutrot, Titan, Gear Grind and Goliath each move differently.

## TD-454 (26/12/2026): Soul Tether symbol

- [x] Symbol charges with a closing arc under the opponent, then follows it once linked (browser screenshot)
- [x] 1 s inside links; leaving early never links, even on stepping back (necro.test.ts)
- [x] 80% reflected from any source; reflected damage is never reflected again (necro.test.ts)
- [ ] Owner play test: radius and timing feel; online match with two devices

## Hexon (TD-455) and the wider select picture (TD-456)
- [x] Every ability, the four reaper swings, KO release and the online copy (`wraithwitch.test.ts`)
- [ ] Chains, seals, marks and blades look right in a fight (browser)
- [ ] Two real players online see the same chains
- [ ] Win rates against the roster
- [ ] The select screen shows every fighter at its old size, centred, with nothing cut off at the sides (browser, desktop and phone)

## TD-455 additions and TD-457 (26/12/2026)
- [x] Soul Snatcher pulls the lighter fighter, his kick ends it (integration test).
- [x] Hexon's chains, seals, marks and blades, and Necro's Soul Tether, looked at in the browser.
- [x] A 32-fighter draw scrolls to the last pair with the wheel at 1056×498 and with a finger on a phone (`tournament-32-scroll.spec.ts`).
- [ ] Hexon and Soul Tether between two real devices.

## TD-458 (26/12/2026)

- [x] Sky Dive's path: diagonal climb, steep accelerating stoop, one hit, lands on the spot (`aerion.test.ts`; seen in a browser).
- [x] Every routine stays within reach, loops without a jump and never spins an arm (`select-stances.test.ts`); pistols spin whole turns and flash (`select-stances.test.ts`).
- [x] Seen in a browser: Gutrot, Titan, Kahrok, Necro, Stacey, Mimic, Brock, Vexoris, Prismor, DX07 and Kenshiro on the select screen; portraits of Gutrot and Kenshiro.
- [ ] Owner: check the new looks on a real phone.

## TD-459 (26/12/2026)

- [x] Dimensional Reflect: catches, holds, opens the second portal at 2 s, fires each shot back unchanged (`riftwalker.test.ts`); seen in a browser with shots, bullets, fire and water beams, from four directions
- [x] 4 against 4: shots shared among enemies, an ally's shots not caught; online screen follows the server's list (`riftwalker.test.ts`)
- [ ] Two real devices online; a real phone

## TD-460 (26/12/2026)

- [x] Riftwalker's portals: one look, drawn where they stand, the two Reflect portals apart at eight angles; seen in a browser
- [x] Ground Wall at four angles with a fighter on each side: each rock in front or behind correctly; seen in a browser
- [x] Seismic Spikes: three separate rocks, one blow per enemy, missed by leaving the ground; seen in a browser
- [x] 32 draw at 667x375 and 805x360: controls stay on top, auto-play glides to the next battle
- [ ] A real phone; two real devices online

## Zanei's kit, Hexon, Iron Pulse, the online switch (TD-468, TD-469)
- [x] A veil is black for its second and only then blurs; smoke is grey, never black (`gloom-veil.test.ts`, browser)
- [x] Only Zanei runs with his arms behind him (`own-run.test.ts`, browser)
- [x] Hexon's hood, plates and coat hold together standing, running, hit and down (browser)
- [x] Iron Pulse clears every debuff and refuses new ones until it ends; blows still hurt (`puncture-agile.test.ts`)
- [x] The 32 draw opens on the line-up screen (`tournament-32-scroll.spec.ts`)
- [x] Offline and back: two players fight online before and after (`site-switch-check.mjs`)
- [ ] The online switch on the live repository; a real phone in Shadow Execution; two real devices

## The monk becomes his Monkey King (TD-467)
- [x] Without the ultimate he walks, has 600 health and no bubble (`spiritualmonk.test.ts`)
- [x] With it the controls move the king and never the monk; the fourth button goes back, the ultimate button goes out again (`spiritualmonk.test.ts`, browser)
- [x] The bubble has 100 HP; when it breaks or the king falls both are gone and the meter starts from nothing (`spiritualmonk.test.ts`)
- [x] Palm and Sanctuary mend the king from the bubble; Sanctuary softens blows on it (`spiritualmonk.test.ts`)
- [x] The server says whom the player moves and what is left of the bubble (`online-spiritualmonk.test.ts`)
- [x] Buttons change picture with the body, desktop and phone size (browser)
- [ ] On a real phone; between two real devices

## Spiritual Monk (TD-461) and Gutrot's size (TD-462)
- [x] ~~One blow breaks the barrier and sends every spirit away~~ (superseded by TD-467)
- [x] The four staff abilities land; the send order is free; Sanctuary mends 15%; the palm drives back; spirits go when he falls
- [x] The server sends the spirits and clears them (`online-spiritualmonk.test.ts`)
- [x] Monkey King at rest, moving, guarding, chain, smash and all four abilities looked at in the browser
- [x] A small health bar for each spirit under the monk's own bars; his tiger strikes step from the rear leg (browser)
- [x] Gutrot's hands clear of his belly on the select screen, at rest and through his blows
- [ ] The monk between two real devices; on a real phone
- [x] Hands: fist, chop, palm, claw and weapon grips looked at close up for the whole roster; Goliath and the Training Dummy have none (browser)

## Zanei (TD-464), grips (TD-465), Raja Paya (TD-466)
- [x] Each of his nine abilities alone, five of them together, and the realm and veil in 2 vs 2 (`zanei.test.ts`)
- [x] Statue and feint react only to a strike; the feint never lands a blow (`zanei.test.ts`)
- [x] The server sends his shadows and the blindness, and clears them (`online-zanei.test.ts`)
- [x] Browser: every ability, and the view of a blinded opponent
- [x] Browser: Raja Paya from the first root to the last thorn
- [ ] Owner: a phone stays cool and steady in Shadow Realm
- [ ] Owner: two real devices online with Zanei

## Garden, House, balance, Gutrot (TD-470 to TD-474)
- [x] Both arenas: nothing overlaps, starts and rooms reachable, props inside the walls (`shaolin-garden.test.ts`, `house-fight.test.ts`)
- [x] House: every piece stands on its footprint (`home-furniture.test.ts`); walls fade only when they hide a fighter; the AI uses the doors
- [x] Browser: house at desktop and phone size, fighters before and behind sofa, island, stools, table and walls
- [x] Browser: Gutrot's idle, walk, blows and abilities; the infection from one stack to six
- [ ] Owner: a phone stays cool and steady in 4 vs 4 in the garden and the house
- [ ] Owner: the balance numbers with real players
