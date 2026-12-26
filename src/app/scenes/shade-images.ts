import { Graphics } from 'pixi.js';
import { isBody, SHADE_BURST_S, SHADE_FADE_S, type ShadeView } from '../../abilities/shade-world';
import type { StickmanAnimator } from '../../animation/animator';
import { strikePose, turnAt } from '../../animation/clips';
import { SHADE_BLOWS } from '../../animation/ninja-poses';
import type { StickmanView } from '../../rendering/stickman-view';
import type { YSortLayer } from '../../rendering/y-sort-layer';
import type { FighterEntity } from './fighter-entity';

/**
 * The bodies of Zanei's shadow arts: the feint he leaves in his place, the two clones of his jutsu and the wraiths of his ultimate (owner brief 23/12/2026:
 * "proper body proportions, not flat silhouettes"). Each is his own figure, drawn by the same renderer. The feint looks exactly like him; the clones and
 * wraiths are plainly made of darkness, and a wraith may draw a blade of it. What holds them together comes from the abilities' state, so an online screen
 * shows the same.
 */
interface Image {
  readonly view: StickmanView;
  readonly animator: StickmanAnimator;
  /** The blade in its hand. */
  readonly blade: Graphics;
  facing: 1 | -1;
}

/** The phases of a clone's blow (its whole length is `BLOW_S` in the shade world; the wind-up ends as the blow lands). */
const TIMING = { windupS: 0.17, activeS: 0.06, recoveryS: 0.11 } as const;
/** A feint holds its blow drawn right back: this far into the clip. */
const DRAWN_BACK = 0.45;
/** How much of a clone's colours the darkness has taken (and of his own, for an opponent looking for him in his smoke). */
export const CLONE_SHADE = 0.62;
const APPEAR_S: Partial<Record<ShadeView['kind'], number>> = { clone: 0.22, wraith: 0.5 };
/** Which way each blade blow swings, radians from straight ahead (up is negative). */
const SWING: Readonly<Record<string, readonly [from: number, to: number]>> = {
  slash: [-2.5, 0.75],
  crossCut: [1.1, -0.55],
  thrust: [-0.5, 0],
};
const BLADE_M = 0.82;

export class ShadeImages {
  private readonly images = new Map<number, Image>();
  private readonly spares: StickmanView[] = [];
  /** This frame's bodies: the scene sorts and sees past them exactly as it does a fighter. */
  readonly standing: { view: StickmanView; x: number; y: number }[] = [];

  constructor(
    private readonly actors: YSortLayer,
    private readonly project: (x: number, y: number) => { x: number; y: number },
  ) {}

  draw(shades: readonly ShadeView[], f: FighterEntity, runMps: number, dtS: number): void {
    this.standing.length = 0;
    if (!f.view) return;
    for (const s of shades) {
      if (s.casterId !== f.name || !isBody(s.kind)) continue;
      let image = this.images.get(s.id);
      if (!image) {
        const view = this.spares.pop() ?? f.createView();
        if (!view.root.parent) this.actors.add(view.root, 0);
        view.root.visible = true;
        const blade = new Graphics();
        view.root.addChild(blade);
        image = { view, animator: f.createAnimator(), blade, facing: f.facing };
        this.images.set(s.id, image);
      }
      this.show(image, s, f, runMps, dtS);
      this.standing.push({ view: image.view, x: s.x, y: s.y });
    }
    for (const [id, image] of this.images)
      if (!this.standing.some((s) => s.view === image.view)) {
        image.view.root.visible = false;
        image.blade.destroy();
        this.spares.push(image.view);
        this.images.delete(id);
      }
  }

