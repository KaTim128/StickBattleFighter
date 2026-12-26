# Zanei: the owner's brief (26/12/2026)

The brief calls him "Shadow". The owner then asked for a name of his own (26/12/2026); he is **Zanei**, from *zan'ei*, the shadow left behind. Concept picture: `concept.jpg`.

---

document:
Update the existing Stickman Arena project only. Create a new playable fighter called Shadow, a supernatural shadow powered ninja specialising in deception, teleportation, martial arts, shadow clones and battlefield control.

Before implementing anything, inspect the existing project architecture, fighter systems, character assets, animations, abilities, hit detection, visual effects and relevant documentation, especially STICKMAN_ARENA_MASTER_SPEC.md and CLAUDE.md.

Reuse existing systems wherever possible. Do not rewrite unrelated mechanics or create redundant documentation.

1. Character design

Shadow should be a slim, agile supernatural ninja with a distinctive ninja silhouette.

Visual design requirements

1. Dark charcoal and black ninja outfit with subtle dark violet accents.
2. Fitted ninja hood and covered face.
3. Wrapped forearms, lightweight shin guards and ninja footwear.
4. Subtle shadow particles and dark energy tendrils flowing around his limbs.
5. No visible eyes or mouth.
6. Maintain the existing Stickman Arena proportions, outlines, shading, textures and 2.5D presentation.

His selection pose should feature a low ninja fighting stance with one hand extended and the other close to his body. His posture should communicate agility, discipline and readiness to attack.

2. Fighting style

Shadow must have a genuinely distinctive ninja fighting style.

Implement low crouching stances, rapid directional footwork, quick punches, elbow strikes, spinning kicks, backflips, evasive rolls and sudden teleportation movements.

His movement should feel lightweight and precise. Avoid generic standing animations and ordinary punching sequences.

His attacks should combine traditional ninja martial arts with supernatural shadow energy.

3. Abilities

Ability 1. Shadow Veil

Shadow transforms his entire body into a fast moving stream of darkness and dashes through opponents.

When passing through an opponent, their vision experiences three stages.

First, their screen briefly turns almost completely black. Second, the blackness transitions into heavily blurred vision. Third, their vision gradually returns to normal.

Shadow reforms behind the opponent and can immediately follow up with another attack or ability.

This ability deals no direct damage. Ensure only affected opponents experience the visual effect.

Ability 2. Shadow Zone

Shadow creates a large circular zone of dense supernatural darkness.

Inside the zone, Shadow has completely clear vision and can track all opponents normally.

Opponents inside experience heavily obscured vision and struggle to locate fighters. Their movement speed and attack animations are also slowed.

Shadow can move freely and rapidly throughout the zone.

The zone deals no damage.

Ability 3. Shadow Storm

Shadow summons two enormous rotating shadow tornadoes at separate locations.

The tornadoes move independently across the battlefield rather than perfectly tracking opponents.

Any opponent caught inside either tornado experiences heavily blurred vision for 6 seconds.

Shadow can move freely through both tornadoes without suffering visual impairment.

The tornadoes deal no direct damage.

Ability 4. Shadow Substitution

When activated, Shadow instantly disappears into darkness while dodging and leaves behind a realistic stationary shadow sculpture of himself.

The real Shadow reappears nearby and remains fully controllable, allowing him to attack immediately.

If an opponent attacks the sculpture, it explodes into a dense burst of darkness, temporarily blurring their vision and disrupting their movement.

If nobody attacks it, the sculpture gradually dissolves.

The sculpture must convincingly resemble Shadow rather than appearing as a generic shadow cloud.

Ability 5. Shadow Jutsu

Shadow performs a ninja hand gesture and summons two independent shadow clones beside himself.

Both clones rush towards the targeted opponent from different directions.

They perform coordinated ninja attacks, including punches, kicks, spinning strikes and shadow infused finishing blows.

If their attacks connect, they deal high combined damage.

