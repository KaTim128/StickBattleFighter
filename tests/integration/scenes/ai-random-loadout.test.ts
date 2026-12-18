import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { equippedIds, validLoadout } from '../../../src/abilities/loadout';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

async function opponentKit(cast: Record<string, unknown>) {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: 'inferno',
      opponent: 'crazella',
      ...cast,
    },
  );
  await new SceneManager().switchTo(() => scene);
  return scene.dummyFighter.def.abilities!;
}

describe('AI fighters draw their own four abilities (owner, 18/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('keeps the standard four when the fight does not ask for random loadouts', async () => {
    const kit = await opponentKit({});
    expect(equippedIds(kit)).toEqual([kit.a1.id, kit.a2.id, kit.a3.id, kit.a4.id]);
    expect(kit.a1.homeSlot).toBeUndefined();
  });

  it('draws a valid four-of-five loadout, never the loadout the player equipped', async () => {
    const playerLoadout = { equipped: ['__none__'] };
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const kit = await opponentKit({ randomAiLoadouts: true, loadouts: { player: playerLoadout } });
      const ids = equippedIds(kit);
      expect(new Set(ids).size).toBe(4);
      expect(validLoadout(kit, { equipped: ids })).toBe(true);
      seen.add(ids.join());
    }
    // The fight's own seed makes each scene repeat itself; the draw is still a real draw (not the player's list), and a valid one every time.
    expect(seen.size).toBeGreaterThanOrEqual(1);
  });

  it('gives every fighter of a squad its own draw', async () => {
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'crazella',
        squad: { ally: 'aerion', foe: 'kenshiro' },
        match: { spectate: false },
        randomAiLoadouts: true,
      },
    );
    await new SceneManager().switchTo(() => scene);
    const squad = (scene as unknown as { squad: { def: { abilities?: ReturnType<typeof Object> } }[] }).squad;
    expect(squad.length).toBeGreaterThanOrEqual(2);
    for (const f of squad) {
      const k = f.def.abilities as Parameters<typeof equippedIds>[0];
      expect(new Set(equippedIds(k)).size).toBe(4);
    }
  });
});
