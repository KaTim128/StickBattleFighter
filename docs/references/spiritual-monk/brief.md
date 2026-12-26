<!-- The owner's brief, 26/12/2026, as sent. -->

document:
Here is the revised full prompt. Guardian Intercept is now primarily a defensive protector whose job is to prevent opponents from getting close enough to destroy the monk's Jade Barrier. It should not behave like another offensive summon.

# Update Existing Stickman Arena Project — Spiritual Summoner Monk

Update the existing Stickman Arena project only. Before making changes, inspect the existing fighter models, character proportions, materials, shading, outlines, animations, summon systems, defensive mechanics and ability implementations. Reuse existing systems wherever possible and avoid rewriting unrelated mechanics.

## 1. Character Design and Appearance

Create a unique male spiritual monk who specialises in summoning translucent green spiritual creatures to fight and protect him.

His main colour palette should be emerald green, jade, dark green and subtle gold accents.

He wears detailed layered monk robes with spiritual markings, textured fabric and decorative elements. His silhouette must be distinctive and immediately recognisable.

His default combat stance is unusual. He floats cross-legged inside a transparent emerald green Jade Barrier, with his hands positioned as though he is controlling his summoned creatures remotely.

The monk must remain visibly seated cross-legged while floating. Give him subtle floating movements, hand gestures and spiritual energy animations to make him feel alive rather than like a stationary model.

The Jade Barrier should have layered transparency, intricate spiritual symbols, subtle rotating patterns, reflections and visible energy ripples when struck.

## 2. Main Summon — Spectral Knight

Summon a massive translucent emerald green knight approximately the same height and size as Titan.

Give it a distinctive heavy knight appearance with detailed spectral armour, a large sword, broad shoulders and a powerful silhouette.

Its body should have transparent green spiritual energy with defined outlines, internal glowing details, shadows and highlights.

It should fight independently using heavy sword swings, overhead strikes, shield blocks and charging attacks.

The knight must have its own health, hitboxes, attack animations and limited summon duration. It should be possible for opponents to attack and defeat it.

Its movements should feel heavy and powerful, with convincing weight transfer and recovery animations.

## 3. Five Abilities

**Ability 1 — Spectral Knight**

Summon the giant spectral knight to fight nearby enemies. It automatically identifies opponents and uses a mixture of heavy attacks, defensive blocks and charges.

**Ability 2 — Jade Repulsion**

The monk releases a powerful circular emerald shockwave from his Jade Barrier.

All nearby opponents are knocked backwards, creating distance when enemies approach and attempt to break the bubble.

The effect should originate from the monk's barrier and visibly expand outwards. Stronger enemies should experience reduced knockback.

This is an emergency defensive ability with a proper cooldown, not an endlessly repeatable attack.

**Ability 3 — Guardian Intercept**

This is primarily a defensive protection ability, not an offensive summon.

The monk summons a translucent green spiritual guardian that positions itself around or directly in front of the Jade Barrier.

Its main purpose is to protect the monk from opponents attempting to approach, attack or break his bubble.

The guardian should actively monitor nearby threats and react defensively.

When an opponent approaches too closely, the guardian should use its arms, shield or body to push them backwards with a powerful defensive knockback.

When an opponent attempts to attack the Jade Barrier, the guardian should intercept the attack where possible, physically block the incoming strike or ability and force the attacker away.

It should also react to incoming projectiles and enemy abilities using appropriate blocking or deflection animations, provided the existing combat system allows those interactions.

The guardian should not aggressively chase enemies across the arena. It should prioritise staying near the monk and protecting the barrier.

Its attacks should deal only light damage. Damage is secondary to its defensive purpose. It should primarily interrupt attacks, create distance, knock opponents backwards and prevent sustained pressure against the bubble.

Give it a dedicated protective stance, with its arms spread or shield raised while guarding. When an enemy approaches, it should smoothly transition into a defensive interception animation.

The guardian should have its own health and limited duration. Opponents must be able to defeat it through sustained attacks.

Ensure it cannot block every attack indefinitely, create permanent knockback loops or make the monk completely invulnerable.

**Ability 4 — Spiritual Sanctuary**

The monk reinforces his Jade Barrier with additional spiritual energy.

The barrier temporarily gains increased durability and slowly regenerates some of its durability while the ability remains active.

The monk also gains resistance to knockback and interruption.

Show additional emerald energy layers forming around the existing bubble, with rotating spiritual symbols and a visible reinforcement animation.

The effect must have a limited duration and cooldown. It must not allow unlimited barrier regeneration or permanent protection.

**Ability 5 — Spirit Command**

The monk empowers all currently active summoned creatures.

They gain increased movement speed, attack speed and damage for a short duration.

Their emerald energy becomes brighter, their outlines become more prominent and their attack animations become more aggressive.

This should work with the Spectral Knight and Guardian Intercept without changing their fundamental roles. Guardian Intercept must remain primarily defensive even while empowered.

## 4. Ultimate — Celestial Guardian

The monk raises both hands while his Jade Barrier expands into a large spiritual formation.

An enormous celestial knight emerges through a dramatic emerald summoning effect.

It should be significantly larger and more imposing than the normal Spectral Knight, with intricate ancient armour, powerful spiritual energy and a massive weapon.

The celestial guardian performs a series of devastating attacks against nearby opponents, finishing with a powerful ground slam that creates a large emerald shockwave.

Give the ultimate a distinctive summoning sequence, powerful animations and impressive impact effects.

## 5. Visual Quality and Animation Requirements

All characters and summoned creatures must match the existing Stickman Arena 2.5D visual style.

Do not make them look like generic realistic 3D monsters or unrelated fantasy game models.

Use consistent body proportions, defined outlines, layered materials, detailed shading, realistic lighting, proper shadows and strong highlights.

The transparency of the summoned creatures must still allow their bodies, armour and limbs to remain clearly visible during combat.

Give the knight and guardian different silhouettes and personalities. The knight should look like a powerful offensive warrior, while Guardian Intercept should look like a dedicated protector.

Make the monk's floating meditation pose visually convincing, with natural hand movements and subtle body movement while seated cross-legged.

Ensure all defensive animations clearly communicate when the guardian is blocking, intercepting, deflecting or knocking an opponent away.

## 6. Gameplay and Performance

Ensure all summons have proper health, damage, hitboxes, collision, targeting and duration management.

Guardian Intercept must prioritise the monk over chasing enemies. It must protect the Jade Barrier without becoming an unstoppable defensive wall.

Ensure the Jade Barrier has clear durability feedback, including visible damage reactions and a proper destruction animation.

Prevent defensive abilities from stacking into permanent invulnerability.

Ensure everything works correctly in 1v1, 2v2 and 4v4, including summon ownership, target selection and multiplayer damage registration.

Limit unnecessary particle effects and expensive calculations. Maintain smooth performance on desktop and mobile, especially during 4v4 battles.

Test every ability, summon interaction, barrier damage calculation, cooldown, interruption and death cleanup.

Do not leave placeholder animations or incomplete visual effects. Complete the implementation to the same quality standard as the existing polished fighters.

The key distinction is that the Spectral Knight is the monk's main offensive summon, while Guardian Intercept is his personal bodyguard. This makes protecting the bubble an actual gameplay mechanic rather than simply giving the monk a large health shield.