The clones must approach from different angles and have individual attack animations. They must not simply overlap or follow identical paths.

Opponents should be able to dodge or interrupt the clones.

Ability 6. Shadow Step Feint

Shadow creates a moving shadow duplicate that rapidly rushes towards an opponent.

The duplicate resembles the real Shadow and approaches as if preparing to attack.

There are two possible outcomes.

If the opponent attacks the duplicate, it immediately triggers a dark smoke bomb explosion that briefly blinds and stuns the opponent.

The real Shadow can then appear from another direction and perform a follow up attack.

If the opponent does not attack the duplicate, it simply disappears after a short duration.

The real Shadow does not automatically attack, teleport behind the opponent or perform a forced counterattack.

This ability must reward successful deception rather than guarantee a free hit.

Ability 7. Shadow Impale

Shadow raises one hand and marks an opponent with a dark shadow beneath their feet.

After a short warning animation, several sharp shadow spikes erupt from the ground beneath the target in rapid succession.

The final and largest spike launches the opponent backwards with substantial damage.

The attack should have a noticeable ground distortion before the spikes emerge, allowing opponents to dodge.

Implement proper hit detection, knockback and impact animations.

Ability 8. Shadow Orb

Shadow brings both hands together and gathers dark energy between his palms, compressing it into a dense spherical shadow orb.

He then thrusts one hand forward and launches the orb towards the opponent at high speed.

When it connects, the orb detonates into a powerful circular explosion of darkness.

Effects include moderate to high damage, significant knockback and a brief stagger that can interrupt attacks where appropriate.

The projectile can hit multiple opponents standing close together but must not automatically track targets.

Give it a distinctive charging animation, projectile trail and satisfying impact explosion.

4. Ultimate. Shadow Realm

Move the original Shadow Zone concept into the ultimate slot.

Shadow places his hand on the ground and releases an enormous wave of darkness that spreads across the arena, transforming the battlefield into his own Shadow Realm.

The entire arena becomes covered in dense supernatural darkness with flowing shadow particles and subtle environmental distortion.

Inside the realm, Shadow has completely clear vision and can see all opponents.

Opponents experience heavily blurred and obscured vision, making it extremely difficult to locate Shadow and track other fighters.

Their movement speed and attack animations are slowed.

Shadow gains significantly increased movement speed and can rapidly travel through the darkness.

The ultimate should last for a limited duration and create a major tactical advantage rather than directly dealing damage.

Do not make the screen completely black for opponents. They must retain enough visibility to recognise incoming attacks and continue playing.

5. Animation and visual quality

Every ability must have its own distinctive animation.

Prioritise fluid ninja movement, convincing teleportation, realistic clone behaviour, detailed shadow particles, strong impact effects and smooth transitions.

Shadow clones must have proper body proportions and must not appear as flat silhouettes.

His shadow energy should look like supernatural darkness with layered depth, subtle violet highlights and flowing tendrils.

Avoid excessive outlines, flat effects, generic smoke clouds or overly bright purple energy.

6. Balance and performance

Ensure all abilities have appropriate cooldowns, damage values and counterplay.

High damage abilities should have readable windups or dodge opportunities.

Visual blindness and blur effects must only affect the appropriate opponents.

Ensure all abilities work correctly in 1v1, 2v2 and 4v4, including AI controlled fighters.

Optimise all particle effects, clones, screen effects and teleportation systems for mobile and desktop. Avoid excessive CPU or GPU usage, phone heating, flickering and frame drops.

7. Final testing

Test every ability individually and in combination.

Verify that Shadow can use his abilities while moving, that clones attack correctly, that Shadow Substitution triggers only when struck, and that Shadow Step Feint does not force an attack when the opponent ignores the duplicate.

Test Shadow Realm with multiple opponents and ensure the visual effects do not interfere with gameplay.

Maintain compatibility with the existing game systems and do not break any existing fighters or abilities.
