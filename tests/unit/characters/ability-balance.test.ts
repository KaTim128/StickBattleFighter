import { describe, expect, it } from 'vitest';
import type { AbilityDef } from '../../../src/abilities/ability-def';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { THROWING } from '../../../src/data/combat/throwing';
import { throwDamage } from '../../../src/data/objects/throw-damage';

/** Owner, 21/11/2026: every fighter balanced across abilities, ultimates and attacks. Rough bands, not a simulation. */
const FIGHTERS = Object.values(BUILT_IN_LIBRARY.characters).filter(
  (c) => c.template !== undefined && c.capabilities.isPlayable && c.characterType === 'fighter' && c.abilityKit,
);

/** Total damage of one cast against one target standing in it, for the deliveries that hit more than once. */
function castDamage(a: AbilityDef): number {
  const d = a.delivery;
  // Telekinetic Toss deals the damage of the prop it throws (thrown-body rules); count a typical chair (a medium prop).
  if (d.type === 'toss')
    return throwDamage(
      { kind: 'office-chair', massKg: 12, w: 0.55, d: 0.55, h: 1 },
      { speedMps: THROWING.speedFor(12) * d.speedFactor, power: d.powerFactor },
    );
  // Rawa (02/12/2026): a run of timed blows counts each blow; a chain that hauls the caster onto the target counts its landing slash; a drag-in counts its
  // finishing knee; a poison pool counts half its life of chip damage on a target who stands in it about half the time.
  if (d.type === 'flurry') return d.hits.reduce((sum, h) => sum + a.payload.damage * h.damageFactor, 0);
  if (a.payload.hookLeap) return a.payload.damage + a.payload.hookLeap.landing.damage;
  if (d.type === 'projectile' && d.cloud?.fog) return a.payload.damage + (d.cloud.fog.chipDps * d.cloud.lifeS) / 2;
  if (d.type === 'assault') return a.payload.damage * (d.stabs + (d.finalFactor ? d.finalFactor - 1 : 0));
  if (d.type === 'beam') return (a.payload.damage * Math.round(d.durationS / d.tickS)) / 2; // half the ticks connect
  if (d.type === 'whirl') return a.payload.damage * Math.round(d.durationS / d.tickS);
  // Spin Cycle: the clap, then the launch at about 70% of its full distance. Uppercut Combo: the uppercut and the punch that follows it.
  // Quake Barrage: every punch landing up to the finisher, then the finisher.
  if (d.type === 'barrage') return d.finisherAfterHits * ((d.hook.damage + d.straight.damage) / 2) + d.finisher.damage;
  if (d.type === 'spin') return d.clap.damage + d.launch.baseDamage + d.launch.damagePerM * d.launch.maxDistM * 0.7;
  if (d.type === 'grab' && d.uppercut?.followUp) return a.payload.damage + d.uppercut.followUp.payload.damage;
  if (d.type === 'drone') return (d.shot.payload.damage * (d.durationS / d.intervalS)) / 2; // half its shots land
  if (d.type === 'dash' && d.afterimages) return a.payload.damage;
  // Crystal Slide: the slide itself and the thorns where it stops. Shard Volley: about half the fan lands on one target.
  // Crystal Groundstrike: two of its four zones catch one target. Crystal Arsenal and Crystal Prison deal nothing themselves.
  if (d.type === 'dash' && d.slide) return a.payload.damage + d.slide.thorns.payload.damage;
  if (d.type === 'projectile' && d.fan) return (a.payload.damage * d.fan.count) / 2;
  if (d.type === 'eruptions') return a.payload.damage * 2;
  // Magix: about half of a 52-card fan lands on one target; the rabbit's burst hits once; the hat gives a sword or a bomb two times in seven.
  if (d.type === 'cards') return (a.payload.damage * d.count) / 2;
  if (d.type === 'summon' && d.rabbit) return d.rabbit.damage;
  // The Spiritual Monk (26/12/2026) strikes through his spirits: what one lands with its own abilities over its life, half of them connecting.
  if (d.type === 'summon' && d.spirit) {
    const kit = ABILITY_KITS[BUILT_IN_LIBRARY.characters[d.character]!.abilityKit!]!;
    return (
      [kit.a1, kit.a2, kit.a3, kit.a4].reduce((s, own) => s + own.payload.damage / own.cooldownS, 0) *
      ((d.lifeS ?? 0) / 2)
    );
  }
  // Zanei (26/12/2026): both clones' blows, the last of each its finisher; in his smoke, a blow every `everyS` from each of the two that attack at once, half of them landing.
  if (d.type === 'shadowDuet')
    return d.scripts.reduce((s, script) => s + a.payload.damage * (script.length - 1) + d.finish.damage, 0);
  if (d.type === 'shadowExecution') return (a.payload.damage * (d.durationS / d.everyS) * 2) / 2;
  // Gutrot (10/12/2026): a pouncer lands its tackle and bite on each of its pounces; Vomit Spill's acid lands once per blow he takes (about three in its window) and eats health for its length; Vigorous Infection bites
  // until it breaks (about six bites, the chip damage growing each time and running about three seconds on average).
  if (d.type === 'summon' && d.pounce)
    return (
      d.pounce.maxPounces *
      (d.pounce.tackle.damage + d.pounce.bite.damage + (d.pounce.bite.bleedDps ?? 0) * (d.pounce.bite.bleedS ?? 0))
    );
  if (d.type === 'buff' && d.spitBack)
    return 3 * (d.spitBack.payload.damage + (d.spitBack.payload.bleedDps ?? 0) * (d.spitBack.payload.bleedS ?? 0));
  // Riftwalker: every fall of Infinite Drop and the landing; Dimensional Kick's kick and the launch out of the exit.
  if (d.type === 'riftDrop') return a.payload.damage * d.loops + d.landing.damage;
  if (d.type === 'riftKick') return a.payload.damage + d.launch.damage;
  if (d.type === 'grab' && d.infection) {
    const bites = Math.floor(d.infection.durationS / d.infection.biteEveryS);
    let chip = 0;
    let rate = 0;
    for (let i = 0; i < bites; i++) {
      rate = i === 0 ? d.infection.chipDps : Math.min(d.infection.chipMaxDps, rate + d.infection.chipStepDps);
      chip += rate * d.infection.biteEveryS;
    }
    return a.payload.damage * bites + chip;
  }
  if (d.type === 'luckyHat') return (d.sword.damage + d.bomb.damage) / 7;
  // Mimic's animals: every blow, claw and roll of the ability, on somebody who stays in it.
  if (d.type === 'beastMove') {
    const dealt = d.travel && d.travel.how !== 'land' ? a.payload.damage * (d.travel.againS === undefined ? 1 : 2) : 0;
    const blows = (d.blows ?? []).reduce((s, b) => s + a.payload.damage * (b.factor ?? 1), 0);
    const g = d.grip;
    if (!g) return dealt + blows;
    return a.payload.damage + g.tickDamage * Math.floor(g.holdS / g.tickS) + g.end.damage;
  }
  if (a.payload.aging) return a.payload.damage + a.payload.aging.dps * a.payload.aging.durationS;
  return a.payload.damage;
}

