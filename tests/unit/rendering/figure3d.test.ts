import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { abilityPose } from '../../../src/animation/ability-poses';
import { strikePose } from '../../../src/animation/clips';
import { idlePose, idleStyleFor, runPose, walkPose } from '../../../src/animation/greybox-motion';
import { type Point, type Pose, type SolvedSkeleton, solveSkeleton } from '../../../src/animation/skeleton';
import { loadCharacter } from '../../../src/characters/load';
import type { FighterDef } from '../../../src/data/fighters/fighter-def';
import { FIGURE_BONES, poseBones, toDrawing } from '../../../src/rendering/figure3d/figure-pose';
import { poseRabbit, rabbitFaint, rabbitGait } from '../../../src/rendering/figure3d/rabbit-pose';

const FIGHTERS = readdirSync('src/data/characters').filter(
  (id) => !['README.md', 'shared', 'base-stickman', 'rabbit'].includes(id),
);
const MODELS = 'assets/models';

/** Every way this fighter stands, moves, strikes and casts. */
function poses(id: string, def: FighterDef): [string, Pose][] {
  const clip = def.animation.clips.Idle?.[0];
  const style = idleStyleFor(clip?.kind === 'procedural' ? clip.id : undefined);
  const idle = idlePose(0.2, def.bones, style);
  const out: [string, Pose][] = [
    ['idle', idle],
    ['walk', walkPose(0.2, def.bones, style)],
    ['run', runPose(0.2, def.bones, style)],
  ];
  for (const [state, clips] of Object.entries(def.animation.clips))
    for (const c of clips ?? [])
      if ('strike' in c)
        for (const at of [0.2, 0.5, 0.9])
          out.push([`${state} ${at}`, strikePose(idle, c, at, { windupS: 0.3, activeS: 0.4, recoveryS: 0.3 })]);
  for (const ability of Object.values(ABILITY_KITS[`${id}-kit`] ?? {}))
    if (ability && typeof ability === 'object' && 'id' in ability)
      for (const phase of ['windup', 'recovery'] as const)
        out.push([`${ability.id} ${phase}`, abilityPose(idle, ability.id, phase, 0.9, false)]);
  return out;
}

const bones = new Float32Array(FIGURE_BONES.length * 12);
const slot = (name: (typeof FIGURE_BONES)[number]) => FIGURE_BONES.indexOf(name) * 12;
/** Where a point of the standing model is drawn once posed. */
function drawn(name: (typeof FIGURE_BONES)[number], p: readonly [number, number, number]) {
  const o = slot(name);
  const row = (r: number) =>
    bones[o + r]! * p[0] + bones[o + r + 1]! * p[1] + bones[o + r + 2]! * p[2] + bones[o + r + 3]!;
  return toDrawing([row(0), row(4), row(8)]);
}
const gap = (a: { x: number; y: number }, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

describe('the 3D bodies keep the original fighting movements (owner, 25/12/2026)', () => {
  it.each(FIGHTERS)('%s: fists land exactly on the original contact points, the other joints beside theirs', (id) => {
    const { def } = loadCharacter(id);
    const b = def.bones;
    const chestY = b.thigh + b.shin + b.spine;
    const elbowY = chestY - b.upperArm;
    for (const [name, pose] of poses(id, def)) {
      const s: SolvedSkeleton = solveSkeleton(pose, b);
      poseBones(s, b, bones);
      for (const [k, side, arm, leg] of [
        ['N', 1, s.armFront, s.legFront],
        ['F', -1, s.armBack, s.legBack],
      ] as const) {
        const z = 0.187 * side;
        expect(gap(drawn(`ha${k}`, [0, elbowY - b.foreArm, z]), arm[2]), `${name}: fist ${k}`).toBeLessThan(0.001);
        // The forearm really reaches the fist, and the upper arm the elbow: no joint comes apart.
        expect(gap(drawn(`fa${k}`, [0, elbowY - b.foreArm, z]), arm[2]), `${name}: wrist ${k}`).toBeLessThan(0.001);
        const elbow = drawn(`fa${k}`, [0, elbowY, z]);
        expect(gap(drawn(`ua${k}`, [0, elbowY, 0.175 * side]), elbow), `${name}: elbow holds ${k}`).toBeLessThan(0.03);
        expect(gap(elbow, arm[1]), `${name}: elbow ${k}`).toBeLessThan(0.09);
        expect(gap(drawn(`ft${k}`, [0, 0, 0.085 * side]), leg[2]), `${name}: foot ${k}`).toBeLessThan(0.07);
        expect(gap(drawn(`sh${k}`, [0, b.shin, 0.085 * side]), leg[1]), `${name}: knee ${k}`).toBeLessThan(0.07);
      }
      expect(gap(drawn('head', [0, chestY + b.neck + b.headRadius, 0]), s.head), `${name}: head`).toBeLessThan(0.001);
      // Level, facing forward, however far the body leans.
      const h = slot('head');
      expect(
        [...bones.slice(h, h + 3), ...bones.slice(h + 4, h + 7)].map((x) => Math.round(x * 1e4) / 1e4 + 0),
      ).toEqual([1, 0, 0, 0, 1, 0]);
    }
  });

  it('every body style has a baked model on the same bones', () => {
    const styles = new Set<string>([...FIGHTERS, 'rabbit'].map((id) => loadCharacter(id).def.effects.body ?? 'solid'));
    styles.add('crystal-suit'); // Prismor in Crystal Sovereign's armour
    for (const style of styles) {
      const file = `${MODELS}/${style}.bin`;
      expect(existsSync(file), style).toBe(true);
      const raw = gunzipSync(readFileSync(file));
      const head = JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE(0)).toString());
      expect(head.bones, style).toEqual([...FIGURE_BONES]);
      expect(head.solid, style).toBeGreaterThan(3000);
    }
  });
});

