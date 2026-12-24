import { type Container, Graphics } from 'pixi.js';
import {
  figureAt,
  type GrandState,
  type GrandTiming,
  isDispelled,
  revealAtS,
  SMOKE_S,
  vanishAtS,
} from '../../abilities/grand-illusion';
import type { StickmanAnimator } from '../../animation/animator';
import { CLIPS, type StrikeClip, strikePose } from '../../animation/clips';
import type { StickmanView } from '../../rendering/stickman-view';
import type { YSortLayer } from '../../rendering/y-sort-layer';
import type { FighterEntity } from './fighter-entity';

/** Each false magician attacks his own way, in turn: a kick, a flick of cards, a side kick, a wand sweep, a spinning kick. */
const MOVES = ['magix.tap-kick', 'magix.card-flick', 'magix.side-flick', 'magix.wand-sweep', 'magix.spin-flourish'];
const BLOW = { windupS: 0.6, activeS: 0.15, recoveryS: 0.25 } as const;
const IDLE = { speedMps: 0, maxSpeedMps: 1, heightM: 0, peakHeightM: 0 } as const;
const VIOLET = 0x6a2fb0;
const LILAC = 0xd9a6ff;
const GOLD = 0xfff4c2;
const DEEP = 0x1a0f2e;

interface Image {
  readonly view: StickmanView;
  readonly animator: StickmanAnimator;
}

/** The false magicians of one caster's Grand Illusion, drawn in his own look, and the smoke they leave. */
export class GrandIllusionImages {
  private readonly images: Image[] = [];
  private readonly smoke = new Graphics();
  /** This frame's figures: the scene sorts and sees past them exactly as it does a fighter. */
  readonly standing: { view: StickmanView; x: number; y: number }[] = [];

  constructor(
    private readonly actors: YSortLayer,
    overlay: Container,
    private readonly project: (x: number, y: number) => { x: number; y: number },
  ) {
    overlay.addChild(this.smoke);
  }

  draw(s: GrandState, d: GrandTiming, f: FighterEntity, dtS: number): void {
    this.standing.length = 0;
    this.smoke.clear();
    if (!f.view) return;
    for (let i = 0; i < d.strikes; i++) {
      let image = this.images[i];
      if (!image) {
        image = { view: f.createView(), animator: f.createAnimator() };
        this.images[i] = image;
        this.actors.add(image.view.root, 0);
      }
      const figure = figureAt(s, d, i);
      const shown = !isDispelled(s, i) && s.t < vanishAtS(d, i) + 0.12;
      image.view.root.visible = shown;
      // A dispelled figure goes up in the same smoke, where it stood.
      const puff = isDispelled(s, i) ? null : figure.smokeS;
      const at = this.project(figure.x, figure.y);
      if (puff !== null) this.puff(at, puff / SMOKE_S, i);
      if (!shown) continue;
      let pose = image.animator.update(dtS, IDLE);
      image.animator.takeFootfalls();
      if (figure.strikeK !== null)
        pose = strikePose(pose, CLIPS[MOVES[i % MOVES.length]!] as StrikeClip, figure.strikeK, BLOW);
      const view = image.view;
      view.mirrorFrom(f.view);
      view.worldAt.x = figure.x;
      view.worldAt.y = figure.y;
      view.root.position.set(at.x, at.y);
      view.draw(pose, figure.dx - figure.dy >= 0 ? 1 : -1, 0, 0, 0, 0xffffff, {});
      view.root.alpha = figure.alpha;
      this.standing.push({ view, x: figure.x, y: figure.y });
      // The blow that is magic rather than muscle leaves a flash of it at the hand.
      if (figure.strikeK !== null && i % 2 === 1)
        this.flash(this.project(figure.x + figure.dx * 0.6, figure.y + figure.dy * 0.6), figure.strikeK);
    }
    // The smoke the real one steps out of.
    const since = s.t - revealAtS(d);
    if (since >= 0 && since < SMOKE_S) this.puff(this.project(s.realX, s.realY), since / SMOKE_S, d.strikes);
  }

  clear(): void {
    this.standing.length = 0;
    this.smoke.clear();
    for (const i of this.images) i.view.root.visible = false;
  }

  /** A burst of violet smoke: billows rising and spreading, a ring on the floor, sparks and playing-card flecks thrown out of it. */
  private puff(at: { x: number; y: number }, k: number, seed: number): void {
    const fade = 1 - k;
    for (let n = 0; n < 9; n++) {
      const a = (n / 9) * Math.PI * 2 + seed;
      const r = 0.12 + 0.55 * k;
      this.smoke
        .circle(
          at.x + Math.cos(a) * r,
          at.y - 0.35 - 0.95 * k * (0.4 + (n % 3) * 0.3) - Math.sin(a) * r * 0.4,
          0.16 + 0.2 * k,
        )
        .fill({ color: n % 3 === 0 ? DEEP : n % 3 === 1 ? VIOLET : LILAC, alpha: 0.6 * fade });
    }
    this.smoke
      .ellipse(at.x, at.y, 0.25 + 0.7 * k, (0.25 + 0.7 * k) * 0.45)
      .stroke({ width: 0.05, color: LILAC, alpha: fade });
    for (let n = 0; n < 10; n++) {
      const a = n * 2.4 + seed * 1.7;
      const r = 0.2 + 1.1 * k;
      const x = at.x + Math.cos(a) * r;
      const y = at.y - 0.8 + Math.sin(a) * r * 0.7 + k * k * 0.6;
      if (n % 3 === 0) this.smoke.rect(x - 0.035, y - 0.05, 0.07, 0.1).fill({ color: 0xfaf6ee, alpha: fade });
      else this.smoke.circle(x, y, 0.03).fill({ color: GOLD, alpha: fade });
    }
  }

  private flash(at: { x: number; y: number }, k: number): void {
    if (k < 0.55 || k > 0.85) return;
    const grow = (k - 0.55) / 0.3;
    for (let n = 0; n < 6; n++) {
      const a = (n / 6) * Math.PI * 2;
      this.smoke
        .moveTo(at.x + Math.cos(a) * 0.08, at.y - 0.9 + Math.sin(a) * 0.08)
        .lineTo(at.x + Math.cos(a) * (0.2 + 0.25 * grow), at.y - 0.9 + Math.sin(a) * (0.2 + 0.25 * grow))
        .stroke({ width: 0.045, color: n % 2 ? GOLD : LILAC, alpha: 1 - grow });
    }
  }
}
