import { type Container, Graphics } from 'pixi.js';
import { ILLUSION_POP_S, type Illusion, imageAt, turnImage } from '../../abilities/illusion';
import type { Pose } from '../../animation/skeleton';
import type { DodgeLook, StickmanView } from '../../rendering/stickman-view';
import type { YSortLayer } from '../../rendering/y-sort-layer';
import type { FighterEntity } from './fighter-entity';

/** One frame of the real figure, to be repeated by the images. */
export interface DrawnFigure {
  readonly x: number;
  readonly y: number;
  readonly pose: Pose;
  readonly heightM: number;
  readonly tiltRad: number;
  readonly flash: number;
  readonly flashColour: number;
  readonly dodge: DodgeLook;
}

/** The faint doubles that drift off every figure, and how strong they are. */
const ECHO_ALPHA = 0.22;
/** How far a figure shimmers off its spot, and how far its double drifts, metres. */
const SHIMMER_M = 0.05;
const ECHO_M = 0.34;

/**
 * What the fooled player's screen draws for Critical Point's illusion (TD-374): the false images, a faint drifting double of every figure and the puff of
 * a struck image. Real and false are treated alike: the shimmer depends only on where a figure stands. Other screens never use this.
 */
export class IllusionImages {
  private readonly images: StickmanView[] = [];
  private readonly echoes: StickmanView[] = [];
  private readonly ghosts: StickmanView[] = [];
  private readonly puffs = new Graphics();
  private clockS = 0;

  constructor(
    private readonly actors: YSortLayer,
    overlay: Container,
    private readonly project: (x: number, y: number) => { x: number; y: number },
  ) {
    overlay.addChild(this.puffs);
  }

  tick(dtS: number): void {
    this.clockS += dtS;
  }

  /**
   * Draw this frame's images of `f` under `ill`, and shimmer the real figure with them. `echoes` off (touch screens) leaves the doubles out to save work.
   */
  draw(ill: Illusion, f: FighterEntity, drawn: DrawnFigure, echoes: boolean): void {
    const real = f.view;
    if (!real) return;
    const figures: { k: number; view: StickmanView; x: number; y: number; facing: 1 | -1 }[] = [
      { k: 0, view: real, x: drawn.x, y: drawn.y, facing: f.facing },
    ];
    ill.fakes.forEach((k, n) => {
      const view = this.spare(this.images, n, f);
      const at = imageAt(ill, drawn, k);
      const aim = turnImage(ill, f.aim, k);
      // Which way it faces on screen: the turned aim, read across the screen.
      const across = aim.x - aim.y;
      figures.push({ k, view, x: at.x, y: at.y, facing: Math.abs(across) < 0.05 ? f.facing : across > 0 ? 1 : -1 });
    });
    for (let n = ill.fakes.length; n < this.images.length; n++) this.images[n]!.root.visible = false;
    // A found caster is no longer one of the figures: the scene hides him, and his ghost fades below.
    if (ill.found) figures.shift();
    figures.forEach((fig, n) => {
      const phase = (fig.x - ill.x) * 2.1 + (fig.y - ill.y) * 3.7;
      const t = this.clockS * 9 + phase;
      const at = this.project(fig.x + Math.sin(t) * SHIMMER_M, fig.y + Math.cos(t * 0.8) * SHIMMER_M);
      if (fig.k !== 0) this.copy(fig.view, real, at, fig.facing, drawn);
      else real.root.position.set(at.x, at.y);
      if (ill.found) fig.view.root.alpha = 1; // the copy must not inherit the hidden real one's fade
      if (!echoes) return;
      const echo = this.spare(this.echoes, n, f);
      const drift = this.clockS * 2.3 + phase;
      this.copy(
        echo,
        real,
        this.project(fig.x + Math.cos(drift) * ECHO_M, fig.y + Math.sin(drift) * ECHO_M),
        fig.facing,
        drawn,
      );
      echo.root.alpha *= ECHO_ALPHA;
    });
    // Every figure that goes (a struck image, or the real one found out) fades away where it stood, over its puff.
    ill.pops.forEach((pop, n) => {
      const ghost = this.spare(this.ghosts, n, f);
      this.copy(ghost, real, this.project(pop.x, pop.y), f.facing, drawn);
      ghost.root.alpha = 1 - pop.ageS / ILLUSION_POP_S;
    });
    for (let n = ill.pops.length; n < this.ghosts.length; n++) this.ghosts[n]!.root.visible = false;
    for (let n = echoes ? figures.length : 0; n < this.echoes.length; n++) this.echoes[n]!.root.visible = false;
    this.puffs.clear();
    for (const pop of ill.pops) {
      const k = pop.ageS / ILLUSION_POP_S;
      const at = this.project(pop.x, pop.y);
      this.puffs
        .ellipse(at.x, at.y - 0.8, 0.25 + k * 0.5, 0.45 + k * 0.6)
        .stroke({ width: 0.07, color: 0x9be7d8, alpha: 0.8 * (1 - k) });
    }
  }

  hide(): void {
    for (const v of this.images) v.root.visible = false;
    for (const v of this.echoes) v.root.visible = false;
    for (const v of this.ghosts) v.root.visible = false;
    this.puffs.clear();
  }

  private spare(pool: StickmanView[], n: number, f: FighterEntity): StickmanView {
    let view = pool[n];
    if (!view) {
      view = f.createView();
      pool[n] = view;
      this.actors.add(view.root, 0);
    }
    view.root.visible = true;
    return view;
  }

  private copy(
    view: StickmanView,
    real: StickmanView,
    at: { x: number; y: number },
    facing: 1 | -1,
    d: DrawnFigure,
  ): void {
    view.mirrorFrom(real);
    view.worldAt.x = d.x;
    view.worldAt.y = d.y;
    view.root.position.set(at.x, at.y);
    view.draw(d.pose, facing, d.heightM, d.tiltRad, d.flash, d.flashColour, d.dodge);
  }
}
