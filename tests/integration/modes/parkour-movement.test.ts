import { beforeAll, describe, expect, it } from 'vitest';
import { COURSES } from '../../../src/modes/parkour/course';
import { PARKOUR_MOVEMENT } from '../../../src/physics/parkour-movement';
import { initPhysics } from '../../../src/physics/physics-world';
import { STEP, setupCourse } from './parkour-bot';

const COURSE = COURSES[1]!; // Skyline Run: pads 0.4 and 0.78 m high

describe('parkour movement rules on the real fight engine (owner, 13/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const settle = async (character = 'kenshiro') => {
    const t = await setupCourse(character, COURSE);
    for (let i = 0; i < 90; i++) t.tick(); // placed on the start pad and standing
    return t;
  };

  it('a jump pressed 0.10 s before landing fires on touch-down; an earlier press is forgotten', async () => {
    const { intents, scene, scenes, tick } = await settle();
    const f = scene.playerFighter;
    expect(f.def.capabilities.canDoubleJump).toBe(false);
    const jumpsAtStart = f.jumps;
    intents.pressJump();
    let pressed = false;
    let guard = 0;
    while (guard++ < 600 && !(pressed && !f.airborne)) {
      tick();
      if (!pressed && f.airborne && f.hop.verticalSpeedMps < 0 && f.hop.heightM - (f.hop.floorM ?? 0) < 0.22) {
        intents.pressJump(); // about 0.05 s before landing
        pressed = true;
      }
    }
    for (let i = 0; i < 6; i++) tick();
    expect(f.jumps - jumpsAtStart).toBe(2); // the buffered press became a second jump at once
    expect(f.airborne).toBe(true);
    scenes.clear();
  });

  it('a press made far above the floor is not remembered', async () => {
    const { intents, scene, scenes, tick } = await settle();
    const f = scene.playerFighter;
    const jumpsAtStart = f.jumps;
    intents.pressJump();
    let pressed = false;
    let guard = 0;
    while (guard++ < 600 && !(pressed && !f.airborne)) {
      tick();
      if (!pressed && f.airborne && f.hop.verticalSpeedMps < 0) {
        intents.pressJump(); // at the apex, much more than 0.10 s before landing
        pressed = true;
      }
    }
    for (let i = 0; i < 12; i++) tick();
    expect(f.jumps - jumpsAtStart).toBe(1);
    expect(f.airborne).toBe(false);
    scenes.clear();
  });

  it('steers in the air at least as strongly as the 70% floor (here the full ground acceleration)', async () => {
    const { intents, scene, scenes, tick } = await settle();
    const f = scene.playerFighter;
    const speed = () => Math.hypot(f.body!.linvel().x, f.body!.linvel().y);
    intents.setMove('test', { x: 1, y: 0 });
    for (let i = 0; i < 6; i++) tick();
    const ground = speed();
    intents.setMove('test', { x: 0, y: 0 });
    for (let i = 0; i < 60; i++) tick(); // stopped again
    intents.pressJump();
    for (let i = 0; i < 4; i++) tick();
    expect(f.airborne).toBe(true);
    intents.setMove('test', { x: 1, y: 0 });
    for (let i = 0; i < 6; i++) tick();
    expect(f.airborne).toBe(true);
    const air = speed();
    expect(ground).toBeGreaterThan(0.5);
    expect(air / ground).toBeGreaterThanOrEqual(PARKOUR_MOVEMENT.airControlMin);
    scenes.clear();
  });

  it('feet in the upper part of a platform edge are vaulted onto it instead of bumping its side', async () => {
    const { intents, scene, scenes, tick } = await settle();
    const f = scene.playerFighter;
    const pad = COURSE.pads[2]!; // 0.78 m high
    const x = pad.x - pad.w / 2 - 0.35;
    f.placeAt({ x, y: pad.y });
    f.hop = { heightM: pad.h - 0.1, verticalSpeedMps: -1 };
    f.body!.setLinvel({ x: 3.5, y: 0 }, true);
    intents.setMove('test', { x: 1, y: 0 }); // the stick held towards the platform
    for (let i = 0; i < 16; i++) tick(); // 0.27 s: over the edge and standing on the top
    expect(f.hop.floorM).toBeCloseTo(pad.h, 2);
    expect(f.x).toBeGreaterThan(pad.x - pad.w / 2);
    scenes.clear();
  });

  it('draws the jump shadow for the player only', async () => {
    const { intents, scene, scenes, tick } = await settle();
    intents.pressJump();
    for (let i = 0; i < 12; i++) tick();
    expect(scene.playerFighter.view?.blobShadow).toBe(true);
    expect(scene.dummyFighter.view?.blobShadow).not.toBe(true);
    scenes.clear();
  });
});
