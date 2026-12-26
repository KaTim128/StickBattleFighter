/**
 * What each update changed (owner, 12/12/2026: a note at the top left of the main menu says what was updated, so it can be checked in the game). This file is the
 * permanent record: every update is its own entry with a unique `id`, newest first, and the menu lists them all (17/12/2026: it used to show only the first one, so
 * anything added before it was never seen). Add a new entry at the top for each update; never edit or replace an older entry (`updates.test.ts` checks the ids, the
 * order and that no entry repeats another). Plain player-facing sentences, no numbers that belong to the ability data (those are read from it).
 */
export interface UpdateNote {
  /** Stable and unique: what the menu remembers as seen. */
  readonly id: string;
  /** DD/MM/YYYY. */
  readonly date: string;
  readonly title: string;
  readonly items: readonly string[];
}

export const UPDATES: readonly UpdateNote[] = [
  {
    id: '2026-12-26-garden-house-balance',
    date: '26/12/2026',
    title: 'Two new places to fight, and a fairer roster',
    items: [
      'New arena: the Shaolin Training Garden. A wide stone courtyard below a temple, with a koi pond, a waterfall, bamboo, wooden dummies and mountains in the mist.',
      'The House is rebuilt from nothing as a modern home: a living room by the pool, an open kitchen, a dining table, a study, a bedroom and a bath, with a wide clear floor to fight on.',
      'The Spiritual Monk is now called Abbot Jin.',
      'Shroud is a killer who bleeds you: every cut costs health for as long as it is open, but he has less health himself. Hexon is the tough one of the two.',
      'The whole roster is balanced again. Titan, Goliath, Reson, Gutrot and Shroud are weaker; Kahrok, Quarrion, Magix, Rawa, Dr. Pulse, Kurojin, DX07, Psion and Abbot Jin are stronger.',
      'Gutrot is properly fat and rotten, and his belly swings when he walks. His infection now spreads over your body as veins, sores and bruises.',
    ],
  },
  {
    id: '2026-12-26-zanei-hexon-iron-pulse',
    date: '26/12/2026',
    title: 'Zanei rebuilt, Hexon refined, Iron Pulse',
    items: [
      'Zanei has a new set: Shadow Veil, Shadow Jutsu, Shadow Shuriken, Shadow Step Feint, Shadow Storm and his ultimate, Shadow Execution, which fills the arena with rolling smoke only he sees through.',
      "Hexon's armour and hood sit cleanly in every movement, his run has real arms and weight, and he shows off his chains on the select screen.",
      'Dr. Pulse: Adrenaline Point is now Iron Pulse. While it lasts no stun, slow, poison, wound, blindness, bond or ability lock can touch him, and any he already has are gone.',
      "The Monkey King's staff hits everything it reaches. The jade bubble and the Monkey King have less health, and computer opponents now go for the bubble.",
      "Stacey's ex-boyfriend is never the same fighter as her opponent. Riftwalker has his own way of running.",
    ],
  },
  {
    id: '2026-12-26-reson-points',
    date: '26/12/2026',
    title: 'Reson points at you',
    items: ['In his fighting stance Reson points two fingers of his front hand straight at his opponent.'],
  },
  {
    id: '2026-12-26-monkey-king-ultimate',
    date: '26/12/2026',
    title: 'Spiritual Monk: become the Monkey King',
    items: [
      'The Jade Monkey King is now his ultimate, and you play as him: his staff, his guard, his dodge and all four of his own abilities.',
      'Meanwhile the monk floats in a jade bubble and cannot move. Protect him: when enemies break the bubble or bring the Monkey King down, the ultimate is over.',
      "The Monkey King's fourth button takes you back to the monk, who can mend him with Jade Palm and Spiritual Sanctuary. The ultimate button takes you to the Monkey King again.",
      'Without his ultimate the monk walks and fights on his own feet, with less health than before.',
      'New ability, Jade Repulsion: a ring of force that throws back everyone round him. The Celestial Guardian is gone.',
    ],
  },
  {
    id: '2026-12-26-zanei',
    date: '26/12/2026',
    title: 'New fighter: Zanei, the shadow ninja',
    items: [
      'He turns into a stream of darkness and runs straight through you. For a moment you see almost nothing, then a blur that clears.',
      'He has eight abilities to choose from: a veil, clones, a statue in his place, a feint, spikes, an orb, a dark circle and two wandering tornadoes.',
      'Two of his figures are traps: strike the statue or the feint and you are the one who is blinded. The clones are real, and one blow cuts each of them down.',
      'His ultimate, Shadow Realm, darkens the whole arena for his opponents. They still see what is close to them, so a blow never comes out of nowhere.',
      'Fighters relax their hands until they punch or stand on guard, and hold every weapon properly in their fingers.',
      "Rawa's ultimate looks the part: roots arch out of a swamp and wind up your legs, then his sickle goes right round on its chain and thorns break out behind it.",
      "Kurojin's ink archers grip the bow, draw the string back to the cheek and let it go. Reson's palm faces forward.",
    ],
  },
  {
    id: '2026-12-26-fingers',
    date: '26/12/2026',
    title: 'Hands with fingers',
    items: [
      'Fighters have real hands: fists for punches, flat hands for chops, open palms for pushes, hooked claws, and fingers wrapped round every weapon.',
      'Goliath and the Training Dummy keep their plain hands.',
    ],
  },
  {
    id: '2026-12-26-spiritual-monk',
    date: '26/12/2026',
    title: 'New fighter: the Spiritual Monk',
    items: [
      'He floats in a glass barrier of jade and lets his spirits fight. One blow that breaks the barrier sends every spirit away, so go for him.',
      'His Jade Monkey King is quick and has a health bar of his own. His staff grows as he wishes: chained blows, a long reaching thrust, a somersault through you, a whirling sweep and a vault that ends in a slam.',
      'Press the same button again to send the Monkey King the way the monk faces.',
      'Jade Palm throws a giant hand out of the barrier and drives whoever it meets far back.',
      'A guardian with two shields takes blows for him, Spiritual Sanctuary mends his spirits, and his ultimate calls a giant with four sweeping blows.',
      'Gutrot is bigger, and his hands no longer sink into his belly.',
    ],
  },
  {
    id: '2026-12-26-seismic-spikes',
    date: '26/12/2026',
    title: 'Seismic Spikes, new portals and a better tournament draw',
    items: [
      "Brock's Seismic Fist is now Seismic Spikes: the ground cracks, then three tall rocks shoot up one after another round his target.",
      "The rocks of Brock's walls, ridges and pillars grow out of broken earth, and each one stands properly in front of or behind the fighters.",
      "All of Riftwalker's portals share one look: a dark blue whirlpool with a jagged, bright blue rim. The two portals of Dimensional Reflect never overlap.",
      "Reson's Shatterwave is back to its earlier version: he slams his gauntlets down, and he can be knocked over while he does it.",
      "Reson's forearms are straight, with a clean bend at the elbow.",
      "The skull on Necro's staff is smaller, has a short jaw and sits between the claws at the tip.",
      'In the tournament the buttons stay at the top while the draw scrolls under them, and the draw glides to the next battle by itself.',
    ],
  },
  {
    id: '2026-12-26-dimensional-reflect',
    date: '26/12/2026',
    title: "Riftwalker's Dimensional Reflect, rebuilt",
    items: [
      'He holds a huge portal open with his outstretched hand. Shots, thrown weapons and beams are sucked in and keep turning inside it.',
      'Two seconds later a second portal bursts open beside it and fires everything back, each shot looking and hitting as it did.',
      'The second portal picks its own targets, so in team fights the shots are shared among the opponents nearby.',
      'He has to stand and hold it: hit him out of it and both portals shut with everything inside.',
    ],
  },
  {
    id: '2026-12-26-select-screen-looks',
    date: '26/12/2026',
    title: 'Better select-screen animations and a stronger Sky Dive',
    items: [
      "Aerion's Sky Dive climbs diagonally toward the target, then drops straight down onto it. It is faster and hits harder.",
      'Gutrot moves like the walking dead, has a new portrait and is a little bigger.',
      'DX07 has a new gun routine and sunglasses that fit his face.',
      'Kenshiro has a calmer guard, a new helmet with his face showing under it, and his whole sword stays in the picture.',
      "The skeletons of Necro's ultimate rise further apart and fight for 20 seconds.",
      "Necro's staff carries a ghostly skull of purple light, and he holds the staff in front of it.",
      "Titan's double flex is back, Prismor has a new routine, Vexoris a new mask, and Mimic's stick stands on the floor.",
      'Loose lines on faces, arms and shoulders are gone from every fighter.',
    ],
  },
  {
    id: '2026-12-26-wraithwitch',
    date: '26/12/2026',
    title: 'New fighter: Hexon, the chain witch',
    items: [
      'A hooded brute in a black and gold battle coat. He brands you, hooks you with golden chains and settles it with his fists.',
      'His chains can drag you to him, bind you from under the floor or pull him to you. Twin chain blades replace his fists for a while.',
      'His ultimate opens a giant golden seal. Get out before the count ends, or be chained, lifted and slammed.',
      'The moving fighter on the select screen has a wider picture, so big moves are no longer cut off at the sides.',
    ],
  },
  {
    id: '2026-12-26-soul-tether-symbol',
    date: '26/12/2026',
    title: "Necro's Soul Tether is now a death symbol",
    items: [
      'Soul Tether opens a death symbol under the opponent. Stay inside it for 1 second and you are linked to Necro for 5 seconds; step out in time and nothing happens.',
      'While linked, 80% of all damage Necro takes is dealt to the opponent as well. The chain is gone.',
    ],
  },
  {
    id: '2026-12-26-infinite-drop-and-main-menu',
    date: '26/12/2026',
    title: 'Unique animals for Mimic, a bigger Infinite Drop and one Main Menu',
    items: [
      "Riftwalker's floor portal is bigger. On a knocked-down opponent it opens under the middle of the body, not the feet.",
      'Main Menu now lives in Settings only, and it works from the tournament draw and the multiplayer room.',
      "Each of Mimic's animals has a strength and a weakness of its own, listed under the health bars while it is that animal.",
      "Kurojin's ink snake fades away where it coiled instead of floating back to where it appeared.",
      "Reson's Shatterwave now comes out of his mouth, cannot be stopped once it starts and catches anyone right beside him.",
      'No animal heals itself. The gorilla is slow and strong, the panther bleeds, the eagle is hard to catch and the crocodile and bear hit hardest.',
      'The gorilla heaves what it holds up over its head and punches with its whole shoulder, the panther pounces for its heavy blow, Rending Claws flows paw over paw and the eagle beats its wings.',
      'Mimic as himself can no longer lift a crate, and whatever he holds as an animal or a copy drops when he turns back.',
      'Gutrot, Titan, Gear Grind and Goliath each have a new routine of their own on the select screen.',
    ],
  },
  {
    id: '2026-12-26-effects-list-and-geargrind',
    date: '26/12/2026',
    title: 'Every effect and its time, fairer clashes and a new look for Gear Grind',
    items: [
      'Every effect on you and your opponent is listed in small text under the health bars with the time it has left. The one that ends soonest is at the top, and ∞ means it stays.',
      '4 vs 4: every small health bar shows the exact health left. When you watch, the top bars show the two fighters with the least health on each team.',
      'Clashes depend on the shape you are in: low health, weakness and other debuffs make them harder, and a power buff makes them easier. The clash shows why and how much.',
      "Nothing gets through Prismor's Crystal Wall any more, from either side, and it has no gaps.",
      "Kahrok's bison stays on the open floor: no more standing on the wall, in the ruins or in the air.",
      "Magix's rabbit is bowled over backwards when it is knocked out.",
      "Gear Grind's laser pylons and lasers are redrawn.",
      'Overdrive Protocol uses two hammer arms built into his backpack, in his own metal.',
      'If a phone runs short of graphics memory in a fight, the arena is painted again and no longer stays black.',
    ],
  },
  {
    id: '2026-12-25-steady-picture-and-customize',
    date: '25/12/2026',
    title: 'No more black flicker, and Customize Abilities in Open Zone',
    items: [
      'The screen no longer flashes black during fights.',
      'Open Zone has a Customize Abilities button on fighter select and in the settings during a fight. Your choice is kept for each fighter.',
      'The training dummy walks round furniture, hops over low pieces and no longer gets stuck.',
      'Fighter names and health numbers no longer overlap, on any screen size.',
      'In 4 vs 4 only your own health bar is at the top. Everyone else is in the small bars at the sides, and spectating has no top bars.',
      "The thorns round the ink monster's circle are redrawn, and stand behind and in front of the fighters properly.",
    ],
  },
  {
    id: '2026-12-25-instant-select-and-ink',
    date: '25/12/2026',
    title: 'Instant select screens, drawn animals and a stronger Kurojin',
    items: [
      'Fighters, portraits and arena cards are on the screen the moment it opens. Changing fighter no longer freezes or shows an empty box.',
      'Fights do less work for every picture, and the game quietly lowers costly effects when a phone struggles to keep up.',
      "Mimic's animals, Kahrok's bison and Kurojin's ink creatures are drawn in the same style as the stickmen. Animals stagger, fall and faint like animals, and only the gorilla can pick up and throw things.",
      "Kurojin's Ink Serpent and Ink Bull are pure black and white, with blank white eyes.",
      'The Masterpiece pays off only if Kurojin finishes the painting before he is hit. His ink monster now moves, claws, slams and breathes ink out of its open mouth.',
      'Voltar and Chronos leave faded copies of themselves behind when they speed up.',
      'The floating block in the Colosseum stands on the ground.',
    ],
  },
  {
    id: '2026-12-25-prismor-and-gear-grind',
    date: '25/12/2026',
    title: 'Prismor reforged, and fighters who hit with their whole body',
    items: [
      'Prismor holds his crystal swords, longsword and hammer properly and swings them in full arcs. His armour is a complete suit of cut crystal.',
      'Crystal Slide and Groundstrike push sharp crystals up out of the floor, pointing the way he attacks.',
      "Gear Grind's long arm grows out of his own shoulder, and his cannon points at the opponent and follows them while it charges.",
      'Every fighter punches, kicks, casts, walks and runs with the hips, shoulders and arms working together.',
      'Puddles look like water.',
    ],
  },
  {
    id: '2026-12-25-select-arms',
    date: '25/12/2026',
    title: 'Smoother fighters on the select screen',
    items: [
      'Magix, Psion, Titan, Chronos, Geargrind and Goliath move their back arm naturally on the select screen. The same fault is fixed on seven other fighters.',
      'Every select-screen animation shows twice as many pictures a second.',
    ],
  },
  {
    id: '2026-12-25-sound-waves-and-reactions',
    date: '25/12/2026',
    title: 'Three great sound waves, and fighters who react their own way',
    items: [
      "Reson's ultimate, Shatterwave, now sends three huge sound waves one after another. Each hits hard, and the last one hits hardest and knocks down. It charges a little slower than before.",
      'Fighters block, dodge back, take a blow and get up in their own way: heavy fighters push up off one knee, martial artists kick up off the floor, spellcasters rise into the air.',
    ],
  },
  {
    id: '2026-12-25-clockwork-and-roots',
    date: '25/12/2026',
    title: 'More abilities redrawn',
    items: [
      'Chronos bends time with real clockwork: a clock on the floor, an hourglass over an aging enemy and a stopped clock under a frozen one.',
      "Rawa's ultimate sends thick thorny roots across the floor.",
      "Kahrok's net, Shroud's slashes and Geargrind's cannon shots have a new look, and so do smoke, poison and crystals.",
    ],
  },
  {
    id: '2026-12-25-drawn-effects',
    date: '25/12/2026',
    title: 'Abilities drawn like the stickmen',
    items: [
      'Fighters and portraits are drawn in flat paint with cut shadows and pen lines, with every detail kept.',
      'Fire, water, lightning, stone, crystal, smoke and poison are each drawn in their own way, in the same style as the fighters.',
      'Flames are thinner with sharp tips. Water is clear and flowing, and the Vortex is made of spinning ribbons.',
      'Nothing about damage, cooldowns or reach has changed.',
    ],
  },
  {
    id: '2026-12-25-drawn-stickmen',
    date: '25/12/2026',
    title: 'The stickmen are 2D again',
    items: [
      'Every stickman is drawn as 2D ink art again, with a bold outline, brushed textures and painted shadows.',
      'The old man has a bigger head and a finer outline, and skeletons show every rib.',
      'Nothing was taken away: outfits, muscles, weapons, poses, animations and auras are all still there.',
    ],
  },
  {
    id: '2026-12-25-cooler-phones',
    date: '25/12/2026',
    title: 'Smoother and cooler on phones',
    items: [
      'Fights ask far less of a phone, so it should stay cooler and lag less. The arenas and fighters look the same.',
      'When a phone starts to struggle the picture is drawn a little less sharp by itself, and sharp again when there is room.',
      'Graphics set to High in Settings still draws everything in full.',
    ],
  },
  {
    id: '2026-12-25-gorilla-bear',
    date: '25/12/2026',
    title: 'Gorilla and bear fight like the real thing',
    items: [
      "Mimic's gorilla swings one long arm with his whole back behind it, and his heavy winds right up before it lands. He walks and bounds on his knuckles.",
      "Mimic's bear swipes from the shoulder, rears up for the heavy, and rolls its weight from side to side as it walks.",
      "Magix's Fatal Stitch now works with a wall, corner or pillar behind the opponent.",
      'Change Character and Change Opponent show every fighter picture, even when opened during the countdown.',
    ],
  },
  {
    id: '2026-12-25-natural-running',
    date: '25/12/2026',
    title: 'Real running, bigger Titan, true skeletons',
    items: [
      'Every fighter on foot has a new run and sprint: the leg stretches to land and push off, the knee folds between, and planted feet stay put.',
      'Aerion and Psion glide and hover instead of stepping in the air.',
      'Titan is bulkier all over and wears his white emblem.',
      'Skeleton Warriors and Brutes have round heads on real bone bodies, and grip their swords properly.',
      'Weapons sit across the fist, stomach muscles are carved in, Rawa has real locks, and no stickman has eyes.',
    ],
  },
  {
    id: '2026-12-25-animals-3d-routines',
    date: '25/12/2026',
    title: 'Solid 3D animals, and fighters that show off',
    items: [
      "Mimic's gorilla, bear, panther, crocodile and eagle, and Kahrok's Ancient Bison, are real 3D bodies with fur, scales and feathers.",
      'On the fighter screen every fighter has a routine of their own, with an aura to match: kicks, cards, lightning, bats, clockwork and more.',
      'Mimic has a new long white beard, and no eyebrows.',
      "Riftwalker's portals at his hands are back.",
    ],
  },
  {
    id: '2026-12-25-arena-light',
    date: '25/12/2026',
    title: 'Every arena has its own light',
    items: [
      'Tokyo Streets is brighter, with pink, blue and amber light on a wet road.',
      'Every arena has its own glow, shadows and floor texture.',
      'The Chain Cage has a new, solid crowd in the shadows.',
      'Walls in the House join properly at their corners.',
    ],
  },
  {
    id: '2026-12-25-animal-attacks',
    date: '25/12/2026',
    title: 'Animals fight like animals',
    items: [
      'Gorilla: walks on all fours, but stands up to punch and to smash down with both arms.',
      'Bear and panther: taps are claw swipes, and the heavy attack swipes with both paws.',
      'Crocodile: Death Roll bites onto the opponent and spins over and over with them.',
      'Animals no longer enter a clash.',
      "Kahrok's Ancient Bison has properly shaped legs and jaw.",
    ],
  },
  {
    id: '2026-12-25-painted-light',
    date: '25/12/2026',
    title: 'Richer colour, light and shadow',
    items: [
      'Fighters, animals, furniture and arenas have deeper colours, warmer light, softer shadows and darker outlines.',
      'Abilities glow and light up the floor beneath them.',
      'Necro, Shroud and the Sorcerer each have a hood of their own, closer to the head. Shroud no longer wears a mask.',
      'Prismor and Stacey have new portraits.',
    ],
  },
  {
    id: '2026-12-25-held-items-portraits',
    date: '25/12/2026',
    title: '3D weapons and new portraits',
    items: [
      'Weapons and other held items are now solid 3D objects. Grips, swings and reach are the same as before.',
      'Every portrait is sharper and closer, with its own light, and shows the hands and power of the fighter.',
      'Dr. Pulse strikes with two straight, sharp fingers, in fights and in his portrait.',
    ],
  },
  {
    id: '2026-12-25-sorcerer-spells',
    date: '25/12/2026',
    title: 'Sorcerer: every spell has its own magic',
    items: [
      'Each of his spells is now gathered, cast and thrown in its own way, with its own trail, burst and mark on the floor.',
      'Triple Orb and Mystic Barrage form round his hands before they fly, and Charged Cataclysm bends the air around it.',
      'Both of his hands glow on the selection screen. Damage, cooldowns and ranges are unchanged.',
    ],
  },
  {
    id: '2026-12-25-mimic-cooldowns',
    date: '25/12/2026',
    title: 'Mimic: two sets of cooldowns',
    items: [
      'Each transformation has its own 30 second cooldown, which starts when he uses it. Changing into one animal no longer holds up the others.',
      'The animals share their ability cooldowns: use the first ability of one, and the first ability of every animal is recovering.',
    ],
  },
  {
    id: '2026-12-25-inked-look',
    date: '25/12/2026',
    title: 'Hand-painted fighters and new poses',
    items: [
      'Fighters, furniture and arenas look painted and outlined, like a graphic novel.',
      'Every fighter strikes a pose of their own in their picture, many with their power in hand: lightning, wind, cards, portals and more.',
      'Mimic is a plain, round-headed old man with a white beard and long eyebrows.',
      'The Ink Monster looms over its prey with its claws out, and has a short, solid tail.',
    ],
  },
  {
    id: '2026-12-25-fighters-3d',
    date: '25/12/2026',
    title: 'Fighters in 3D',
    items: [
      'Fighters are now real 3D bodies with light, shade and an outline. Their moves, timing and hits are the same as before.',
      "Magix's rabbit is a real bunny on four legs that hops at its target.",
      'The Ink Monster, Kurojin, Mimic, Stacey, Reson and others have their original details and colours back.',
      'Kamaw has left the game.',
      'Set lighting to Low in the settings to go back to the flat look.',
    ],
  },
  {
    id: '2026-12-25-mimic-forms',
    date: '25/12/2026',
    title: 'Mimic: five full animal forms',
    items: [
      'As the old man Mimic is slow and weak, and his buttons turn him into an animal.',
      'Each animal has its own health, speed, attacks and three abilities. When it falls or its time ends, the old man is back with the health he had.',
      'Ability cooldowns are shared between the animals, so changing shape does not refill them.',
    ],
  },
  {
    id: '2026-12-25-sorcerer-floor-fix',
    date: '25/12/2026',
    title: 'Getting back up from the Sorcerer',
    items: [
      'Arcane Bolt no longer knocks you down, so the Sorcerer cannot keep you on the floor after Charged Cataclysm.',
      'Online, a fallen fighter gets up in one movement instead of standing for a moment and dropping again.',
    ],
  },
  {
    id: '2026-12-24-mimic-puncture-point',
    date: '24/12/2026',
    title: 'New fighter: Mimic, and smarter opponents',
    items: [
      'Mimic is an old man with a cane who becomes a gorilla, panther, crocodile or eagle. Each form opens with its own attack, then you fight as the animal for a while. A bear is there to swap in.',
      'His ultimate, Stolen Persona, turns him into a copy of his opponent, with their moves and a shield.',
      "Dr. Pulse's new ultimate, Puncture Point, is a syringe lunge that locks every ability and the ultimate of whoever it hits.",
      "Magix's Grand Illusion now sends a crowd of copies walking and running at you. Hitting a copy staggers you for a moment.",
      'Computer fighters pick their moment: they save slow abilities and ultimates, such as the Bison summon, for when you cannot stop them.',
    ],
  },
  {
    id: '2026-12-24-sorcerer',
    date: '24/12/2026',
    title: 'New fighter: the Sorcerer',
    items: [
      'A hooded ranged spellcaster. His hands are weak; his spells carry the damage, so keep your distance.',
      'Arcane Bolt, Triple Orb, Charged Cataclysm and Mystic Barrage, with Arcane Rift to swap in. Press Charged Cataclysm again to let it go early.',
      'His ultimate, Celestial Annihilation, gathers a sphere above him. It is slow and a hit breaks it, so watch for it and interrupt or get clear.',
    ],
  },
  {
    id: '2026-12-24-grand-illusion-dr-pulse',
    date: '24/12/2026',
    title: 'Grand Illusion, and Dr. Pulse the weakener',
    items: [
      'Magix has a new ultimate, Grand Illusion: copies of him attack from all round before the real one launches you. Hit a waiting copy or step clear to escape blows.',
      'Dr. Pulse: Nerve Pin is now a long-range needle, Dead Arm makes your cooldowns longer for the rest of the match, and Nerve Lock locks your abilities for a while.',
      'He comes in on curves, weaves under blows, kicks in his combos and does more to weakened opponents.',
      'Nerve Lock is now in his standard set; Needle Fan is the spare.',
    ],
  },
  {
    id: '2026-12-24-ai-vs-geargrind',
    date: '24/12/2026',
    title: 'Computer opponents counter Geargrind',
    items: [
      'While his cannon charges, they rush in to break it, or get behind cover if he is too far.',
      'They go after his pylons, strike them up close and get off the laser line before it fires.',
      'Easy opponents still do neither.',
    ],
  },
  {
    id: '2026-12-24-blue-inferno-burst',
    date: '24/12/2026',
    title: 'Blue Inferno bursts into life',
    items: [
      'Turning blue now throws out a burning shockwave that knocks back anyone close.',
      'While blue, his abilities hit harder, reach wider and come back sooner. He no longer runs faster or punches harder.',
      'Ability details no longer show how the ultimate charges.',
    ],
  },
  {
    id: '2026-12-24-smarter-ai',
    date: '24/12/2026',
    title: 'Computer opponents read the fight',
    items: [
      'Harder opponents notice a wasted ultimate or a missed swing and punish it.',
      'Expert steps in and out to draw your moves, steps aside from aimed attacks and stops backing into walls.',
    ],
  },
  {
    id: '2026-12-24-tournament-sixteen',
    date: '24/12/2026',
    title: 'Tournaments are 16 fighters',
    items: [
      'Every tournament now has 16 fighters; the number-of-fighters choice is gone.',
      'Administrators tick who takes part before the draw.',
    ],
  },
  {
    id: '2026-12-24-rawa-depth-spears-ranks',
    date: '24/12/2026',
    title: 'Knockdowns stop Rawa, furniture depth, spears and ranks',
    items: [
      'Knocking Rawa down now cancels the attack he is in the middle of, and his ultimate can no longer be started from the floor.',
      'Stickmen are drawn in front of or behind furniture by where they stand, loose pieces included.',
      'Tribal Spear Warriors always point their spears the way they face.',
      'Tournament participants no longer share a rank.',
      'An administrator’s account is shown as Admin.',
    ],
  },
  {
    id: '2026-12-24-infinite-drop-everyone',
    date: '24/12/2026',
    title: 'Riftwalker: Infinite Drop takes everyone',
    items: [
      'Every opponent between the portals now falls through the loop, including anyone who steps in while it runs.',
    ],
  },
  {
    id: '2026-12-24-local-saves-only',
    date: '24/12/2026',
    title: 'Admin: Local Saves Only',
    items: ['Admins can keep chosen changes on their device and out of publishing, and restore them when ready.'],
  },
  {
    id: '2026-12-24-spear-warrior-nudge',
    date: '24/12/2026',
    title: 'Spear warriors nudge instead of launching',
    items: ['A warrior’s poke now pushes its target a short step, not across the arena.'],
  },
  {
    id: '2026-12-24-no-dodging-ults-when-down',
    date: '24/12/2026',
    title: 'No escaping an ultimate from the floor',
    items: [
      'If you are knocked down while an enemy ultimate is attacking, you stay down until it is over: no getting up into safety, no dodging away.',
    ],
  },
  {
    id: '2026-12-24-goliath-dare-per-hit',
    date: '24/12/2026',
    title: 'Hit Me If You Dare counts hits',
    items: [
      'Every hit Goliath takes during the stand now adds 10 damage to each of his blows afterwards: three hits, 30 extra.',
    ],
  },
  {
    id: '2026-12-24-riftwalker-ai',
    date: '24/12/2026',
    title: 'A smarter computer Riftwalker',
    items: [
      'He chooses each portal move for the moment: a kick for a rush, a punch from behind on a missed attack, his return portal to get away, and the ultimate when you cannot walk off it.',
      'He remembers what you slip past and changes his approach, and takes his time when nothing is happening.',
    ],
  },
  {
    id: '2026-12-24-tribal-warriors-rift-pose',
    date: '24/12/2026',
    title: "Kahrok's spear warriors, Riftwalker's new pose",
    items: [
      'Kahrok has a new fifth ability, Tribal Spear Warriors: two young warriors in his colours who poke with long stone-tipped spears. Swap it in from the fighter select screen.',
      'Acupuncture Side Dodge has been removed.',
      'Riftwalker stands at ease on the select screen, playing with a little portal.',
    ],
  },
  {
    id: '2026-12-23-rift-gateways',
    date: '23/12/2026',
    title: "Riftwalker's gateways",
    items: [
      'He goes down into his portal with his arms crossed, and it draws shut behind him.',
      'The exit opens faint, then grows solid with him as he climbs out, and closes after him.',
      'Both portals have a torn glowing rim, turning rings, a deep well, a swirl and motes pulled into the middle.',
    ],
  },
  {
    id: '2026-12-23-rift-emergence-infinite-drop',
    date: '23/12/2026',
    title: 'Riftwalker: Rift Emergence and a new ultimate',
    items: [
      'Infinite Drop is now his ultimate: eight loops through two portals, faster every time, then the floor closes and they hit it hard.',
      'New ability, Rift Emergence: he drops into his own portal where nothing can touch him, you steer the exit, and he bursts out with an uppercut or a punch in the back.',
      'Only your side sees the exit. Weak furniture over it gets punched through; heavy furniture pushes it to the side.',
      'Dimensional Onslaught has been retired.',
    ],
  },
  {
    id: '2026-12-23-bison-curve-cage',
    date: '23/12/2026',
    title: 'A bison you can dodge, and the old Nocturne Cage',
    items: [
      "Kahrok's bison now picks one wide curve, shows it on the floor while its head is down, and barely corrects once it is running.",
      'Step off the line, dodge or jump it. After a miss it runs on, slows, walks round and lines up again.',
      'Nocturne Cage is back to how it was: it pulls gently and its collapse throws you.',
    ],
  },
  {
    id: '2026-12-23-kenshiro-saya-walk',
    date: '23/12/2026',
    title: "Kenshiro's scabbard and walk",
    items: [
      'Kenshiro keeps his scabbard on his hip in every move, with the sword in it or in his hands.',
      'He now draws the sword out of it and slides it back in, instead of it jumping between the two.',
      'A calmer samurai walk: level hips, still hands and feet that do not slide.',
      'His three sword cuts no longer wind up behind his back: the blade only travels forward, and the third is now a deep downward cut.',
      'The sound and gallery cards in the Admin Panel have more room between their controls.',
    ],
  },
  {
    id: '2026-12-23-countdown-music-grabs',
    date: '23/12/2026',
    title: 'Countdown voice, arena music, grabs and Nocturne Cage',
    items: [
      'The count waits for its voice, so the three, two, one and fight are all heard, and the start of a fight no longer stutters.',
      'Every arena now has battle music.',
      'A grabbed fighter stays held until the grab ends and no longer slides or gets stuck afterwards. Only Chronos can rewind out of a grab.',
      'Nocturne Cage no longer drags or throws anyone. Walk out to escape it for one parting blow.',
    ],
  },
  {
    id: '2026-12-23-riftwalker-select-pose',
    date: '23/12/2026',
    title: 'Riftwalker has a new selection pose',
    items: [
      'On the fighter select screen he now drops into a low fighting stance, one arm reaching out with a portal turning round its wrist.',
    ],
  },
  {
    id: '2026-12-23-riftwalker-martial-arts',
    date: '23/12/2026',
    title: 'Riftwalker fights like a martial artist',
    items: [
      'He is now the same build as Brock, with his own stances, footwork, reactions and attacks.',
      'Tap strings a jab, backhand, cross and spinning kick. Tap while moving in for a thrust kick and uppercut.',
      'His heavy attack is now a punch through a portal opened beside the opponent. Step off the ring to avoid it.',
      'In his ultimate you can see each arm and leg go into a portal beside him and come out at the target.',
    ],
  },
  {
    id: '2026-12-23-riftwalker',
    date: '23/12/2026',
    title: 'Riftwalker joins the roster',
    items: [
      'A new fighter who fights through portals: black suit, cyan lightning across the face, ringed collar and bracers.',
      'Infinite Drop traps an opponent in a loop of falls, Dimensional Return leaves a portal to step back to, and Reverse Dimension brings a punch from behind.',
      'Dimensional Kick sends whoever it meets out of another portal. Dimensional Reflect, his spare ability, sends shots and beams back.',
      'His ultimate, Dimensional Onslaught, throws his own arms and legs out of portals round the target, ending in a slam from above.',
      'Every ability has its own animation and its own kind of portal.',
    ],
  },
  {
    id: '2026-12-23-illusion-arena',
    date: '23/12/2026',
    title: 'Illusion Surgery fills the arena',
    items: [
      'Dr. Pulse’s ultimate now puts many false copies of him around the whole arena. They stand, wander, run and charge through you, and dodge beams, but never hurt anyone.',
      'Striking a fake stuns you briefly and another takes its place.',
      'Dr. Pulse sees the fakes too, drawn faintly, and can still trade places with one.',
      'The old opening stabs and dash jabs are gone.',
    ],
  },
  {
    id: '2026-12-23-floor-shadows',
    date: '23/12/2026',
    title: 'Shadows under their owners',
    items: [
      'The Ancient Bison’s shadow now lies under the bison instead of somewhere else on the floor.',
      'The same fault is fixed for the ink bull, the Geargrind sentries, the bat swarm’s ring and a few smoke and glow effects.',
    ],
  },
  {
    id: '2026-12-23-illusion-formation',
    date: '23/12/2026',
    title: 'Dr. Pulse illusions keep their distance',
    items: [
      'The fooled fighter now sees three of Dr. Pulse rather than four, evenly spread round them.',
      'The formation follows that fighter, stays as far out as the real one, and no longer piles on top of them.',
      'The illusions now pass behind and in front of walls and furniture just as a fighter does.',
      'Illusions hop over low furniture and bend round walls, and the real one hops too, so it gives nothing away.',
    ],
  },
  {
    id: '2026-12-23-stat-scale',
    date: '23/12/2026',
    title: 'Fighter stats out of 100',
    items: [
      'Every stat bar is now out of one hundred, and every fighter sits between ten and ninety.',
      'Very high stats are squeezed toward the top, so each further point is much harder to reach. How fighters play has not changed.',
    ],
  },
  {
    id: '2026-12-23-illusion-guess',
    date: '23/12/2026',
    title: 'Dr. Pulse: guess the real one',
    items: [
      'Strike the real Dr. Pulse during Illusion Surgery and he fades away instead of swapping places. The others fight on and your sight stays dizzy.',
      'Striking a false one now costs you a little health and a short stun.',
      'His tap attacks paralyse far less often.',
      'Each syringe jab slows you more noticeably, and the slow adds up for the rest of the match.',
    ],
  },
  {
    id: '2026-12-23-illusion-surgery',
    date: '23/12/2026',
    title: 'Dr. Pulse: Illusion Surgery is his ultimate',
    items: [
      'Critical Point is now his ultimate, Illusion Surgery: after the injection he steps back and four of him dash in from the left and the right, all equally far from where you stood.',
      'Adrenaline Point is now an ordinary ability, with a shorter and weaker boost.',
      'His paralysis is much shorter, so there is time to recover and strike back.',
    ],
  },
  {
    id: '2026-12-23-tournament-scoreboard',
    date: '23/12/2026',
    title: 'Tournament scoreboard',
    items: [
      'The tournament fighter select has a Scoreboard button with the latest standings, including matches already decided in a tournament under way.',
    ],
  },
  {
    id: '2026-12-23-tournament-own-fight',
    date: '23/12/2026',
    title: 'Tournament: your fight cannot be skipped',
    items: [
      'While your own match is waiting there is no Skip button, so you can no longer lose it without playing. Skip returns once you have fought, and stays when you spectate.',
    ],
  },
  {
    id: '2026-12-23-critical-point-illusion',
    date: '23/12/2026',
    title: 'Critical Point illusion',
    items: [
      'When Critical Point lands, the injected player sees four of Dr. Pulse for 5 seconds. Only one is real, and a fake vanishes when struck.',
      'Press the button again to trade places with a fake.',
    ],
  },
  {
    id: '2026-12-23-countdown-clock',
    date: '23/12/2026',
    title: 'Steady countdown',
    items: ['The 3, 2, 1 countdown keeps to one second a number on slower devices instead of dragging.'],
  },
  {
    id: '2026-12-23-dr-pulse',
    date: '23/12/2026',
    title: 'Dr. Pulse',
    items: [
      'Dr. Puncture is now called Dr. Pulse.',
      'Needle Fan is one of his four standard abilities; Nerve Lock is now the spare you can swap in.',
    ],
  },
  {
    id: '2026-12-23-dropped-objects',
    date: '23/12/2026',
    title: 'Dropped objects land beside you',
    items: [
      'A fighter knocked down while carrying something no longer drops it onto themselves: it lands beside them, clear of everyone.',
    ],
  },
  {
    id: '2026-12-23-cooler-phones',
    date: '23/12/2026',
    title: 'Lighter on phones',
    items: [
      'Objects that are off screen are no longer drawn, which saves the most in Ruined City and Boss Battles.',
      'Phones and tablets draw at most 60 frames a second, so fast screens no longer work twice as hard.',
    ],
  },
  {
    id: '2026-12-23-stat-bars',
    date: '23/12/2026',
    title: 'Stat bars with more room',
    items: [
      'Fighter stat bars now have a higher ceiling, so no bar reads as maxed out and the fastest and toughest show their real figures.',
      'Dr. Puncture is now only a little faster than Shroud.',
    ],
  },
  {
    id: '2026-12-23-desktop-window',
    date: '23/12/2026',
    title: 'Play in a window on desktop',
    items: [
      'An admin can now keep desktop play in the browser window: the whole game, menus included, is scaled to fit it.',
    ],
  },
  {
    id: '2026-12-23-bison-camera-needles',
    date: '23/12/2026',
    title: 'Bison jumps, closer camera, real needles',
    items: [
      'The Ancient Bison jumps over cars and other low obstacles, smashes straight through fragile things, and goes round furniture and tall things.',
      'The camera stays in closer on the fighters, the Chain Cage included.',
      'Needle Fan throws hand-sized needles.',
      'Cars and other large objects stay more solid when you are behind them.',
    ],
  },
  {
    id: '2026-12-23-net-damage-countdown',
    date: '23/12/2026',
    title: 'Net, Adrenaline Point and the fight start',
    items: [
      "Kahrok's net now drapes over the whole body of whoever it catches.",
      'During Adrenaline Point, Dr. Puncture hits far harder with tap and heavy attacks.',
      'The warm-up circles fade as soon as the countdown ends, with a smoother start to the fight.',
    ],
  },
  {
    id: '2026-12-23-chain-cage-crowd',
    date: '23/12/2026',
    title: 'Chain Cage: fight night',
    items: [
      'A crowd that cheers, jumps and waves, and goes wild at big hits.',
      "An upper floor, a catwalk and the boss's private room, with the hall filling the whole screen.",
    ],
  },
  {
    id: '2026-12-23-bison-floor',
    date: '23/12/2026',
    title: 'Ancient Bison stays on the floor',
    items: ['The bison now arrives on the arena floor and never goes over the walls or fence.'],
  },
  {
    id: '2026-12-22-puncture-agile',
    date: '22/12/2026',
    title: 'Dr. Puncture: always on the move',
    items: [
      'Nerve Pin, Dead Arm and Nerve Lock now dart in; Critical Point flickers round the target and stuns with its last blow.',
      'New ultimate, Adrenaline Point: faster dodges and harder heavy attacks for a while.',
    ],
  },
  {
    id: '2026-12-22-hunters-net',
    date: '22/12/2026',
    title: "Hunter's Net",
    items: [
      'A netted fighter can no longer guard or make normal attacks, and can now use every ability and the ultimate.',
    ],
  },
  {
    id: '2026-12-22-bison-coat',
    date: '22/12/2026',
    title: 'Ancient Bison: a shaggier beast',
    items: [
      'Layered fur, long hair on the chest and forelegs, stronger shoulders and haunches, ridged horns and more detailed hooves and face.',
    ],
  },
  {
    id: '2026-12-22-chain-cage',
    date: '22/12/2026',
    title: 'New arena: Chain Cage',
    items: [
      'A small square cage in an underground hall, with a crowd behind the fence. Nowhere to run, solo and online.',
    ],
  },
  {
    id: '2026-12-22-one-cut',
    date: '22/12/2026',
    title: 'Kenshiro: One Cut',
    items: [
      'Kenshiro now waits with the katana sheathed, one hand on the handle.',
      'One Cut replaces Iaido Strike: a one second charge, a short step in and one long horizontal cut, then the sword goes back.',
    ],
  },
  {
    id: '2026-12-22-puncture-xray',
    date: '22/12/2026',
    title: 'X-Ray Precision',
    items: [
      "Dr. Puncture's new ultimate shows the opponent's skeleton and lights one weak point at a time: tap from the lit side for much more damage.",
    ],
  },
  {
    id: '2026-12-22-puncture-needles',
    date: '22/12/2026',
    title: 'Sharper needles for Dr. Puncture',
    items: [
      'Every needle of Needle Fan that lands paralyses, and the times add up.',
      'Dead Arm slows its victim a little for the rest of the match with each dose, and the third takes one of their abilities (never the ultimate).',
      'Nerve Lock replaces Forced Reflex: no tap or heavy attacks for a while, though the victim can still move, guard and use abilities.',
    ],
  },
  {
    id: '2026-12-22-zombie-pressure',
    date: '22/12/2026',
    title: 'Zombies close in',
    items: [
      'Zombie Survival: zombies arrive much nearer, just out of view, and no longer crumble after a time limit.',
      'On Expert they are far harder to stun or push, and one that has been floored cannot be floored again for a few seconds.',
    ],
  },
  {
    id: '2026-12-22-titan-barrage-behemoth',
    date: '22/12/2026',
    title: 'Goliath and Bohemeth: bigger finishes',
    items: [
      "Goliath's barrage ends in an uppercut that grows with every punch that landed: more damage, more height, a longer shove. Misses add nothing.",
      'That final uppercut now always happens at the end of the barrage, even when the barrage is set shorter than eight seconds.',
      'Hit Me If You Dare adds all the damage he took to his punches, however small; the label shows the amount.',
      "Bohemeth's Berserker Awakening now raises damage by up to 50% (was 30%).",
    ],
  },
  {
    id: '2026-12-22-team-fight-shake',
    date: '22/12/2026',
    title: 'Steadier camera in team fights',
    items: [
      'In 2 vs 2 and 4 vs 4, taps and heavy attacks no longer shake the screen.',
      'Only big impacts such as ultimates shake it, more gently, and several at once do not pile up.',
    ],
  },
  {
    id: '2026-12-22-kahrok-horn-and-arrival',
    date: '22/12/2026',
    title: 'The horn calls the bison in',
    items: [
      'Kahrok raises his tribal horn and blows it before the Call of the Ancients.',
      'The Ancient Bison now gallops in from beyond the edge of the arena, fading into view as it crosses, instead of rising where it stands.',
      'Once inside it paws the ground and charges as before, with the same damage.',
    ],
  },
  {
    id: '2026-12-22-kahrok-spear-throw',
    date: '22/12/2026',
    title: "Kahrok's new spear throw",
    items: [
      'Kahrok aims with the spear level beside his head, draws back, throws overhead and follows through.',
      'Flying spears, shards and sound waves now always point the way they travel.',
      'His headband wraps round his head with a woven pattern, a knot and two tails, and his roster card shows the whole tomahawk.',
    ],
  },
  {
    id: '2026-12-22-kahrok-grip-and-portraits',
    date: '22/12/2026',
    title: 'Kahrok grips the tomahawk, tidier roster cards',
    items: [
      'Kahrok holds his tomahawk upright in his hand, and it follows the hand as he moves and swings.',
      'On the select screen he holds it further out, so the blade never touches his face.',
      'He now kneels on his near knee with the far leg bent in front, and has a new twisted rope belt and a stitched, fringed hide cover.',
      'The two large pale feathers across his chest are gone.',
      'Kahrok and Dr. X have coloured roster cards, and Necro, Stacey and Kahrok sit at the same size as the others.',
    ],
  },
  {
    id: '2026-12-22-admin-fighter-page',
    date: '22/12/2026',
    title: 'One page per fighter in the Admin Console',
    items: [
      'Edit fighter now opens that fighter’s own page, with sections for appearance, stats, abilities, ultimate, moves, buttons, text and AI.',
      'Changing section keeps the same fighter and what you have typed.',
    ],
  },
  {
    id: '2026-12-22-tournament-standings',
    date: '22/12/2026',
    title: 'Tournament standings stay current',
    items: [
      'The Participants board now counts the tournament you are playing, match by match, and shows how far each fighter is.',
    ],
  },
  {
    id: '2026-12-22-bison-solid-and-leaping',
    date: '22/12/2026',
    title: 'The Ancient Bison: solid, and it jumps',
    items: [
      'The Ancient Bison keeps its bulk whichever way it charges.',
      'It jumps over small things such as barrels, crates and chairs without losing its target.',
      'It finds its way round walls and large obstacles instead of grinding against them.',
    ],
  },
  {
    id: '2026-12-22-dodge-spear-weapons',
    date: '22/12/2026',
    title: 'Dodge where you steer, spear smash, sharper weapons',
    items: [
      'Dodge now goes the way your joystick or movement keys point. With nothing held it is still the step back.',
      "Kahrok's spear is swung overhead like a badminton smash before it leaves his hand.",
      'Whirling Club now runs in at the opponent and keeps stepping while it swings.',
      "Kahrok's tomahawk, spear and boomerang have finer outlines and clearer edges, and the club has a new faceted stone head.",
      "On the select screen Kahrok's back hand rests on his knee.",
      'Shots fly over the fallen lamp post; it still blocks fighters and blows.',
    ],
  },
  {
    id: '2026-12-22-teams-and-spectate',
    date: '22/12/2026',
    title: 'Watch 2 vs 2, pick any teammate, teams that stay put',
    items: [
      '2 vs 2 can now be watched: choose Spectate on the select screen.',
      'Spectate and your teams are remembered: the next 4 vs 4 or 2 vs 2 keeps your choice and the same fighters until you change them.',
      'Tag Team and the 2 vs 2 partner screen now offer the whole roster instead of a few random fighters.',
      'Tag Team shows the three opponents, and they stay the same until you press New opponents.',
    ],
  },
  {
    id: '2026-12-21-boomerang-tomahawk-reach',
    date: '21/12/2026',
    title: 'Sharp Boomerang, tomahawk combo, hits that must touch',
    items: [
      "Kahrok's first ability is now Sharp Boomerang: a hooked, bone-edged boomerang that spins out and curves back to his hand if it meets nothing. If it hits, is blocked or is struck out of the air, it is lost and the full cooldown runs; a clean catch makes it ready again almost at once.",
      'Kahrok holds a tomahawk by default and his tap combo is now four tomahawk blows (chop, backhand rip, rising hack, war-cry cleave). Every cut makes the target bleed.',
      "Doctor Puncture's finger pokes, syringe, knee tap and upward thrust, and Kahrok's tomahawk and club, now only land when they actually reach the opponent's body.",
      "Kahrok's shoulders are cleaner: the ringed bone caps are gone, replaced by a fitted leather guard with a row of feathers, and his off hand now rests low instead of folded under his chin.",
      'The Ancient Bison is rebuilt as one solid animal: a broad shoulder hump, a thick neck, a heavy head and a compact rear, with no second body showing through.',
    ],
  },
  {
    id: '2026-12-21-side-dodge-pool',
    date: '21/12/2026',
    title: 'Acupuncture Side Dodge, a darker Ancient Bison, fighter pool toggle',
    items: [
      "Kahrok's fifth ability is now Acupuncture Side Dodge: he drops low, slides round the opponent's flank and strikes pressure points with his fingers if he connects. A miss deals nothing, and walls and furniture still block him. It replaces Hunter's Might.",
      'The Ancient Bison is darker and heavier: deep earthy brown fur, muscular tapered legs with joints and hooves, and narrowed glowing red eyes.',
      'Kahrok throws the spear overhead, and Whirling Club now spins his whole body three times with the club, then he staggers to regain his balance before returning to his stance.',
      "Kahrok's look follows his concept art more closely: a richer, even brown skin on his arms and legs, leather wraps on his shoulders, forearms and shins, a rope waist band with a feather fan, and a deeper two-layer feather headdress and shoulder mantle.",
      'Admins can remove any fighter from the fighter pool in Game Config (Fighter pool); removed fighters leave the select screens but stay in the admin.',
    ],
  },
  {
    id: '2026-12-21-kahrok-bison-weapons',
    date: '21/12/2026',
    title: "Kahrok's weapons and the Ancient Bison, Dr. Puncture's syringe",
    items: [
      'Kahrok fights bare-handed with a tribal combination; his war club is no longer his default weapon and only appears when he casts Whirling Club.',
      'The tomahawk, spear and net are drawn in his hand as he throws them, then fly as the real weapon: the tomahawk tumbles and spins back, the spear points the way it flies, and the net opens out as it travels to its target.',
      'The Ancient Bison is its own animal: a huge shoulder hump, shaggy mane, big low head with short horns and red war-paint. It prepares (head down, knees bent, hoof scraping, then a crouch) before it charges.',
      'The bison has 400 health, stays for its whole charge time and keeps charging through every opponent it hits, shouldering off walls instead of bursting.',
      'Dr. Puncture draws a syringe for Dead Arm, and Critical Point now sinks low and rises into an upward thrust.',
    ],
  },
  {
    id: '2026-12-21-detail-pass-1',
    date: '21/12/2026',
    title: 'Detail pass: Vesper, Stacey, Dr. Puncture',
    items: [
      "Vesper's tall collar now rises behind his head and never covers his face.",
      'Stacey has a real flared, pleated skirt with a trim band; her legs stay under it when she runs, jumps and attacks.',
      "Stacey's bust has form shading (shade, underbust crease, highlight).",
      "Dr. Puncture's two fingers have soft shading so they read as separate fingers.",
    ],
  },
  {
    id: '2026-12-21-kahrok',
    date: '21/12/2026',
    title: 'New fighter Kahrok, Puncture taps, nailed bat',
    items: [
      'Kahrok, the hunter, joins the roster with a club, a returning tomahawk, a rope net, a spear and a stampede ultimate.',
      "Dr. Puncture's taps no longer knock back and can paralyse; his heavy poke hits much harder; his hand outline is thinner.",
      "Stacey's bat now has rusty nails.",
      'Kahrok wears a red headband, a feather headdress and mantle, and spins a stone war club in both hands for three harder and harder swings. Vesper has white skin with a black and red suit and a collar that no longer covers his face.',
    ],
  },
  {
    id: '2026-12-21-stacey-bust',
    date: '21/12/2026',
    title: 'Stacey and Dr. Puncture touch-ups',
    items: [
      "Stacey's chest is larger and now bounces when she jumps, lands and changes direction.",
      "Dr. Puncture's two-finger hand is smaller and more natural.",
    ],
  },
  {
    id: '2026-12-21-dr-puncture',
    date: '21/12/2026',
    title: 'New fighter: Dr. Puncture',
    items: [
      'Dr. Puncture is a fast precision fighter in a white coat and surgeon mask, crouched in an acupuncture poke stance with two fingers ready to pierce.',
      'His kit pins legs, numbs arms, scrambles reflexes and lands one exact strike that cannot be dodged. His ultimate is a run of jabs ending in a heavy blow.',
    ],
  },
  {
    id: '2026-12-21-graphics-detail',
    date: '21/12/2026',
    title: 'More graphics settings',
    items: [
      'Graphics now has a Custom choice: set Shadow, Lighting, Particles, Arena detail, Texture and Animation to Low, Standard or High one by one.',
      'A Performance Mode switch drops everything to Low for slow devices.',
    ],
  },
  {
    id: '2026-12-21-solid-objects',
    date: '21/12/2026',
    title: 'Fighters stay out of solid objects',
    items: [
      'A clash that starts beside a car or wall no longer pulls the fighters into it.',
      'A car carried overhead now turns see-through for fighters it covers instead of hiding them.',
    ],
  },
  {
    id: '2026-12-21-admin-keeps-place',
    date: '21/12/2026',
    title: 'Admin Panel keeps its place',
    items: ['Deleting or restoring a picture in the Admin Panel no longer jumps back to the top of the page.'],
  },
  {
    id: '2026-12-20-gutrot-belly',
    date: '20/12/2026',
    title: 'Gutrot: a slightly smaller belly',
    items: ['Gutrot is still big and heavy, but his belly sticks out a little less.'],
  },
  {
    id: '2026-12-20-faster-selection',
    date: '20/12/2026',
    title: 'Faster arena selection',
    items: [
      'The Arena screen now opens straight away instead of pausing while the arena pictures are drawn.',
      'Arena pictures are prepared while you pick your fighter and kept for your next visit.',
    ],
  },
  {
    id: '2026-12-20-open-zone-change-opponent',
    date: '20/12/2026',
    title: 'Change your Open Zone opponent',
    items: [
      'In Open Zone, CHANGE next to the OPPONENT switch (or Change Opponent in Settings) lets you pick a new opponent without leaving the fight.',
      'Tap a fighter, then Confirm; Cancel keeps the one you have. The new opponent appears a short distance away, facing you.',
    ],
  },
  {
    id: '2026-12-20-necro-reborn-lamp-posts',
    date: '20/12/2026',
    title: 'Necro reborn and breakable lamp posts',
    items: [
      'Necro has a new look: a tall pointed black hood with a violet glow, a wide purple cloak with a torn, glowing hem, a brooch and a belt.',
      "Necro's staff is a thick knotted bone staff topped by a large skull burning in purple flame.",
      'Lamp posts can be broken by hitting them, and picked up and thrown.',
    ],
  },
  {
    id: '2026-12-20-survival-length-solid-bodies',
    date: '20/12/2026',
    title: 'Endless Zombie Survival and solid fighters',
    items: [
      "Inferno's flame is shorter and fuller.",
      "Necro's hood is a proper hood with a forward-facing hollow, and Gutrot has a new zombie head and skin.",
      'Nobody can jump through a wrecked trailer or truck any more.',
      "Necro's hood is easier to see: a lit edge, a deeper faceless opening and a mantle over the shoulders.",
      'Zombie Survival now lets you pick 10 Waves or Endless, next to the difficulty.',
      'Endless keeps sending bigger waves until you fall, and shows the wave you reached.',
      'Fighters no longer look see-through: shading is drawn part by part, so limbs and outfits cover what is behind them.',
    ],
  },
  {
    id: '2026-12-20-clash-slow-motion',
    date: '20/12/2026',
    title: 'Clashes in slow motion',
    items: [
      'Punch Clashes now play in slow motion across the whole arena, then ease back to normal speed.',
      'Only one clash can run at a time, even in team battles where any two opposing fighters can clash.',
      'Fighters glide into the lock-up face to face instead of snapping into place.',
    ],
  },
  {
    id: '2026-12-20-clash-real-time',
    date: '20/12/2026',
    title: 'Clashes: only the clashers keep full speed',
    items: [
      'During a Punch Clash the two clashing fighters now move, punch and animate at full speed while everything else in the arena crawls in slow motion.',
      'Clash punches come faster (6 up to 18 exchanges a second) and the slow motion is stronger, so the contrast is clear.',
    ],
  },
  {
    id: '2026-12-20-depth-look',
    date: '20/12/2026',
    title: '2.5D fighters, trailers and fairer see-through',
    items: [
      'Every fighter now has form shading, a pose shadow on the ground and rounded joints; Inferno has flowing, layered flame hair.',
      'Ruined City trees have solid, tapering boughs, ivy on the trunk and a dead limb; the abandoned lorry bodies are now wrecked box trailers.',
      'Platforms and furniture only turn see-through when they really cover a fighter; standing on one never fades it.',
      'New Settings > Graphics: Auto, Low, Standard or High (the most 3D look) on phones and computers.',
      'Fighters now stand on the soles of their feet with the ankles clear of the floor, and Inferno has deeper shading and lava-crack texture.',
    ],
  },
  {
    id: '2026-12-20-ruined-streetscape',
    date: '20/12/2026',
    title: 'A more convincing ruined street',
    items: [
      'Trees have thick, tapering trunks with roots and forking boughs, and leaves gather on the branch tips.',
      'Vines wind, branch and thin out, with leaves on short stalks, on the buildings, platforms and wrecks.',
      'Street lamps stand on the pavements with bent arms and dead lights; the ones that fell lie bent near the kerb.',
      'Roadside signs are weathered and broken: cracked boards hanging crooked from bent posts.',
    ],
  },
  {
    id: '2026-12-20-real-foliage',
    date: '20/12/2026',
    title: 'Real leaves and properly dead trees',
    items: [
      'Trees and bushes are now made of hundreds of small pointed leaves instead of green blobs.',
      'Dead trees are gnarled and bare: the trunk forks into crooked limbs and twigs, with snapped stubs, peeling bark, roots and a few dry leaves.',
    ],
  },
  {
    id: '2026-12-20-ruined-city-wrecks',
    date: '20/12/2026',
    title: 'Ruined City: wrecked trucks and collapsed buildings',
    items: [
      'The parked vehicles are now crushed, burnt-out wrecks: caved roofs, smashed glass, torn panels, flat and missing wheels, with weeds and vines growing over them.',
      'The plain wall blocks at the edges are now the ruins of collapsed buildings: broken concrete columns, exposed steel beams, fallen floor slabs, rubble and overgrowth.',
    ],
  },
  {
    id: '2026-12-20-ruined-city-decay',
    date: '20/12/2026',
    title: 'Ruined City: a destroyed, overgrown city',
    items: [
      'The ground is now deeply fractured: branching cracks with dark recessed insides and chipped edges, heaved paving, and collapsed sections showing broken slabs, rubble and bent rebar.',
      'The platforms are drawn as surviving pieces of broken buildings: layered cut faces, missing chunks, rusted reinforcement, chipped edges and cracked, mossy tops.',
      'Grass grows out of the cracks and round every collapse, with moss on the damp concrete and vines creeping over the broken edges.',
    ],
  },
  {
    id: '2026-12-20-ruined-city-open',
    date: '20/12/2026',
    title: 'Ruined City: wide open arena',
    items: [
      'The Ruined City is now much wider and open, with the abandoned buildings standing behind the arena edges so they never hide the fight.',
      'Five broken platforms (a deck, a raised road, a collapsed stair, a rooftop fragment and a slab) can be hopped onto; buildings, wrecks and rubble cannot be climbed.',
      'New worn tyres (lying, stacked and standing) join the barrels, crates and wrecks, drawn and sorted like the other furniture.',
    ],
  },
  {
    id: '2026-12-20-ruined-city',
    date: '20/12/2026',
    title: 'Ruined City: new Zombie Survival arena',
    items: [
      'A large daytime abandoned street: ruined buildings, cracked asphalt, weeds, trees, wrecked and overturned cars, rubble and roadblocks.',
      'Hop up the rubble steps onto a broken-building deck to fight the horde from above.',
    ],
  },
  {
    id: '2026-12-19-prop-finish-lamps',
    date: '19/12/2026',
    title: 'Furniture finish and street lamps',
    items: [
      "Furniture and scenery in every arena now share the barrels' finish: panel seams, dark trim lines at the top and foot, and sheen on the lit edges.",
      'Tokyo Streets lamp posts now reach over the road from both pavements, with their light pool and reflection under the lamp head.',
    ],
  },
  {
    id: '2026-12-19-ground-snare-wrap',
    date: '19/12/2026',
    title: 'Ground Snare wraps its prey',
    items: [
      "Quarrion's Boulder Snare now wraps the trapped fighter in heaving earth and stone fingers, with one boulder in front of them and one behind.",
      "Loose furniture in the snare's circle slides out to both sides as the ground erupts.",
    ],
  },
  {
    id: '2026-12-18-mode-pictures-ai-loadouts',
    date: '18/12/2026',
    title: 'New mode pictures, smarter AI loadouts and a tidier fight screen',
    items: [
      'Every game mode button now shows a real moment from its own gameplay, with different fighters in each.',
      'In single player, the computer fighters each pick four random abilities from their five instead of copying yours.',
      'The side health bars in team fights are smaller and never cover the buttons on a phone, and fighter faces appear much sooner.',
      "The crystals of Prismor's Crystal Wall are redrawn as faceted, glowing crystals.",
    ],
  },
  {
    id: '2026-12-18-arena-cards-barrels-showstopper',
    date: '18/12/2026',
    title: 'Arena picture cards, better barrels, Showstopper and minion fixes',
    items: [
      'After you pick a stickman in a single-player mode, you now choose the arena from picture cards that show each arena as it really looks.',
      'Barrels are redrawn as real casks: bulging wooden staves, steel hoops, a rim and a lid, with shading and a shadow.',
      "Stacey's Showstopper heels now come down on the opponent from above, and the last one knocks them down face first.",
      "A pouncer or other minion knocked down or out in mid-leap no longer slides across the arena, and minions put down by a fighter die with that fighter's finisher.",
    ],
  },
  {
    id: '2026-12-18-tokyo-cars',
    date: '18/12/2026',
    title: 'Tokyo Streets: bigger, with cars you can blow up',
    items: [
      'The street is about twice as big, with more to see, and you can now fight there online.',
      'Rainwater pools reflect the neon and ripple in the rain.',
      'Parked cars take damage, catch fire from fire attacks and explode, hurting and throwing back anyone close. Strong fighters can lift one.',
    ],
  },
  {
    id: '2026-12-18-tokyo-streets',
    date: '18/12/2026',
    title: 'New arena: Tokyo Streets',
    items: [
      'Fight on a neon Tokyo street at midnight in the rain, with lit shopfronts, glowing signs and a wet road that reflects the purple and pink lights.',
      'Vending machines, lamp posts, sign boards and road barriers give you cover and block the way.',
    ],
  },
  {
    id: '2026-12-18-ocean-cover',
    date: '18/12/2026',
    title: "Ocean's Wrath can be avoided",
    items: ["Hide behind a pillar, a tall object or any furniture, or dodge, and Aquaris's great wave misses you."],
  },
  {
    id: '2026-12-18-4v4-performance',
    date: '18/12/2026',
    title: 'Smoother 4 vs 4',
    items: [
      'Eight-fighter matches run smoother: the AI no longer re-maps the arena once for every fighter, and the game skips work it did every frame for nothing.',
      'Every ability, effect and animation looks and plays exactly as before.',
    ],
  },
  {
    id: '2026-12-18-tutorial-zone',
    date: '18/12/2026',
    title: 'New Tutorial Zone',
    items: [
      'The Tutorial Zone is now a neon training hall with a glowing sparring mat, training pillars and concrete blocks.',
      'Each corner has a throwing bay with foam blocks, sandbags, crates and barrels anyone can throw, so it works as a full arena too.',
    ],
  },
  {
    id: '2026-12-18-unique-bosses',
    date: '18/12/2026',
    title: 'Every boss is different',
    items: [
      'Each fighter now has its own boss strengths and weaknesses: some are tougher, faster, quicker to recharge or harder to push, and each pays for it somewhere else.',
      "The Boss Battle screen shows each boss's signature strength and weakness first.",
    ],
  },
  {
    id: '2026-12-18-play-as-boss',
    date: '18/12/2026',
    title: 'Play as the boss',
    items: [
      'Boss Battle now has "Be the boss": take on one hero, two heroes, or a rival boss.',
      'Bosses are never knocked down by ordinary blows and push harder, but they are slow to move, turn and swing, and a missed heavy blow leaves them open.',
      'Boss health now depends on how many fighters it faces.',
    ],
  },
  {
    id: '2026-12-18-admin-arena-switches',
    date: '18/12/2026',
    title: 'Admin can hide arenas',
    items: [
      'Admin Panel, Game Configuration, Arenas and environments: each arena has a shown or hidden switch. Local Save hides it on this device; Public Save hides it for every player.',
      'A hidden arena disappears from every arena picker, including online rooms. At least one arena always stays shown.',
    ],
  },
  {
    id: '2026-12-18-lobby-boss-seat',
    date: '18/12/2026',
    title: 'Online Boss Battle lobby names the boss',
    items: [
      'In an online Boss Battle room, team B now shows the boss the host picked (for example Boss, Titan) instead of a plain bot.',
    ],
  },
  {
    id: '2026-12-18-walls-fade-only-over-body',
    date: '18/12/2026',
    title: 'Walls stay solid unless they really hide a stickman',
    items: [
      'A wall now turns see-through only when it covers part of a stickman as drawn on screen. Standing behind a wall, beside it or past its end with the stickman in plain view keeps it solid.',
      'A wall that covers only a hand or the tips of the feet stays solid, and a faded wall no longer flickers when a stickman stands right on the edge.',
    ],
  },
  {
    id: '2026-12-18-lobby-buttons-aquaris-blue',
    date: '18/12/2026',
    title: 'Neater lobby buttons, deeper Aquaris blue',
    items: [
      'The multiplayer lobby option buttons (mode, players, level, arena) now keep their text inside the button on one row, at every screen size.',
      'Aquaris has a darker, deeper blue body.',
    ],
  },
  {
    id: '2026-12-18-boss-glow',
    date: '18/12/2026',
    title: 'Subtler boss glow',
    items: [
      'The boss no longer glows as a bright cloud: it now has a faint red outline glow that makes it look dangerous without hiding it.',
    ],
  },
  {
    id: '2026-12-18-online-boss',
    date: '18/12/2026',
    title: 'Online Boss Battle',
    items: [
      'Multiplayer rooms can now play a Boss Battle: in the 2 vs 2 settings choose Boss Battle, then pick the boss. One or two players fight it together, and a lone player gets an AI partner.',
    ],
  },
  {
    id: '2026-12-18-wall-screen-occlusion',
    date: '18/12/2026',
    title: 'Walls fade only when they really hide someone',
    items: [
      'A wall section now turns see-through only when its drawn shape covers part of a stickman on screen, and goes solid again the moment they step out from behind it.',
      'Each wall is judged separately for every fighter, minion and dummy, so one stickman behind a wall no longer fades neighbouring walls or rooms.',
    ],
  },
  {
    id: '2026-12-18-boss-team-markers',
    date: '18/12/2026',
    title: 'Heavier boss, cleaner Boss screen, team markers, Spectate on Expert',
    items: [
      'The boss can no longer be knocked down, stumbled or pushed by any attack or ability. It still takes full damage, including from hazards, and it now moves, attacks and casts at a slower, heavier pace.',
      'The Boss Battle screen no longer shows the fighter stat figures row, so it stays focused on the boss and the fight.',
      'In 2 vs 2 and 4 vs 4 your own fighter has a gold ring and a large gold marker over the head, allies have blue ones and opponents red ones; the 4 vs 4 roster marks you with a gold YOU row.',
      'Choosing Spectate in 4 vs 4 now always sets the computer fighters to Expert.',
    ],
  },
  {
    id: '2026-12-17-boss-4v4-walls',
    date: '17/12/2026',
    title: 'Boss Battle screen, online 4 vs 4, walls and doors',
    items: [
      'Boss Battle has its own screen in Other Game Modes: pick the boss (its size, health, speed, cooldown and damage figures are shown), your fighter, an optional AI partner for a 2 vs 1, the arena and the difficulty.',
      '4 vs 4 now works online: pick Team A or Team B in the lobby, up to four humans a side, and the computer plays every empty seat.',
      'Doors now rise to the full height of the wall around them, with no wall built over them, in the office and the house.',
      "Furniture standing beyond a wall is drawn behind it, hits no longer reach through a wall (a wall that is drawn faded still blocks them), and Aerion's Wind Blade stops the moment he is knocked down.",
      "Walls now turn see-through only when a fighter's body is really behind them: flames, glows and other effects no longer make a wall fade for someone who is not there.",
    ],
  },
  {
    id: '2026-12-16-new-fighter-aquaris',
    date: '16/12/2026',
    title: 'New fighter: Aquaris',
    items: [
      "Aquaris is a water martial artist in dark blue with cyan highlights. Surf rides a stream round the opponent, and pressing it again dashes through to the far side. Water Cannon pours a slowing stream, Water Vortex turns shots away, Water Orb splashes, blinds and slows, Rising Currents throws up pillars and Ocean's Wrath sends a great wave across the arena.",
      'Quarrion is now called Brock. Everything he does and everything saved for him stays as it was.',
      "Aquaris now wears a long white wizard's robe, Surf is a D-shaped curve that ends in an automatic dash, his heavy palm and last tap shoot a short jet of water, fights with a four-hit tai chi chain, surfs faster with more waves, and Ocean's Wrath is a much bigger wave. Brock wears torn trousers, and uses his Ground Wall better.",
      "Aquaris's Water Vortex is a wide wall of water that stands well clear of him and splashes when shots break against it, and his Water Cannon soaks the floor for a few seconds so anyone running across it may slip and fall. Brock and Aquaris have new kung fu and tai chi poses on the select screen, and every stat bar there shows at least 10.",
      "Aquaris's Rising Currents now bursts out of the ground as a towering, churning geyser with arcing streams, spray and foam, and fighters pass in front of and behind it correctly. Water Vortex and Ocean's Wrath look more like real water.",
      "A hit on Aquaris now ends his Surf and Water Vortex, and a hit on Magix stops his Card Barrage. Magix's rabbit takes two seconds to go off and can be punched to defuse it, and the AI knows to do exactly that. Ocean's Wrath now looks like smooth, flowing water.",
      'In the Colosseum the two fighters now start far apart on opposite sides of the arena, facing each other. The starting circles are a little bigger, and they fade away when the fight begins.',
      'During the 3, 2, 1 countdown you can now walk around a little to get ready inside a glowing circle on the floor (no running, jumping, attacks or abilities yet), and FIGHT is now only heard, not shown on screen.',
      "Bohemeth's Fiery Fists is now Berserker Awakening, and he gains a new always-on Berserker Rage: the lower his health, the harder and faster he hits (up to +55% damage and +40% attack speed from Rage, and up to +30% each more during the ultimate), and a crimson aura flares up around him as he weakens. Healing lowers the bonus again.",
      'New Boss Battle (pick Boss Battle on the 1 vs 1 screen): the boss you choose is much larger, glows red, walks slower, has more health and longer ability cooldowns. The admin can change the size, health, speed and cooldown of bosses.',
      'Punch clashes now count every contribution openly: base strength, weight, martial art, style, power, durability, traits and a custom modifier. A clash loser who kept tapping takes less of the finishing blow, and one who did not takes more. The admin Clash Lab shows the exact breakdown, matchup, win chance and a clash simulation.',
      "Kenshiro's Iaido Strike is an instant draw and 100-damage slash that leaves a bleed. Perfect Parry only answers a physical blow and counters for double. Blade Tempest cuts every opponent in reach, and the new Shadow Step dashes past a foe and slashes from behind: it finishes anyone below 15% health and otherwise deals 50. Final Judgement now rushes through every nearby opponent, sheathes, then lands a delayed finishing slash on all of them. Brock's Ground Step now deals 20 fall damage when the lifted opponent lands.",
      "Aquaris's Surf rides a flowing tide of water in a surfing stance. It knocks the opponent down on the spot without pushing them, and carries on a short way before it settles.",
      'Brock no longer wears a belt, and Boulder Snare raises the two boulders on opposite sides of the opponent, draws him to the middle as they close and traps him between them.',
    ],
  },
  {
    id: '2026-12-16-knockdowns-showstopper-rawa-and-shroud',
    date: '16/12/2026',
    title: 'Knockdowns, Showstopper, Rawa and Shroud',
    items: [
      'Knockdowns now end two ways: on the back, or face down with the head to the floor. A blow from the front puts a fighter on their back and a blow from behind on their face, with a smooth fall and get-up for each.',
      "Stacey's Showstopper cartwheel now turns clockwise, and its last heel knocks the opponent down onto their face.",
      "Rawa's attacks now open light bleeding wounds, and his knee strike leaps in to meet the head. Belit Akar shows vines only.",
      'Shroud now has 1000 health, with power, defence, stamina and critical chance retuned so he and Rawa both win about as often as an average fighter.',
    ],
  },
  {
    id: '2026-12-16-crystal-wall-crystal-longsword-and-rawa',
    date: '16/12/2026',
    title: 'Crystal Wall, Crystal Longsword and Rawa',
    items: [
      "Prismor's Crystal Shield is now Crystal Wall: a curved wall of solid crystal that nothing can break, kick or knock away. It blocks opponents, shots and abilities and sinks away after exactly four seconds.",
      'Crystal Sovereign now carries a two-handed crystal longsword with its own animations: two different cuts, a spinning cut and a wide sweeping heavy. It is slower and hits much harder than the dual swords, and Shard Blade switches between the two while the armour is up.',
      "The Sovereign's armour now has its own 200 health and 12 seconds, shown on the health bar. Damage wears the armour down first, it breaks with a burst of crystal when the health is gone, and changing weapons never removes or resets it.",
      'Computer-controlled Prismor chooses between the dual swords and the longsword by distance, how hurt the opponent is and whether they are open.',
      "Rawa: Empat Tetak (four quick swipes that each cut differently and bleed) replaces Langkah Payau, and Jerat Rawa's knee now rises with Rawa leaping up into the head.",
      'Shroud now keeps its distance and dodges while Death Mark charges, then picks the best blow for the moment to spend it on.',
    ],
  },
  {
    id: '2026-12-15-titan-s-charge-keeps-going',
    date: '15/12/2026',
    title: "Titan's Charge keeps going",
    items: [
      "Rawa: Langkah Payau has real footwork and a pivoting sweep, Jerat Rawa ends in a clear knee to the head that floors the target, and Pusaran Sabit's last slash knocks the opponent down.",
      "Rawa's Bisa Bertakung is now Belit Akar: swamp vines wrap the opponent's legs (a jump avoids them).",
      "Prismor's Crystal Prison is now Crystal Shield: a crystal shield that stops every blow from the front for as long as Shard Blade lasts, with a quick shield bash and a shield charge that shoves the opponent back and floors them (heavier opponents are harder to floor). Shard Blade hits harder.",
      'Ordinary blows no longer stop, stun or knock down Titan while he winds up or charges; he still takes the damage. Lightning, a stun and counter abilities still stop him.',
      "To balance it, Titan's Charge now costs more stamina, hits a little lighter and takes longer to come back.",
      "Every other fighter's dash is still stopped by a staggering hit.",
      'Magix is a little weaker, DX07 and Stacey hit harder, and Goliath walks at a normal speed so he is harder to run from.',
      "Brock's Tectonic Cataclysm pillars are now solid rock while they stand: nobody can walk or be dragged through them, and Brock can keep hitting whoever is inside the circle.",
      "Ability names now say Titan: Titan's Charge and Titan Mode.",
      'The Crystal Shield now turns with your aim: it sits in front when the foe is below you and behind your body when the foe is above.',
      "Computer opponents use each fighter's own reaction time and aggression, and every opponent setting in the admin panel has an explanation.",
    ],
  },
  {
    id: '2026-12-15-admin-saving-knockdowns-and-rawa',
    date: '15/12/2026',
    title: 'Admin saving, knockdowns and Rawa',
    items: [
      'Descriptions and other admin text no longer have length limits that block saving, and a real error now has a "Show me the field" button.',
      'Knocked-down fighters no longer slide across the map; a hit on someone already on the floor barely moves them.',
      'An ability that has started now finishes even if its user is knocked down, stunned or hit (straight dashes can still be stopped by a hit).',
      '"Allow Ability Activation While Knocked Down" really lets that ability start from the floor.',
      "Rawa's ultimate is smaller and faster again, and she can cast it while knocked down.",
      "Brock's last tap blow is now a kung fu backfist to the face, with its own animation.",
      'The zombies now have darker, rotten skin and a sturdier build.',
      'Admin: a "What I changed" list with a "Go to setting" button, pasting a picture from the clipboard, and plain-English notes next to fighter settings.',
    ],
  },
  {
    id: '2026-12-15-aim-throws-brock-and-magix-fixes',
    date: '15/12/2026',
    title: 'Aim, throws, Brock and Magix fixes',
    items: [
      'Computer fighters now aim every ability at where you really are, and keep adjusting while they wind up.',
      'Thrown furniture flies in an arc and lands on its target instead of floating.',
      "Brock's rocks, wall and fist look rugged and connected; his wall is much wider, he hides behind it, and his ultimate leaves no safe spot.",
      'Magix is fully invisible to his opponent in online matches; spectators see only a small ring.',
      'The training dummy no longer stays invisible after respawning, and Local Save in the admin keeps you where you were.',
    ],
  },
  {
    id: '2026-12-14-brock-mountain-ridge',
    date: '14/12/2026',
    title:
      'Brock: a mountain ridge for Ground Step, a mountain Ground Wall, smooth cannon rocks and a pulling ultimate',
    items: [
      'Ground Step now heaves up one unbroken mountain ridge of four overlapping peaks, each bigger than the last and leaning at the enemy, with glowing seams, rubble and dust along the ground. It hits once and throws the target up and away.',
      'Ground Wall is a towering rock mountain with uneven peaks and jagged crags instead of a flat wall.',
      'Ground Cannons are smooth, naturally shaded rocks with no stripes or markings.',
      "Tectonic Cataclysm: any rock that strikes an opponent now pulls them toward the exact centre of the ultimate's circle, whichever side the rock rose on.",
    ],
  },
  {
    id: '2026-12-14-brock-a-ground-wall-that-launches-and-gr',
    date: '14/12/2026',
    title: 'Brock: a Ground Wall that launches and Ground Cannons that collapse when he is hit',
    items: [
      'Ultimates can no longer start themselves again: the blows an ultimate lands do not recharge it, so it only comes back after it has been charged again and used on purpose.',
      'Admin panel on phones: one scrolling page, the selected button stays highlighted, section list tucked into icons, fighter and ability cards two per row.',
      'KO finishers no longer flatten the defeated stickman: the body keeps its shape, with only a small squash or stretch.',
      "Ground Wall: Brock's own punch now launches the wall straight ahead much faster. It breaks apart on the first opponent or object it hits, deals its damage and disappears.",
      'Ground Cannons: if Brock is hit while the rocks are still being launched, the rocks that have not fired sink back into the ground and the volley stops.',
    ],
  },
  {
    id: '2026-12-14-better-laser-pylons-aimable-siege-protoc',
    date: '14/12/2026',
    title: 'Better Laser Pylons, aimable Siege Protocol, tidier admin, fresher tournaments',
    items: [
      'Laser Pylons look like real machines now, stand a decent distance apart near the middle of the arena, avoid furniture and walls, and each charges for four seconds before a very powerful laser that goes through walls. Each has 80 health and can be destroyed.',
      'Siege Protocol: aim freely while it charges, then one very long-range shot. Once it is fired it cannot be steered.',
      'Tournaments: a fighter no longer meets the same opponent more than twice across tournaments when another opponent is available.',
      'Admin panel reorganised into Dashboard, Game Configuration, Lore Management and a single Publishing Centre.',
      'Game-mode buttons can now have no picture at all: choose No picture in Pictures and Sounds, even when nothing was uploaded.',
      'Balance: Titan and Goliath are stronger and Inferno, Necro and Shroud are tuned toward an even spread of wins.',
    ],
  },
  {
    id: '2026-12-13-laser-pylons-attack-drone-steadier-house',
    date: '13/12/2026',
    title: 'Laser Pylons, Attack Drone, steadier house walls',
    items: [
      "Geargrind's ultimate is now Laser Pylons: two small pylons fall from the sky, and each fires a quick medium-damage laser in a straight line across the arena. They can be destroyed, and the AI knows to break them. They fold away after a short time.",
      'Attack Drone replaces Reinforced Plating: a drone that chips away at the opponent until it is destroyed or its time runs out.',
      'House arena: walls and the wall above the door no longer fade out when nobody is behind them.',
      'The AI only jumps when something really blocks it, instead of hopping at random.',
    ],
  },
  {
    id: '2026-12-13-knockdowns-stop-abilities-clashes-fought',
    date: '13/12/2026',
    title: 'Knockdowns stop abilities, clashes fought your way',
    items: [
      "Geargrind's Drone Squadron is now three slow drones (the melee drone is gone) and any enemy shot destroys one, so they can be shot down.",
      'The AI no longer hops at random when something is in front of it: it only jumps when it is really blocked by an obstacle it can clear.',
      "When a fighter is knocked down, whatever ability they were using stops at once: no dive landing, no blast going off afterwards. Rawa's ultimate keeps going once its roots are out.",
      'In a Punch Clash every fighter now throws their own strikes (Aerion fights with his palm strikes and wing slashes) instead of a shared boxing punch.',
    ],
  },
  {
    id: '2026-12-13-parkour-you-can-read-a-better-keypad',
    date: '13/12/2026',
    title: 'Parkour you can read, a better keypad',
    items: [
      'Parkour shows a dark shadow right under you while you jump, on the platform or pit below, so you can line up a landing. The old red and green landing marker is gone.',
      'Jumps are more forgiving: a jump pressed just before landing still happens, you can still jump a moment after running off an edge, and feet that just catch a platform edge are lifted onto it. The fall is snappier, and the camera pulls back and looks ahead at ledges and gaps.',
      'On the in-game keypad, holding Backspace deletes letter by letter, and a new Delete all key clears the whole text. Empty lore text can now be saved.',
      'Fighters no longer have oval muscle shapes drawn on their arms and legs. Abilities can now be renamed, re-described and given a picture and a touch-button size in the admin panel.',
    ],
  },
  {
    id: '2026-12-13-customisable-menu-buttons',
    date: '13/12/2026',
    title: 'Customisable menu buttons',
    items: [
      'Admins can change the title, description and picture of every game mode button, Other Game Modes included, and drag each title and description anywhere inside its button.',
      'Title and description sizes are set separately, and the real button shows the change as you make it. Save locally keeps it on this device (it stays after a refresh); publishing uses the same Public Save as before.',
      'The Admin Console lists every button and says whether each change is original, saved on this device only, or published.',
    ],
  },
  {
    id: '2026-12-13-stacey-and-the-game-s-own-pop-ups',
    date: '13/12/2026',
    title: "Stacey and the game's own pop-ups",
    items: [
      'Stacey now wears sharp stiletto heels that show on every kick, and her kicks hit harder. Her finisher opens with a heel strike.',
      'Showstopper replaces Lights Out: she cartwheels at her opponent, slashing with her heels. The cartwheel is the whole attack: it leaves a bleeding cut, and if it misses she finishes the cartwheel and recovers. Her stiletto heels are now part of her look, and she stands exactly as tall as before.',
      'Jealous Rage tints her face and whole body red, and Sweet Kiss stuns for exactly two seconds before the heart bursts and throws the target back.',
      "Every question and notice in the game, including the admin panel and the online lobby, now uses the game's own pop-up instead of the browser's.",
    ],
  },
  {
    id: '2026-12-13-admin-panel-redesign',
    date: '13/12/2026',
    title: 'Admin Panel redesign',
    items: [
      'The Admin Console now has a sidebar of workspaces (Dashboard, Stickman Management, Ability Management, Stats and Balancing, AI Behaviour, Game Modes, Tournament Settings, Game Configuration, Lore and Content, Assets, Admin Tools) instead of one long page. It collapses on small screens.',
      'Game Configuration is split into pages with Previous and Next, numbered page links and a clear "Page n of m". What you type is kept when you change page, and you are warned before leaving with unsaved edits.',
      'Info buttons explain settings in plain words, and fighter settings are labelled "This fighter only" against "Whole game". Local Save (private, this browser) and Public Save (everyone, after a review) are clearly separate. No setting or save feature was removed.',
    ],
  },
  {
    id: '2026-12-13-countdown-and-spectating',
    date: '13/12/2026',
    title: 'Countdown and spectating',
    items: [
      "The countdown is 3, 2, 1, FIGHT exactly one second apart, with the voice and the words driven by the same clock (online it is the server's), so they always agree.",
      'After FIGHT appears, both fighters stay frozen for another half-second, and anything pressed meanwhile is thrown away. Then FIGHT fades out quickly instead of lingering over the fighters.',
      'Spectating a 1 vs 1 shows no fighter controls at all: no buttons, joystick or ability bar, and nothing you press moves either fighter.',
    ],
  },
  {
    id: '2026-12-13-aerion-gust-impact',
    date: '13/12/2026',
    title: 'Aerion: Gust Impact',
    items: [
      'Hailing Light is stronger: more bolts, bigger and harder, and a share of them now come down on the opponent inside the circle. They are still shown first, so walking out in time avoids them.',
      'Gust Impact replaces Tailwind. Aerion gathers compressed air in his hand, then fires a fast concentrated gust at the opponent.',
      'It deals moderate damage and launches them backwards with powerful knockback. The impact is a sharp, stretched cocoon of swirling wind with pointed ends, not a round shockwave.',
    ],
  },
  {
    id: '2026-12-13-geargrind-repulsion-blaster-siege-protoc',
    date: '13/12/2026',
    title: 'Geargrind: Repulsion Blaster, Siege Protocol, Drone Squadron; Brock quake',
    items: [
      'Repulsion Blaster fires three energy blasts through his hands. The first two push back; the third hits harder and knocks the target down. Each has its own flash, sound and recoil.',
      'Siege Protocol: he kneels while a laser cannon unfolds over a long charge, then fires one huge piercing beam in a locked direction. It hits everyone on the line, and he cannot move or turn while it fires.',
      'Drone Squadron: four different drones drop in for 12 seconds and fight on their own, each with its own health (Aegiswing the toughest, Voltwing the most fragile). Voltwing stuns, Strikewing fires rapidly, Razorwing slashes in close, Aegiswing guards him with a shield that can break. They fly off when it ends, or vanish if he is defeated.',
      'Drones now behave better: Aegiswing always holds directly in front of Geargrind and turns with him, Voltwing and Razorwing circle close to the opponent, and Strikewing circles at a distance. Someone stunned by Voltwing cannot be stunned again for 3 seconds afterwards.',
      'Brock Tectonic Cataclysm: the long cracks across the circle are gone, the pillars hit harder, and people thrown up now take fall damage when they land.',
    ],
  },
  {
    id: '2026-12-13-new-fighter-stacey-the-ex',
    date: '13/12/2026',
    title: 'New fighter: Stacey the Ex',
    items: [
      'Stacey the Ex is a medium-weight cheerleader with pink pompoms. Her bat appears only for Heartbreaker, a single heavy swing with big damage and knockback.',
      'Sweet Kiss throws a pink heart you can dodge. If it lands it becomes a horned red heart that sticks to the target and always explodes after 2 seconds.',
      'Jealous Rage is a short speed and attack boost that does not stack. Lights Out is a cloth that knocks a target out; her next hit on it cannot be dodged.',
      'Flying Handbag causes bleeding. Ex Boyfriend calls one random fighter from the roster, with their real model and abilities, for 8 seconds.',
      'Ponytails and chest now move with soft spring physics; stiffness, damping and intensity can be tuned in the admin settings.',
    ],
  },
  {
    id: '2026-12-13-chronos-time-snare-chrono-slash-copies-t',
    date: '13/12/2026',
    title: 'Chronos: Time Snare, Chrono Slash copies, true Rewind',
    items: [
      'Chronos Rewind Time now heals half of the damage he really took from enemies while time was being tracked (not what he dealt).',
      'New Time Snare: a field of distorted time that shows first, so you can step out. Whoever stays is slowed more and more and frozen briefly, once.',
      'Chrono Slash sends delayed copies of the slash in from different angles, each with its own hit.',
      'Afterimage leaves a harmless temporal clone where he stood, which repeats his last blow as a pale arc and then fades.',
      'Age Acceleration briefly slows its target as the bursts of temporal damage begin.',
    ],
  },
  {
    id: '2026-12-13-ground-wall-pushes-furniture-rockier-sto',
    date: '13/12/2026',
    title: 'Ground Wall pushes furniture; rockier stone',
    items: [
      'Brock Ground Wall: when his punch sends it sliding, light furniture (chairs, bins, small tables) is carried along ahead of it and heavier pieces are jolted only slightly.',
      'If a piece is too heavy to push, the stretch of wall in front of it breaks away into rubble and the rest of the wall keeps going. Furniture can no longer stop the whole wall; solid walls and the arena edge still do.',
      'The Ground Wall, Seismic Fist, Mountain Grip and ultimate pillars are now uneven, craggy rock with jagged crests, solid all the way through, rising out of cracked and heaved ground instead of plain blocks.',
    ],
  },
  {
    id: '2026-12-12-brock-kung-fu-style',
    date: '12/12/2026',
    title: 'Brock kung-fu style',
    items: [
      'Brock now fights like a kung-fu earthbender: a low bow stance with an open lead palm and a guard hand, upright walk and run with bent arms.',
      'His punches are open-palm thrusts, a tiger-claw sweep, a two-palm drive, a spinning elbow and a flying kick; the fighter select stance matches.',
    ],
  },
  {
    id: '2026-12-12-ground-step-shatterwave-minions-dissonan',
    date: '12/12/2026',
    title: 'Ground Step, Shatterwave, minions, Dissonance',
    items: [
      'Brock Ground Step: separate rocky walls in a straight line with a clear gap between each, uneven like broken mountain rock. Each wall is solid, hits whoever it rises under, knocks them down and throws them clear.',
      'Reson Shatterwave: three separate lines of fractures spreading outward, one ahead and one leaning to each side, with a gap between them. Same damage as before.',
      'Minions whose time runs out now simply fade away; only a minion knocked out in the fight plays the knockout fall.',
      'Reson Dissonance: stuns for 3 seconds in a wider 7 metre ring.',
      'AI: a fighter that keeps failing the same jump now backs off and tries another way.',
    ],
  },
  {
    id: '2026-12-12-brock-gutrot-house',
    date: '12/12/2026',
    title: 'Brock, Gutrot, House',
    items: [
      'Brock Ground Step: one solid, continuous rock ridge. Nobody walks through or over it; whoever it rises under is hit, knocked down and thrown clear, and furniture there is knocked aside or broken.',
      'Gutrot: chest no longer rises over his head; thinner outline, narrower loincloth strips.',
      'Titan, Bohemeth and Goliath: outlines now as thin as the rest of the roster.',
      'House: two storeys, a road ring round the building, neighbours standing on the ground, nothing touching the tower.',
      'Carrying furniture that fell on its side again: it now lifts overhead.',
    ],
  },
];

/** The note the menu shows. */
export const LATEST_UPDATE: UpdateNote = UPDATES[0]!;