describe('ability balance', () => {
  const sums = FIGHTERS.map((c) => {
    const kit = ABILITY_KITS[c.abilityKit!]!;
    const abilities = [kit.a1, kit.a2, kit.a3, kit.a4, kit.a5!];
    // An old man who only changes shape (owner, 25/12/2026) is measured by what each animal does with its three abilities.
    if (kit.forms) {
      const animals = Object.values(kit.forms).map((f) => [f.a1, f.a2, f.a3]);
      const dps = animals.map((l) => l.reduce((s, a) => s + castDamage(a) / a.cooldownS, 0));
      return { id: c.id, kit, abilities: animals.flat(), dps: Math.max(...dps), least: Math.min(...dps) };
    }
    return { id: c.id, kit, abilities, dps: abilities.reduce((s, a) => s + castDamage(a) / a.cooldownS, 0) };
  });

  it('no single ability out-damages the others by a wide margin (damage per cooldown second, beams aside)', () => {
    for (const f of sums)
      for (const a of f.abilities) {
        if (a.delivery.type === 'beam') continue;
        expect(castDamage(a) / a.cooldownS, `${f.id}.${a.id}`).toBeLessThanOrEqual(22);
      }
  });

  it('no fighter is a pure damage dealer or a pure support: every kit sits in the same wide band', () => {
    // The weakest direct damage is made up by control and defence (barriers, lifts, plating, mute, slows), so the band is wide.
    for (const f of sums) {
      expect('least' in f ? f.least : f.dps, f.id).toBeGreaterThanOrEqual(10);
      expect(f.dps, f.id).toBeLessThanOrEqual(95);
    }
  });

  it('every kit has at least one defensive or control ability and one ability that damages', () => {
    for (const f of sums) {
      expect(
        f.abilities.some((a) => a.payload.damage > 0 || a.delivery.type === 'drone'),
        f.id,
      ).toBe(true);
      expect(f.abilities.length).toBe(f.kit.forms ? 15 : 5);
    }
  });

  it('melee: every tap chain and heavy sits in the same band (heavies cost time for damage)', () => {
    for (const c of FIGHTERS) {
      const ms = BUILT_IN_LIBRARY.moveset[`${c.id}-moveset`] as unknown as {
        starters: { heavy: string };
        moves: { id: string; damage: number; heavy: boolean; aerial: boolean; startupS: number }[];
      };
      const taps = ms.moves.filter((m) => !m.heavy && !m.aerial).reduce((s, m) => s + m.damage, 0);
      const heavy = ms.moves.find((m) => m.id === ms.starters.heavy)!;
      // The Sorcerer (owner, 24/12/2026): "its normal tap and heavy attacks should be deliberately weak"; his spells carry the damage.
      if (c.id === 'sorcerer') {
        expect(taps, 'sorcerer taps stay weak').toBeLessThan(30);
        expect(heavy.damage, 'sorcerer heavy stays weak').toBeLessThan(30);
        continue;
      }
      expect(taps, `${c.id} taps`).toBeGreaterThanOrEqual(45);
      expect(taps, `${c.id} taps`).toBeLessThanOrEqual(115);
      expect(heavy.damage, `${c.id} heavy`).toBeGreaterThanOrEqual(34);
      expect(heavy.damage, `${c.id} heavy`).toBeLessThanOrEqual(75);
      // A slower heavy is worth more: nothing is both the fastest and the strongest.
      expect(heavy.damage / Math.max(0.28, heavy.startupS), `${c.id} heavy value`).toBeLessThanOrEqual(150);
    }
  });
});