describe("Magix's rabbit is an animal, not a stickman (owner, 25/12/2026)", () => {
  it('sits still at rest and leaves the floor when it runs, never sinking through it', () => {
    let top = 0;
    for (let t = 0; t < 2; t += 0.02) {
      expect(Math.abs(rabbitGait(t, 0).rise)).toBe(0);
      top = Math.max(top, rabbitGait(t, 1).rise);
      expect(rabbitGait(t, 1).rise).toBeGreaterThan(-0.05);
    }
    expect(top).toBeGreaterThan(0.2);
  });

  it('knocked out, it goes over backwards onto its back and lies still, not laid flat like a man (owner, 26/12/2026)', () => {
    expect(Math.max(...[0.05, 0.1, 0.15, 0.2].map((t) => rabbitFaint(t).rise))).toBeGreaterThan(0.2); // thrown off its feet
    expect(rabbitFaint(0).turn.pelvis).toBe(0);
    expect(rabbitFaint(1).turn.pelvis).toBeCloseTo(Math.PI, 1);
    const stir = (from: number) => {
      const leg = Array.from({ length: 30 }, (_, i) => rabbitFaint(from + i * 0.02).turn.thN!);
      return Math.max(...leg) - Math.min(...leg);
    };
    expect(stir(0.4)).toBeGreaterThan(0.3); // a last kick
    expect(stir(3)).toBeLessThan(0.01); // then nothing
  });

  it('keeps its parts joined through the hop', () => {
    const out = new Float32Array(FIGURE_BONES.length * 12);
    const at = (bone: (typeof FIGURE_BONES)[number], x: number, y: number) => {
      const o = slot(bone);
      return { x: out[o]! * x + out[o + 1]! * y + out[o + 3]!, y: out[o + 4]! * x + out[o + 5]! * y + out[o + 7]! };
    };
    for (let t = 0; t < 1; t += 0.05) {
      poseRabbit(t, 1, out);
      expect(gap(at('head', 0.23, 0.42), at('chest', 0.23, 0.42))).toBeLessThan(1e-5);
      expect(gap(at('ftN', -0.22, 0.045), at('thN', -0.22, 0.045))).toBeLessThan(1e-5);
      expect(gap(at('wgN', 0.24, 0.585), at('head', 0.24, 0.585))).toBeLessThan(1e-5);
    }
  });
});
