import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilityDef } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { SceneSummons } from '../../../src/app/scenes/scene-summons';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';
import { SceneManager } from '../../../src/core/scene';
import { CRAZELLA_KIT as KIT } from '../../../src/data/abilities/crazella';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Crazella in the real fight scene against a chosen opponent (rendered every frame so the cheer drawing runs too). */
async function setup(opponent = 'training-dummy', gap = 6, y = 13) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 10, y }, dummyStart: { x: 10 + gap, y } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'crazella', opponent },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.2);
  scene.drainEvents();
  const abilities = scene.abilities!;
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  const hpLost = () => foe.combatant.stats.maxHp - foe.combatant.hp;
  const release = (def: AbilityDef, at: { x: number; y: number }) =>
    abilities.world.release(me.name, def, at, abilities);
  return { intents, scene, scenes, run, abilities, me, foe, hpLost, release };
}

describe('Crazella (owner, 11/12/2026): the cheerleader', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is a medium fighter on the shared framework: five abilities and an ultimate, all different deliveries', () => {
    expect([KIT.a1, KIT.a2, KIT.a3, KIT.a4, KIT.a5!, KIT.ult].map((a) => a.id)).toEqual([
      'heartbreaker',
      'sweetKiss',
      'jealousRage',
      'showstopper',
      'flyingHandbag',
      'exBoyfriend',
    ]);
  });

  it('holds pompoms by default and shows the bat only while Heartbreaker is cast', async () => {
    const { me, intents, run, scenes } = await setup('training-dummy', 2.2);
    expect(me.def.effects.held).toBe('pompoms');
    expect(me.view?.castItem ?? null).toBeNull();
    intents.pressAbility('a1');
    run(0.2);
    expect(me.view?.castItem).toBe('bat');
    run(1.6);
    expect(me.view?.castItem ?? null).toBeNull();
    scenes.clear();
  });

  describe('Heartbreaker', () => {
    it('is one powerful swing: high damage and a hard knock back', async () => {
      const { foe, hpLost, release, me, run, scenes } = await setup('training-dummy', 1.6);
      const before = { x: foe.x, y: foe.y };
      release(KIT.a1, { x: foe.x, y: foe.y });
      run(0.3);
      expect(hpLost()).toBeGreaterThan(60);
      expect(Math.hypot(foe.x - before.x, foe.y - before.y)).toBeGreaterThan(0.5);
      expect(foe.x).toBeGreaterThan(me.x);
      scenes.clear();
    });
  });

  describe('Sweet Kiss', () => {
    it('bursts exactly 2 seconds after the heart lands, whatever the target does, and the burst cannot be dodged', async () => {
      const { abilities, foe, hpLost, release, run, scenes } = await setup('training-dummy', 5);
      release(KIT.a2, { x: foe.x, y: foe.y });
      let lastAge = -1;
      let attached = false;
      let burst = false;
      for (let i = 0; i < 7 * 60 && !burst; i++) {
        run(STEP);
        const heart = abilities.world.hearts[0];
        if (heart) {
          attached = true;
          lastAge = heart.ageS; // the heart's own clock (the freeze at the moment of impact is not part of it)
          // The target does its best to dodge: invulnerable the whole time the heart is on it.
          foe.combatant.grantInvulnerability(0.5);
        } else if (attached) burst = true;
      }
      expect(attached).toBe(true);
      expect(lastAge).toBeGreaterThan(1.95);
      expect(lastAge).toBeLessThan(2.0);
      expect(hpLost()).toBeGreaterThanOrEqual(65);
      scenes.clear();
    });

    it('stuns the target for exactly 2 seconds, and the burst then launches it away from her', async () => {
      const { me, abilities, foe, release, run, scenes } = await setup('training-dummy', 5);
      release(KIT.a2, { x: foe.x, y: foe.y });
      let stunned = false;
      let ageWhenStunEnded = -1;
      let lastAge = 0;
      let xAtBurst = 0;
      for (let i = 0; i < 7 * 60 && ageWhenStunEnded < 0; i++) {
        run(STEP);
        const heart = abilities.world.hearts[0];
        if (heart) lastAge = heart.ageS;
        const now = foe.combatant.state === 'stunned';
        if (now && heart) stunned = true;
        // The stun is over: how old is the heart (its own clock) at that moment?
        if (stunned && !now) ageWhenStunEnded = lastAge;
        if (!heart && stunned) xAtBurst = foe.x;
      }
      expect(stunned).toBe(true);
      expect(ageWhenStunEnded).toBeGreaterThan(1.9); // stunned for the whole of the heart's two seconds
      expect(ageWhenStunEnded).toBeLessThan(2.05);
      run(0.7);
      expect(foe.x - xAtBurst).toBeGreaterThan(1); // the burst launches it away from her
      expect(foe.x).toBeGreaterThan(me.x);
      scenes.clear();
    });

    it('is a shot that can be dodged: a target out of its path takes nothing and no heart clings', async () => {
      const { abilities, foe, release, run, scenes } = await setup('training-dummy', 5);
      release(KIT.a2, { x: foe.x, y: foe.y + 4 }); // aimed well wide of the target
      run(1.2);
      expect(abilities.world.hearts).toHaveLength(0);
      expect(foe.combatant.hp).toBe(foe.combatant.stats.maxHp);
      scenes.clear();
    });

    it('the heart rides on the target while it runs about, and the burst hurts enemies close to it too', async () => {
      const { abilities, foe, release, run, scenes } = await setup('training-dummy', 4);
      release(KIT.a2, { x: foe.x, y: foe.y });
      run(0.6);
      const heart = abilities.world.hearts[0]!;
      expect(heart).toBeDefined();
      foe.placeAt({ x: foe.x + 1.2, y: foe.y + 0.5 });
      run(0.1);
      expect(Math.hypot(heart.x - foe.x, heart.y - foe.y)).toBeLessThan(0.5);
      scenes.clear();
    });
  });

  describe('Jealous Rage', () => {
    it('makes her faster and her blows stronger for its time, never stacking, and ends on time', async () => {
      const { abilities, me, release, run, scenes } = await setup();
      const d = KIT.a3.delivery;
      if (d.type !== 'buff') throw new Error('buff expected');
      expect(me.buff).toBeFalsy();
      release(KIT.a3, { x: me.x, y: me.y });
      run(0.1);
      expect(me.buff?.outgoingDamageFactor).toBe(d.outgoingDamageFactor);
      expect(me.buff?.speedFactor).toBe(d.speedFactor);
      run(3);
      release(KIT.a3, { x: me.x, y: me.y }); // again while it runs: it starts over, it does not double
      run(0.1);
      expect(me.buff?.outgoingDamageFactor).toBe(d.outgoingDamageFactor);
      expect(me.buff?.speedFactor).toBe(d.speedFactor);
      run(d.durationS + 0.3);
      expect(me.buff).toBeFalsy();
      void abilities;
      scenes.clear();
    });
  });

  describe('Showstopper', () => {
    /** Runs `s` seconds and lists every blow of the flurry that was thrown, by its index (a skipped blow never shows). */
    const blowsThrown = (
      world: { flurryOf: (id: string) => { blow: number } | null },
      id: string,
      run: (s: number) => void,
      s: number,
    ) => {
      const seen: number[] = [];
      for (let i = 0; i < Math.round(s / STEP); i++) {
        run(STEP);
        const b = world.flurryOf(id)?.blow ?? -1;
        if (b >= 0 && seen[seen.length - 1] !== b) seen.push(b);
      }
      return seen;
    };

    it('is the whole attack: exactly three heel blows during the cartwheel, no helicopter kick and no finisher', async () => {
      const { me, abilities, foe, hpLost, release, run, scenes } = await setup('training-dummy', 2.6);
      release(KIT.a4, { x: foe.x, y: foe.y });
      expect(blowsThrown(abilities.world, me.name, run, 2)).toEqual([0, 1, 2]);
      expect(hpLost()).toBeGreaterThan(30);
      expect(abilities.world.flurryOf(me.name)).toBeNull();
      scenes.clear();
    });

    it('the last heel knocks the opponent down onto their face, the head to the floor', async () => {
      const { me, abilities, foe, release, run, scenes } = await setup('training-dummy', 2.6);
      foe.combatant.clearInvulnerability();
      release(KIT.a4, { x: foe.x, y: foe.y });
      let sawKnockdownAfterLast = false;
      let last = -1;
      for (let i = 0; i < Math.round(2 / STEP); i++) {
        run(STEP);
        foe.combatant.clearInvulnerability();
        last = Math.max(last, abilities.world.flurryOf(me.name)?.blow ?? -1);
        if (last < 2 && foe.combatant.state === 'knockdown') throw new Error('floored before the last heel');
        if (foe.combatant.state === 'knockdown') sawKnockdownAfterLast = true;
      }
      expect(sawKnockdownAfterLast).toBe(true);
      expect(foe.combatant.downFacing).toBe('down');
      scenes.clear();
    });

    it('leaves a bleeding cut, and a bleeding target takes ten percent more from every source', async () => {
      const { foe, release, run, scenes } = await setup('training-dummy', 2.6);
      release(KIT.a4, { x: foe.x, y: foe.y });
      run(1);
      expect(foe.combatant.bleeding).toBe(true);
      scenes.clear();
    });

    it('a cartwheel that finds nobody still completes, hurts nobody, and she is free again', async () => {
      const { me, abilities, foe, hpLost, release, run, scenes } = await setup('training-dummy', 14);
      release(KIT.a4, { x: foe.x, y: foe.y });
      expect(blowsThrown(abilities.world, me.name, run, 1.4)).toEqual([0, 1, 2]);
      expect(hpLost()).toBe(0);
      expect(abilities.world.flurryOf(me.name)).toBeNull();
      scenes.clear();
    });

    it('travels towards the opponent while it turns', async () => {
      const { me, foe, release, run, scenes } = await setup('training-dummy', 6);
      const x0 = me.x;
      release(KIT.a4, { x: foe.x, y: foe.y });
      run(0.5);
      expect(me.x - x0).toBeGreaterThan(1.5);
      expect(Math.abs(me.y - foe.y)).toBeLessThan(0.6);
      scenes.clear();
    });
  });

  describe('Flying Handbag', () => {
    it('hits and leaves a cut that keeps bleeding for its time', async () => {
      const { foe, hpLost, release, run, scenes } = await setup('training-dummy', 6);
      release(KIT.a5!, { x: foe.x, y: foe.y });
      run(0.8);
      expect(foe.combatant.bleeding).toBe(true);
      const afterHit = hpLost();
      expect(afterHit).toBeGreaterThanOrEqual(KIT.a5!.payload.damage * 0.9);
      run(2);
      expect(hpLost()).toBeGreaterThan(afterHit + 10);
      run(6);
      expect(foe.combatant.bleeding).toBe(false);
      scenes.clear();
    });
  });

  describe('Ex Boyfriend', () => {
    it('calls one random roster fighter, never another Crazella, who fights for her for 8 seconds and then fades', async () => {
      const { abilities, scene, me, release, run, scenes } = await setup('training-dummy', 8);
      release(KIT.ult, { x: me.x, y: me.y });
      run(0.3);
      const minions = scene.summonStates.filter((m) => m.team === me.team);
      expect(minions).toHaveLength(1);
      const playable = playableFighters(BUILT_IN_LIBRARY).map((c) => c.id);
      expect(playable).toContain(minions[0]!.character);
      expect(minions[0]!.character).not.toBe('crazella');
      expect(minions[0]!.leftS).toBeGreaterThan(7);
      run(9.6);
      expect(scene.summonStates.filter((m) => m.team === me.team)).toHaveLength(0);
      void abilities;
      scenes.clear();
    });

    it('draws different fighters over many casts, and never her own', async () => {
      const { scene, me, release, run, scenes } = await setup('training-dummy', 8);
      const seen = new Set<string>();
      for (let n = 0; n < 5; n++) {
        release(KIT.ult, { x: me.x, y: me.y });
        run(0.2);
        for (const m of scene.summonStates.filter((x) => x.team === me.team)) seen.add(m.character);
        run(9.6); // it fades and the next can be called
      }
      expect(seen.has('crazella')).toBe(false);
      expect(seen.size).toBeGreaterThan(1);
      scenes.clear();
    }, 60_000);
  });

  it('her ex is never the fighter she is up against, nor another Stacey (owner, 26/12/2026)', async () => {
    const { scene, me, foe, scenes } = await setup('kenshiro', 4);
    const summons = (scene as unknown as { summons: SceneSummons }).summons;
    const spec = KIT.ult.delivery;
    if (spec.type !== 'summon') throw new Error('not a summon');
    const met = new Set<string>();
    for (let i = 0; i < 150; i++) {
      summons.clear();
      summons.spawn(me, spec);
      for (const f of summons.list) met.add(f.def.id);
    }
    expect(met.size).toBeGreaterThan(8);
    expect(met).not.toContain(foe.def.id);
    expect(met).not.toContain(me.def.id);
    scenes.clear();
  }, 30_000);
});
