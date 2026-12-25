import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { DEFAULT_CAST } from '../../../src/characters/library';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

describe('Open Zone character switch (O1)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('switches the player fighter repeatedly in place: one player entity, new kit, old things disposed, dummy untouched', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inkmaster' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.3);
    // Inkmaster draws a serpent, then is switched away: what he drew goes with him.
    scene.playerFighter.combatant.stamina = 100;
    intents.pressAbility('a2');
    run(1.2);
    expect(scene.abilities!.world.ink.serpents.length).toBeGreaterThan(0);
    const dummy = scene.dummyFighter;
    const dummyHp = dummy.combatant.hp;
    const at = { x: scene.playerFighter.x, y: scene.playerFighter.y };
    const old = scene.playerFighter;
    const order = ['psion', 'inferno', 'rampage', 'shroud', 'necro'];
    for (const id of order) {
      expect(scene.replacePlayerFighter(id)).toBe(true);
      run(0.2);
      expect(scene.playerFighter.def.id).toBe(id);
      expect(scene.characters.player.def.id).toBe(id);
      const all = (scene as unknown as { fighters: { name: string }[] }).fighters;
      expect(all.filter((f) => f.name === 'player')).toHaveLength(1);
      expect(scene.playerFighter.caster?.def('a1').id).toBeTruthy();
      expect(scene.playerFighter.combatant.hp).toBe(scene.playerFighter.combatant.stats.maxHp);
    }
    expect(old.body).toBeNull(); // the first fighter's body is gone
    expect(scene.abilities!.world.ink.serpents).toHaveLength(0);
    expect(scene.dummyFighter).toBe(dummy);
    expect(scene.dummyFighter.combatant.hp).toBe(dummyHp);
    expect(Math.hypot(scene.playerFighter.x - at.x, scene.playerFighter.y - at.y)).toBeLessThan(1.5);
    expect(scene.tags).toBe(0); // not counted as a 3 vs 3 tag
    expect(scene.replacePlayerFighter('necro')).toBe(false); // already this fighter
    // Customize Abilities (owner, 25/12/2026): the same fighter with other abilities comes in where he stood, with the health he had.
    const necro = scene.playerFighter.def.abilities!;
    scene.playerFighter.combatant.hp = 321;
    const other = { equipped: [necro.a5!.id, necro.a2.id, necro.a3.id, necro.a4.id] };
    expect(scene.replacePlayerFighter('necro', other)).toBe(true);
    run(0.2);
    expect(scene.playerFighter.def.abilities!.a1.id).toBe(necro.a5!.id);
    expect(scene.playerFighter.def.abilities!.ult.id).toBe(necro.ult.id);
    expect(scene.playerFighter.combatant.hp).toBe(321);
    expect(scene.replacePlayerFighter('necro', other)).toBe(false); // nothing changed
    scenes.clear();
  });
});

describe('Open Zone Change Opponent (owner, 20/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('replaces the opponent in place, sets the new one down the usual gap away facing the player, and leaves the player untouched', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.3);
    scene.setOpponentActive(true);
    const player = scene.playerFighter;
    const playerHp = player.combatant.hp;
    const gap = TRAINING_YARD.fightStartGapM ?? 7.5;
    for (const id of ['necro', 'rampage', DEFAULT_CAST.opponent, 'shroud']) {
      // The old opponent stands right beside the player: the new one must not appear on top of them.
      scene.dummyFighter.placeAt({ x: player.x + 1, y: player.y });
      const old = scene.dummyFighter;
      expect(scene.switchOpponent(id)).toBe(true);
      const o = scene.dummyFighter;
      expect(o).not.toBe(old);
      expect(old.body).toBeNull();
      expect(o.def.id).toBe(id);
      expect(scene.characters.opponent.def.id).toBe(id);
      expect(o.team).toBe('opponent');
      expect(o.combatant.hp).toBe(o.combatant.stats.maxHp);
      const all = (scene as unknown as { fighters: { name: string }[] }).fighters;
      expect(all.filter((f) => f.name === 'dummy')).toHaveLength(1);
      expect(Math.hypot(o.x - player.x, o.y - player.y)).toBeCloseTo(gap, 1);
      // Facing the player.
      expect(o.aim.x * (player.x - o.x) + o.aim.y * (player.y - o.y)).toBeGreaterThan(0);
      expect(scene.fightBack).toBe(true); // the OPPONENT switch keeps its setting
      run(0.2);
    }
    expect(scene.playerFighter).toBe(player);
    expect(player.combatant.hp).toBe(playerHp);
    expect(scene.tags).toBe(0);
    expect(scene.switchOpponent('shroud')).toBe(false); // already this opponent
    // The new opponent fights: with the switch on it closes in on the player.
    const before = Math.hypot(scene.dummyFighter.x - player.x, scene.dummyFighter.y - player.y);
    run(2.5);
    expect(Math.hypot(scene.dummyFighter.x - player.x, scene.dummyFighter.y - player.y)).toBeLessThan(before - 1);
    scenes.clear();
  });

  it("takes the old opponent's minions with it and keeps the player's", async () => {
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'necro' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 20; i++) scenes.update(STEP);
    type Minion = { summon: { owner: unknown } | null };
    const summons = (
      scene as unknown as {
        summons: { list: Minion[]; spawnHunter(owner: unknown, id: string, at: { x: number; y: number }): Minion };
      }
    ).summons;
    const necro = scene.dummyFighter;
    const player = scene.playerFighter;
    summons.spawnHunter(necro, 'skeleton-warrior', { x: necro.x + 1.5, y: necro.y });
    summons.spawnHunter(player, 'skeleton-warrior', { x: player.x - 1.5, y: player.y });
    const ownedBy = (o: unknown) => summons.list.filter((m) => m.summon?.owner === o).length;
    expect(ownedBy(necro)).toBe(1);
    expect(scene.switchOpponent('inferno')).toBe(true);
    for (let i = 0; i < 5; i++) scenes.update(STEP);
    expect(ownedBy(necro)).toBe(0);
    expect(ownedBy(player)).toBe(1);
    scenes.clear();
  });
});
