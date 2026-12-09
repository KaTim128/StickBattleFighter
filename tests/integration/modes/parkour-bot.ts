import { Container } from 'pixi.js';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { PlayerIntents } from '../../../src/input/intents';
import { type CourseDef, courseArena, LIMITS } from '../../../src/modes/parkour/course';
import { padPose } from '../../../src/modes/parkour/pad-motion';

export const STEP = 1 / 60;

export async function setupCourse(character: string, course: CourseDef) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    courseArena(course),
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: character,
      opponent: 'zombie-walker',
      course,
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  let frame = 0;
  const tick = () => {
    scenes.update(STEP);
    if (++frame % 5 === 0) scenes.render(1, STEP);
  };
  return { intents, scene, scenes, tick };
}

type Scene = Awaited<ReturnType<typeof setupCourse>>['scene'];

/** How far a point must travel in direction (dx, dy) to leave a pad. */
const toExit = (x: number, y: number, dx: number, dy: number, c: { x: number; y: number; w: number; d: number }) => {
  const tx = dx > 1e-6 ? (c.x + c.w / 2 - x) / dx : dx < -1e-6 ? (c.x - c.w / 2 - x) / dx : Number.POSITIVE_INFINITY;
  const ty = dy > 1e-6 ? (c.y + c.d / 2 - y) / dy : dy < -1e-6 ? (c.y - c.d / 2 - y) / dy : Number.POSITIVE_INFINITY;
  return Math.max(0, Math.min(tx, ty));
};

const gapTo = (x: number, y: number, c: { x: number; y: number; w: number; d: number }) =>
  Math.hypot(Math.max(Math.abs(x - c.x) - c.w / 2, 0), Math.max(Math.abs(y - c.y) - c.d / 2, 0));

/**
 * A player-like bot: it walks to the edge of the pad it stands on, waits for a ferry or a blinking pad when it has to, hops (sprinting the long gaps), kicks off walls,
 * double-jumps when it can and breaks crate walls with its melee. It only uses the same intents a player has.
 */
