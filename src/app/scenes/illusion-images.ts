import { type Container, Graphics } from 'pixi.js';
import { DECOY_FADE_S, type Decoy, ILLUSION_POP_S, type Illusion } from '../../abilities/illusion';
import type { StickmanAnimator } from '../../animation/animator';
import type { Pose } from '../../animation/skeleton';
import type { StickmanView } from '../../rendering/stickman-view';
import type { YSortLayer } from '../../rendering/y-sort-layer';
import type { FighterEntity } from './fighter-entity';

/** What the real figure is doing this frame, for the images to copy. */
export interface CasterFrame {
  readonly heightM: number;
  /** His walk and run speeds, m/s. */
  readonly walkMps: number;
  readonly runMps: number;
  /** His blow laid over a standing or moving pose, while he is swinging. */
  readonly strike: ((pose: Pose) => Pose) | null;
}

/** How long a new figure takes to appear, and how long the last of them take to go when the illusion ends, seconds. */
const APPEAR_S = 0.3;
const END_S = 0.6;
/** How high over furniture a figure passing it goes, above its top. */
const HOP_OVER_M = 0.25;

interface Image {
  readonly view: StickmanView;
  readonly animator: StickmanAnimator;
  facing: 1 | -1;
  x: number;
  y: number;
  alpha: number;
}

/**
 * The false Dr. Pulses of one caster (TD-381): each walks, runs and stands with its own animation, in his own look. Some copy his blows and his jumps, so
 * neither marks him out. Nothing here depends on who is real beyond how strongly a screen chooses to draw them.
 */
export class IllusionImages {
  private readonly images = new Map<number, Image>();
  private readonly ghosts: StickmanView[] = [];
  /** Views of figures that have gone, kept for their replacements. */
  private readonly spares: StickmanView[] = [];
  private readonly puffs = new Graphics();
  private endingS = 0;
  private still: Pose | null = null;
  /** This frame's images: the scene sorts and sees past them exactly as it does a fighter. */
  readonly standing: { view: StickmanView; x: number; y: number }[] = [];

  constructor(
    private readonly actors: YSortLayer,
    overlay: Container,
    private readonly project: (x: number, y: number) => { x: number; y: number },
    /** The height of the furniture at a spot, so a figure there is seen jumping it. */
    private readonly heightAt: (x: number, y: number) => number,
  ) {
    overlay.addChild(this.puffs);
  }

  /** Draw this frame's images of `f` under `ill`. `alpha` is below 1 on screens that are allowed to tell them from him. */
  draw(ill: Illusion, f: FighterEntity, real: CasterFrame, alpha: number, dtS: number): void {
    if (!f.view) return;
    this.endingS = 0;
    this.standing.length = 0;
    const seen = new Set<number>();
    for (const d of ill.figures) {
      seen.add(d.id);
      let image = this.images.get(d.id);
      if (!image) {
        let view = this.spares.pop();
        if (!view) {
          view = f.createView();
          this.actors.add(view.root, 0);
        }
        view.root.visible = true;
        image = { view, animator: f.createAnimator(), facing: f.facing, x: d.x, y: d.y, alpha: 0 };
        this.images.set(d.id, image);
      }
      const fade = d.goneS === null ? 1 : Math.max(0, 1 - d.goneS / DECOY_FADE_S);
      image.alpha = alpha * fade * Math.min(1, d.ageS / APPEAR_S);
      this.pose(image, d, f, real, dtS);
      this.standing.push({ view: image.view, x: d.x, y: d.y });
    }
    for (const [id, image] of this.images) if (!seen.has(id)) this.retire(id, image);
    this.drawPops(ill, f, real);
  }

  /** The illusion is over: the last figures fade where they stand. */
  fadeOut(f: FighterEntity, dtS: number): void {
    if (this.images.size === 0) return;
    this.endingS += dtS;
    this.standing.length = 0;
    this.puffs.clear();
    for (const v of this.ghosts) v.root.visible = false;
    const left = 1 - this.endingS / END_S;
    if (left <= 0 || !f.view) {
      for (const [id, image] of this.images) this.retire(id, image);
      return;
    }
    for (const image of this.images.values()) {
      image.view.root.alpha = image.alpha * left;
      this.standing.push({ view: image.view, x: image.x, y: image.y });
    }
  }

  private retire(id: number, image: Image): void {
    image.view.root.visible = false;
    this.spares.push(image.view);
    this.images.delete(id);
  }

  private pose(image: Image, d: Decoy, f: FighterEntity, real: CasterFrame, dtS: number): void {
    const speed = Math.hypot(d.vx, d.vy);
    // Every third copies his jump; any of them jumps what it is passing over.
    const jump = d.id % 3 === 0 ? real.heightM : 0;
    const top = this.heightAt(d.x, d.y);
    const heightM = Math.max(jump, top > 0 ? top + HOP_OVER_M : 0);
    let pose = image.animator.update(dtS, {
      speedMps: speed,
      maxSpeedMps: f.def.movement.maxSpeedMps,
      heightM: jump,
      peakHeightM: jump > 0 ? 1 : 0,
      sprinting: speed > (real.walkMps + real.runMps) / 2,
    });
    image.animator.takeFootfalls();
    // Every other one swings as he swings: a blow that hurts nobody.
    if (d.id % 2 === 0 && real.strike) pose = real.strike(pose);
    const across = d.dx - d.dy;
    if (Math.abs(across) > 0.15) image.facing = across > 0 ? 1 : -1;
    image.x = d.x;
    image.y = d.y;
    const view = image.view;
    view.mirrorFrom(f.view!);
    view.worldAt.x = d.x;
    view.worldAt.y = d.y;
    const at = this.project(d.x, d.y);
    view.root.position.set(at.x, at.y);
    view.draw(pose, image.facing, heightM, 0, 0, 0xffffff, {});
    view.root.alpha = image.alpha;
  }

  /** A struck figure fades where it stood, over a puff. */
  private drawPops(ill: Illusion, f: FighterEntity, real: CasterFrame): void {
    this.puffs.clear();
    ill.pops.forEach((pop, n) => {
      let ghost = this.ghosts[n];
      if (!ghost) {
        ghost = f.createView();
        this.ghosts[n] = ghost;
        this.actors.add(ghost.root, 0);
      }
      const k = pop.ageS / ILLUSION_POP_S;
      const at = this.project(pop.x, pop.y);
      ghost.root.visible = true;
      ghost.mirrorFrom(f.view!);
      ghost.worldAt.x = pop.x;
      ghost.worldAt.y = pop.y;
      ghost.root.position.set(at.x, at.y);
      this.still ??= f.createAnimator().update(0, IDLE);
      ghost.draw(this.still, f.facing, real.heightM, 0, 0, 0xffffff, {});
      ghost.root.alpha = 1 - k;
      this.puffs
        .ellipse(at.x, at.y - 0.8, 0.25 + k * 0.5, 0.45 + k * 0.6)
        .stroke({ width: 0.07, color: 0x9be7d8, alpha: 0.8 * (1 - k) });
    });
    for (let n = ill.pops.length; n < this.ghosts.length; n++) this.ghosts[n]!.root.visible = false;
  }
}

const IDLE = { speedMps: 0, maxSpeedMps: 1, heightM: 0, peakHeightM: 0 } as const;
