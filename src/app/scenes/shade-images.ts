import { SHADE_BURST_S, SHADE_FADE_S, type ShadeView } from '../../abilities/shade-world';
import type { StickmanAnimator } from '../../animation/animator';
import { strikePose, turnAt } from '../../animation/clips';
import { SHADE_BLOWS } from '../../animation/ninja-poses';
import type { Pose } from '../../animation/skeleton';
import type { StickmanView } from '../../rendering/stickman-view';
import type { YSortLayer } from '../../rendering/y-sort-layer';
import type { FighterEntity } from './fighter-entity';

/**
 * The bodies of Zanei's shadow arts: his lifeless statue, the feint and the two clones (owner brief 23/12/2026: "proper body proportions, not flat
 * silhouettes"). Each is his own figure, drawn by the same renderer. The statue and the feint look exactly like him, the statue only never breathes; the
 * clones are plainly made of darkness. What holds them together comes from the abilities' state, so an online screen shows the same.
 */
interface Image {
  readonly view: StickmanView;
  readonly animator: StickmanAnimator;
  /** The statue: the one pose it was left in. */
  still: Pose | null;
  facing: 1 | -1;
}

/** The phases of a clone's blow (its whole length is `BLOW_S` in the shade world; the wind-up ends as the blow lands). */
const TIMING = { windupS: 0.17, activeS: 0.06, recoveryS: 0.11 } as const;
/** A feint holds its blow drawn right back: this far into the clip. */
const DRAWN_BACK = 0.45;
/** How much of a clone's colours the darkness has taken. */
const CLONE_SHADE = 0.62;
const APPEAR_S = 0.22;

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
      if (s.casterId !== f.name || (s.kind !== 'statue' && s.kind !== 'feint' && s.kind !== 'clone')) continue;
      let image = this.images.get(s.id);
      if (!image) {
        const view = this.spares.pop() ?? f.createView();
        if (!view.root.parent) this.actors.add(view.root, 0);
        view.root.visible = true;
        image = { view, animator: f.createAnimator(), still: null, facing: f.facing };
        this.images.set(s.id, image);
      }
      this.show(image, s, f, runMps, dtS);
      this.standing.push({ view: image.view, x: s.x, y: s.y });
    }
    for (const [id, image] of this.images)
      if (!this.standing.some((s) => s.view === image.view)) {
        image.view.root.visible = false;
        this.spares.push(image.view);
        this.images.delete(id);
      }
  }

  private show(image: Image, s: ShadeView, f: FighterEntity, runMps: number, dtS: number): void {
    const { view } = image;
    const speed = Math.hypot(s.vx, s.vy);
    const gone = s.goneS === null ? 0 : Math.min(1, s.goneS / (s.burst ? SHADE_BURST_S : SHADE_FADE_S));
    let pose: Pose;
    if (s.kind === 'statue') {
      image.still ??= image.animator.update(0, { ...STILL, maxSpeedMps: runMps });
      pose = image.still;
    } else {
      pose = image.animator.update(gone > 0 ? 0 : dtS, {
        ...STILL,
        speedMps: speed,
        maxSpeedMps: runMps,
        sprinting: speed > runMps * 0.7,
      });
      image.animator.takeFootfalls();
    }
    const blow = s.act ? SHADE_BLOWS[s.act as keyof typeof SHADE_BLOWS] : undefined;
    const at = s.kind === 'feint' ? DRAWN_BACK : s.actK;
    if (blow) pose = strikePose(pose, blow, at, TIMING);
    const across = s.dx - s.dy;
    if (Math.abs(across) > 0.15) image.facing = across > 0 ? 1 : -1;
    view.mirrorFrom(f.view!);
    const turned = blow?.turn ? turnAt(at, TIMING) * Math.PI * 2 : 0;
    view.spinAngle = blow?.turn === 'spin' ? turned : 0;
    view.flip = blow?.turn === 'flip' ? turned : 0;
    // The clones are dark all through; the statue and the feint only turn to shadow as they go.
    view.shaded = Math.max(s.kind === 'clone' ? CLONE_SHADE : 0, gone > 0 ? Math.min(1, 0.5 + gone) : 0);
    view.worldAt.x = s.x;
    view.worldAt.y = s.y;
    const p = this.project(s.x, s.y);
    view.root.position.set(p.x, p.y);
    view.draw(pose, image.facing, 0, 0, 0, 0xffffff, {});
    view.root.alpha = (1 - gone ** 2) * (s.kind === 'clone' ? Math.min(1, s.ageS / APPEAR_S) : 1);
  }
}

const STILL = { speedMps: 0, maxSpeedMps: 1, heightM: 0, peakHeightM: 0 } as const;
