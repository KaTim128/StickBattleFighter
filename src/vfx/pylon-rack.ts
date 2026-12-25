import { Container } from 'pixi.js';
import type { Point } from '../animation/skeleton';
import type { Lay } from '../rendering/figure3d/figure-pose';
import { PropRack } from '../rendering/figure3d/prop-rack';
import { iso } from '../rendering/projection';
import type { PylonView } from './gear-vfx';

/** How far the camera looks down: an upright thing leans this much toward the viewer. */
const TILT = Math.PI / 6;
const STRETCH = 1 / Math.cos(TILT);
const RING_M = 0.94;
/** The middle of the head above the floor, metres; the laser leaves at this height. */
export const PYLON_HEAD_M = 1.74;
const BARREL_IN_M = 0.42;
const BARREL_OUT_M = 0.66;

const upright = (h: number): Point & { depth: number } => ({ x: 0, y: -h, depth: h * Math.tan(TILT) });

/** How a thing that points along a direction on the floor lies on the drawing plane, its own top kept upright. */
export function levelLay(dirX: number, dirY: number): Required<Pick<Lay, 'angle' | 'yaw' | 'roll'>> {
  const p = iso(dirX, dirY, 0);
  const l = Math.hypot(p.x, p.y) || 1;
  const angle = Math.atan2(p.y, p.x);
  const yaw = Math.sign(p.y) * Math.acos(Math.min(1, l / (Math.hypot(dirX, dirY) || 1)));
  const [ca, sa] = [Math.cos(angle), -Math.sin(angle)];
  // The world's up, as the camera sees it, against the thing's own top and near side.
  const top = ca * Math.cos(TILT);
  const near = -Math.sin(yaw) * sa * Math.cos(TILT) + Math.cos(yaw) * Math.sin(TILT);
  return { angle, yaw, roll: Math.atan2(near, top) };
}

/** How far the lens stands from the middle of the head, metres: the barrel runs out as it charges and jumps back as it fires. */
export function lensM(v: Pick<PylonView, 'laser' | 'laserK'>): number {
  const out = v.laser === 'aim' ? v.laserK : v.laser === 'fire' ? 0.25 + 0.75 * v.laserK : 0;
  return BARREL_IN_M + (BARREL_OUT_M - BARREL_IN_M) * out;
}

/** The solid bodies of Geargrind's Laser Pylons, sorted among the fighters by where each one stands. */
export class PylonRack {
  private readonly stalls: { readonly root: Container; readonly rack: PropRack; used: boolean }[] = [];

  start(): void {
    for (const s of this.stalls) s.used = false;
  }

  /** Stands this pylon in the scene; false when it has to be drawn flat (its model is not here yet). */
  stand(v: PylonView, t: number, actors: Container | null): boolean {
    if (!actors) return false;
    let stall = this.stalls.find((s) => !s.used);
    if (!stall) {
      stall = { root: new Container(), rack: new PropRack(), used: false };
      stall.root.label = 'pylon3d';
      stall.root.addChild(stall.rack);
      this.stalls.push(stall);
      actors.addChild(stall.root);
    }
    const { root, rack } = stall;
    rack.begin({ t, outlineM: 0.016, flash: Math.max(0, 1 - v.hurtS / 0.15) * 0.6, flashColour: 0xffffff });
    const mesh = rack.take('pylon');
    if (!mesh) return false;
    stall.used = true;
    const heat = v.laser === 'aim' ? v.laserK : v.laser === 'fire' ? 1 : 0;
    const post = { angle: -Math.PI / 2, yaw: TILT };
    mesh.lay({ x: 0, y: 0, ...post, long: STRETCH, roll: 0.25 });
    // The weights fly round faster as it charges. The turn is worked out from the charge itself, so it never jumps.
    const turn = t * 1.1 + heat * heat * 16;
    mesh.lay({ ...upright(RING_M), ...post, roll: turn }, 1);
    const level = levelLay(v.dirX, v.dirY);
    const neck = upright(PYLON_HEAD_M);
    const shake = v.locked ? Math.sin(t * 90) * 0.012 : 0;
    mesh.lay({ ...neck, y: neck.y + shake, ...level }, 2);
    const far = lensM(v);
    const p = iso(v.dirX, v.dirY, 0);
    mesh.lay(
      {
        x: p.x * far,
        y: neck.y + shake + p.y * far,
        depth: neck.depth + Math.sin(level.yaw) * far,
        ...level,
      },
      3,
    );
    const at = iso(v.x, v.y, v.z);
    root.position.set(at.x, at.y);
    root.scale.set(1, Math.max(0.05, v.standK));
    root.zIndex = iso(v.x, v.y, 0).y;
    return true;
  }

  end(): void {
    for (const s of this.stalls) s.root.visible = s.used;
  }
}