export function makeBot(scene: Scene, intents: PlayerIntents, course: CourseDef) {
  let target = 1;
  let lastMeleeS = -1;
  let committed = false;
  let groundS = 0;
  return () => {
    const run = scene.course!;
    const f = scene.playerFighter;
    groundS = f.airborne ? 0 : groundS + STEP;
    const on = run.padAt({ x: f.x, y: f.y, heightM: f.hop.heightM, airborne: f.airborne, acting: true });
    if (on >= 0) target = Math.min(course.pads.length - 1, on + 1);
    const pad = course.pads[target]!;
    const live = run.poses[target]!;
    const goal = { x: live.x, y: live.y, w: pad.w, d: pad.d };
    // Aim at the nearest safe point of the target pad.
    const ax = Math.min(Math.max(f.x, goal.x - (goal.w / 2 - 0.35)), goal.x + (goal.w / 2 - 0.35));
    const ay = Math.min(Math.max(f.y, goal.y - (goal.d / 2 - 0.35)), goal.y + (goal.d / 2 - 0.35));
    let dx = ax - f.x;
    let dy = ay - f.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    // A crate wall ahead: stand and hit it.
    const under = on >= 0 ? run.poses[on]! : null;
    const underPad = on >= 0 ? course.pads[on]! : null;
    const crate =
      under && underPad
        ? scene.props?.props.find(
            (p) =>
              p.placement.kind === 'crate' &&
              !p.broken &&
              Math.abs(p.pose.x - under.x) < underPad.w / 2 + 0.3 &&
              Math.abs(p.pose.y - under.y) < underPad.d / 2 + 0.3 &&
              Math.hypot(p.pose.x - f.x, p.pose.y - f.y) < 2.2,
          )
        : undefined;
    if (crate) {
      const cx = crate.pose.x - f.x;
      const cy = crate.pose.y - f.y;
      const cl = Math.hypot(cx, cy) || 1;
      intents.setMove('test', { x: cx / cl, y: cy / cl });
      intents.sprint = false;
      if (run.clockS - lastMeleeS > 0.35) {
        lastMeleeS = run.clockS;
        intents.pressMelee();
      }
      return;
    }

    if (f.airborne) {
      committed = false;
      // Steer in the air so the hop ends on the pad: only as fast as the time left needs (a big jump would otherwise sail past it).
      const mv = f.def.movement;
      const vy = f.hop.verticalSpeedMps;
      const disc = vy * vy + 2 * mv.hopGravityMps2 * (f.hop.heightM - pad.h);
      const tLeft = disc > 0 ? Math.max(0.12, (vy + Math.sqrt(disc)) / mv.hopGravityMps2) : 0.2;
      const vmax = mv.maxSpeedMps * (mv.jumpCarry ?? 1) * (f.airSprint ? 1.45 : 1);
      const k = Math.min(1, Math.hypot(ax - f.x, ay - f.y) / tLeft / vmax);
      intents.setMove('test', { x: dx * Math.max(k, 0.25), y: dy * Math.max(k, 0.25) });
      const v = f.hop.verticalSpeedMps;
      if (
        f.airJumpReady &&
        (pad.wall ? v <= 0.25 : v < 0 && f.hop.heightM < pad.h + 0.05 && gapTo(f.x, f.y, goal) > 0.15)
      )
        intents.pressJump();
      return;
    }
    // On a pad: go to the edge nearest the target, then hop when the way is clear.
    const here = on >= 0 ? course.pads[on]! : null;
    const hereLive = on >= 0 ? run.poses[on]! : null;
    const gap = gapTo(f.x, f.y, goal);
    const rise = pad.h - f.hop.heightM;
    const needsJump = pad.wall || gap > LIMITS.walkGapM + 0.02 || rise > 0.4;
    if (!needsJump || !here || !hereLive) {
      intents.setMove('test', { x: dx, y: dy });
      intents.sprint = false;
      committed = false;
      return;
    }
    // Where to leave this pad and where to land: the closest points of the two pads, and the way between them.
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
    const p1x = clamp(goal.x, hereLive.x - here.w / 2 + 0.3, hereLive.x + here.w / 2 - 0.3);
    const p1y = clamp(goal.y, hereLive.y - here.d / 2 + 0.3, hereLive.y + here.d / 2 - 0.3);
    const p2x = clamp(p1x, goal.x - (goal.w / 2 - 0.2), goal.x + (goal.w / 2 - 0.2));
    const p2y = clamp(p1y, goal.y - (goal.d / 2 - 0.2), goal.y + (goal.d / 2 - 0.2));
    const ul = Math.hypot(p2x - p1x, p2y - p1y) || 1;
    const ux = (p2x - p1x) / ul;
    const uy = (p2y - p1y) / ul;
    const runUp = here.vanish ? 0.3 : 1.0; // no time for a long run-up on a pad that is about to go
    // A run-up spot up to a metre behind the leaving point, kept on the pad.
    const sx = clamp(p1x - ux * runUp, hereLive.x - here.w / 2 + 0.3, hereLive.x + here.w / 2 - 0.3);
    const sy = clamp(p1y - uy * runUp, hereLive.y - here.d / 2 + 0.3, hereLive.y + here.d / 2 - 0.3);
    const atStart = Math.hypot(sx - f.x, sy - f.y) < 0.3;
    const waits = !!pad.slide || !!here.slide || !!pad.vanish;
    if (!committed) {
      if (!atStart) {
        const l = Math.hypot(sx - f.x, sy - f.y) || 1;
        const k = Math.min(1, Math.max(0.3, l / 0.7)); // ease in so momentum does not carry past the spot
        intents.setMove('test', { x: ((sx - f.x) / l) * k, y: ((sy - f.y) / l) * k });
        intents.sprint = false;
        return;
      }
      intents.setMove('test', { x: 0, y: 0 });
      let go = true;
      if (pad.slide || here.slide) go = gapTo(p1x, p1y, goal) <= 1.8;
      if (pad.vanish) {
        const airT = (2 * f.def.movement.jumpSpeedMps) / f.def.movement.hopGravityMps2;
        go = go && live.solid && !live.warn && padPose(pad, run.clockS + airT * 0.9 + 0.2).solid;
      }
      if (go || !waits) committed = true;
      return;
    }
    // Run at the landing spot and hop at the edge (a running jump; sprint for a long gap).
    const rx = p2x - f.x;
    const ry = p2y - f.y;
    const rl = Math.hypot(rx, ry) || 1;
    // A fighter whose hop carries far (a big jump) throttles the stick so the hop ends on the pad instead of beyond it.
    const mv = f.def.movement;
    const reach = mv.maxSpeedMps * (mv.jumpCarry ?? 1) * ((2 * mv.jumpSpeedMps) / mv.hopGravityMps2);
    const need = (Math.hypot(p2x - p1x, p2y - p1y) + 0.4) * 1.15;
    const k = need < reach * 0.85 ? Math.max(0.3, need / reach) : 1;
    intents.setMove('test', { x: (rx / rl) * k, y: (ry / rl) * k });
    intents.sprint = k === 1 && gapTo(p1x, p1y, goal) > 1.4 && Math.max(pad.w, pad.d) > LIMITS.preciseM;
    const edge = toExit(f.x, f.y, rx / rl, ry / rl, { x: hereLive.x, y: hereLive.y, w: here.w, d: here.d });
    // Mash jump over the last stretch of the pad: one press can land in a frame where the fighter cannot act yet.
    if (edge < 0.3) {
      intents.pressJump();
    }
  };
}