  private show(image: Image, s: ShadeView, f: FighterEntity, runMps: number, dtS: number): void {
    const { view } = image;
    const speed = Math.hypot(s.vx, s.vy);
    const gone = s.goneS === null ? 0 : Math.min(1, s.goneS / (s.burst ? SHADE_BURST_S : SHADE_FADE_S));
    let pose = image.animator.update(gone > 0 ? 0 : dtS, {
      ...STILL,
      speedMps: speed,
      maxSpeedMps: runMps,
      sprinting: speed > runMps * 0.7,
    });
    image.animator.takeFootfalls();
    const blow = s.act ? SHADE_BLOWS[s.act as keyof typeof SHADE_BLOWS] : undefined;
    const at = s.kind === 'feint' ? DRAWN_BACK : s.actK;
    if (blow) pose = strikePose(pose, blow, at, TIMING);
    const across = s.dx - s.dy;
    if (Math.abs(across) > 0.15) image.facing = across > 0 ? 1 : -1;
    view.mirrorFrom(f.view!);
    const turned = blow?.turn ? turnAt(at, TIMING) * Math.PI * 2 : 0;
    view.spinAngle = blow?.turn === 'spin' ? turned : 0;
    view.flip = blow?.turn === 'flip' ? turned : 0;
    // The clones are dark all through; the feint only turns to shadow as it goes.
    view.shaded = Math.max(s.kind === 'feint' ? 0 : CLONE_SHADE, gone > 0 ? Math.min(1, 0.5 + gone) : 0);
    view.worldAt.x = s.x;
    view.worldAt.y = s.y;
    const p = this.project(s.x, s.y);
    view.root.position.set(p.x, p.y);
    view.draw(pose, image.facing, 0, 0, 0, 0xffffff, {});
    view.root.alpha = (1 - gone ** 2) * Math.min(1, s.ageS / (APPEAR_S[s.kind] ?? 0.001));
    this.drawBlade(image, s);
  }

  /** The blade of a wraith's cut: grown out of the leading hand for the blow, its sweep hanging behind it for a moment. */
  private drawBlade(image: Image, s: ShadeView): void {
    const g = image.blade;
    g.clear();
    const swing = s.act && s.goneS === null ? SWING[s.act] : undefined;
    const hand = swing ? image.view.handTips()?.near : undefined;
    if (!swing || !hand) return;
    const lands = TIMING.windupS / (TIMING.windupS + TIMING.activeS + TIMING.recoveryS);
    const u = Math.min(1, Math.max(0, (s.actK - lands * 0.55) / (lands * 0.6)));
    const angle = swing[0] + (swing[1] - swing[0]) * u * u * (3 - 2 * u);
    const long = BLADE_M * Math.min(1, s.actK / 0.2) * Math.min(1, (1 - s.actK) / 0.15);
    const at = (a: number, d: number, side = 0): number[] => [
      (hand.x * image.facing + Math.cos(a) * d - Math.sin(a) * side) * image.facing,
      -hand.z + Math.sin(a) * d + Math.cos(a) * side,
    ];
    if (u > 0.05) {
      const from = swing[0] + (swing[1] - swing[0]) * Math.max(0, u - 0.75);
      const n = 9;
      const arc = (d: (v: number) => number): number[][] =>
        Array.from({ length: n + 1 }, (_, i) => at(from + ((angle - from) * i) / n, d(i / n)));
      const fade = Math.min(1, (1 - s.actK) * 2.2);
      const outer = arc(() => long);
      g.poly([...outer, ...arc((v) => long * (1 - 0.42 * v)).reverse()].flat()).fill({
        color: 0x120c1e,
        alpha: 0.75 * fade,
      });
      g.poly([...outer, ...arc((v) => long * (1 - 0.1 * v)).reverse()].flat()).fill({
        color: 0x8f74c8,
        alpha: 0.85 * fade,
      });
    }
    const blade = (w: number): number[] =>
      [
        at(angle, -0.05, -w * 0.6),
        at(angle, long * 0.72, -w),
        at(angle, long),
        at(angle, long * 0.6, w * 0.6),
        at(angle, -0.05, w * 0.6),
      ].flat();
    g.poly(blade(0.055)).fill(0x8f74c8);
    g.poly(blade(0.034)).fill(0x0b0912);
  }
}

const STILL = { speedMps: 0, maxSpeedMps: 1, heightM: 0, peakHeightM: 0 } as const;
