import {
  type ColorMatrix,
  ColorMatrixFilter,
  Container,
  Graphics,
  Matrix,
  type Renderer,
  RenderTexture,
  Sprite,
} from 'pixi.js';
import { iso } from './projection';
import type { StickmanView } from './stickman-view';

/** `bolt` is thrown along by speed and crackles; `time` stands still in a clock that runs backwards; `plain` only fades. */
export type AfterImageStyle = 'bolt' | 'time' | 'plain';

/** Someone's faded picture left where they were: who, where on the map, which way they went, how much of it is left (1 new, 0 gone), and its colours. */
export interface AfterImage {
  readonly key: string;
  readonly view: StickmanView;
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly left: number;
  readonly style: AfterImageStyle;
  readonly dark: number;
  readonly light: number;
}

/** A picture's size, and where the feet are in it: room for a long weapon held high. */
const PX_PER_M = 104;
const SIDE_PX = 384;
const FOOT = { x: SIDE_PX / 2, y: SIDE_PX * 0.8 };
/** At most this many different pictures; past it the newest images share the last one. */
const MAX_PICTURES = 14;
/** Images left closer together in time than this show the same picture. */
const SHARED_S = 0.045;
const INK = 0x120f1c;

interface Picture {
  readonly texture: RenderTexture;
  users: number;
  view: StickmanView | null;
  atS: number;
}

interface Shown {
  readonly root: Container;
  readonly body: Sprite;
  readonly echo: Sprite;
  readonly marks: Graphics;
  picture: Picture;
  /** Which way it was drawn facing, and its own beat. */
  readonly seed: number;
  seen: boolean;
}

/** Shades from `dark` to `light` by how bright the fighter's own paint is, with a little of that paint left in. */
export function shadesOf(dark: number, light: number, own: number): ColorMatrix {
  const m: number[] = [];
  const luma = [0.299, 0.587, 0.114];
  for (let c = 0; c < 3; c++) {
    const shift = 16 - c * 8;
    const [d, l] = [((dark >> shift) & 255) / 255, ((light >> shift) & 255) / 255];
    // Most fighters wear mid and dark paint: the shades are spread over that part so the drawing stays readable.
    for (let k = 0; k < 3; k++) m.push((l - d) * 1.6 * luma[k]! * (1 - own) + (k === c ? own : 0));
    m.push(0, d * (1 - own));
  }
  m.push(0, 0, 0, 1, 0);
  return m as unknown as ColorMatrix;
}

/**
 * The faded copies a fighter leaves behind (owner, 25/12/2026: "it should show a faded version of Voltar instead of this rectangular stickman version"): the
 * fighter itself, painted into a small picture in the pose of that moment, shown in its ability's own way. The pictures are kept and used again.
 */
export class AfterImages {
  private readonly pictures: Picture[] = [];
  private readonly shown = new Map<string, Shown>();
  private readonly spare: Shown[] = [];
  private scratch: RenderTexture | null = null;
  private readonly plate = new Sprite();
  private readonly stage = new Container();
  private readonly tone = new ColorMatrixFilter();

  constructor(private readonly actors: Container) {
    this.plate.filters = [this.tone];
    this.stage.addChild(this.plate);
  }

  /** Once per drawn frame, before it: show exactly these. `t` is the fight's clock, seconds. */
  show(renderer: Renderer, images: readonly AfterImage[], t: number): void {
    if (images.length === 0 && this.shown.size === 0) return;
    for (const s of this.shown.values()) s.seen = false;
    for (const image of images) {
      let s = this.shown.get(image.key);
      if (!s) {
        const picture = this.picture(renderer, image, t);
        s = this.spare.pop() ?? this.make(picture);
        s.picture = picture;
        picture.users++;
        s.body.texture = s.echo.texture = picture.texture;
        s.root.visible = true;
        this.shown.set(image.key, s);
      }
      s.seen = true;
      place(s, image, t);
    }
    for (const [key, s] of this.shown) {
      if (s.seen) continue;
      s.picture.users--;
      s.root.visible = false;
      this.shown.delete(key);
      this.spare.push(s);
    }
  }

  private make(picture: Picture): Shown {
    const root = new Container();
    root.label = 'after-image';
    const sprite = (): Sprite => {
      const o = new Sprite(picture.texture);
      o.anchor.set(FOOT.x / SIDE_PX, FOOT.y / SIDE_PX);
      o.scale.set(1 / PX_PER_M);
      return o;
    };
    const [marks, echo, body] = [new Graphics(), sprite(), sprite()];
    root.addChild(marks, echo, body);
    this.actors.addChild(root);
    return { root, body, echo, marks, picture, seed: this.shown.size + this.spare.length, seen: true };
  }

  private picture(renderer: Renderer, image: AfterImage, t: number): Picture {
    const recent = this.pictures.find((p) => p.view === image.view && t >= p.atS && t - p.atS < SHARED_S);
    if (recent) return recent;
    let p = this.pictures.find((o) => o.users === 0);
    if (!p && this.pictures.length >= MAX_PICTURES) {
      return (
        this.pictures.find((o) => o.view === image.view) ?? this.pictures.reduce((a, b) => (b.users < a.users ? b : a))
      );
    }
    const size = { width: SIDE_PX, height: SIDE_PX, resolution: 1 };
    if (!p) {
      p = { texture: RenderTexture.create(size), users: 0, view: null, atS: 0 };
      this.pictures.push(p);
    }
    p.view = image.view;
    p.atS = t;
    this.scratch ??= RenderTexture.create({ ...size, antialias: true });
    image.view.paintInto(renderer, this.scratch, new Matrix(PX_PER_M, 0, 0, PX_PER_M, FOOT.x, FOOT.y));
    this.tone.matrix = shadesOf(image.dark, image.light, image.style === 'time' ? 0.42 : 0.3);
    this.plate.texture = this.scratch;
    renderer.render({ container: this.stage, target: p.texture, clear: true, clearColor: [0, 0, 0, 0] });
    return p;
  }

  destroy(): void {
    for (const p of this.pictures) p.texture.destroy(true);
    this.scratch?.destroy(true);
    this.stage.destroy({ children: true });
    for (const s of [...this.shown.values(), ...this.spare]) s.root.destroy({ children: true });
    this.shown.clear();
    this.pictures.length = this.spare.length = 0;
  }
}

function place(s: Shown, image: AfterImage, t: number): void {
  const at = iso(image.x, image.y, 0);
  const { root, body, echo, marks } = s;
  const left = Math.max(0, Math.min(1, image.left));
  root.position.set(at.x, at.y);
  root.zIndex = at.y - 0.03;
  const k = 1 / PX_PER_M;
  const beat = s.seed * 1.7;
  marks.clear();
  if (image.style === 'bolt') {
    // Dragged out along the way he went, leaning back into it, flickering like a spark, and gone almost at once.
    const across = image.dirX - image.dirY;
    const way = across < 0 ? -1 : 1;
    const flicker = Math.sin(t * 90 + beat * 3) > -0.4 ? 1 : 0.55;
    const drag = (1 - left) * 0.4;
    body.scale.set(k * (1 + drag * 0.5), k);
    body.skew.x = way * drag;
    body.alpha = 0.85 * left * flicker;
    echo.visible = true;
    echo.scale.set(k * (1 + drag), k);
    echo.skew.x = way * drag * 1.5;
    echo.position.set(-way * (0.14 + drag * 0.8), 0);
    echo.alpha = 0.4 * left * flicker;
    // Speed lines off his back, and one bolt that jumps from shoulder to heel.
    for (let i = 0; i < 4; i++) {
      const z = 0.35 + i * 0.36 + 0.08 * Math.sin(beat + i * 2.3);
      const from = -way * (0.2 + 0.1 * ((i * 3) % 4));
      const long = (0.5 + 0.35 * ((i + s.seed) % 3)) * (0.5 + left * 0.5);
      marks.poly([from, -z - 0.02, from - way * long, -z, from, -z + 0.02]);
    }
    marks.fill({ color: image.light, alpha: 0.7 * left });
    const jump = Math.floor(t * 24) + s.seed;
    const wild = (i: number): number => ((Math.sin(jump * 12.9 + i * 78.2) * 43758.5) % 1) * 0.22;
    marks.moveTo(-way * 0.1, -1.5);
    for (let i = 1; i <= 6; i++) marks.lineTo(-way * 0.12 * i * 0.5 + wild(i), -1.5 + i * 0.24);
    marks.stroke({ width: 0.035, color: 0xffffff, alpha: 0.9 * left * flicker, join: 'miter' });
  } else if (image.style === 'time') {
    // A moment kept: it stands exactly as he stood, a golden second of it slipping out of step, over a clock running backwards.
    const slip = 0.05 + 0.16 * (1 - left);
    body.scale.set(k);
    body.skew.x = 0;
    body.alpha = 0.72 * Math.min(1, left * 1.6);
    echo.visible = true;
    echo.scale.set(k);
    echo.skew.x = 0;
    echo.position.set(slip * Math.sin(t * 2.6 + beat), -slip * 0.35);
    echo.alpha = 0.3 * Math.min(1, left * 1.6);
    const o = Math.min(1, left * 2);
    marks.ellipse(0, 0, 0.44, 0.22).stroke({ width: 0.06, color: INK, alpha: 0.7 * o });
    marks.ellipse(0, 0, 0.44, 0.22).stroke({ width: 0.025, color: image.light, alpha: o });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = i % 3 ? 0.35 : 0.3;
      marks.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.5).lineTo(Math.cos(a) * 0.4, Math.sin(a) * 0.2);
    }
    // Its hand runs back as the moment is used up.
    const a = -Math.PI / 2 - (1 - left) * Math.PI * 2;
    marks.moveTo(0, 0).lineTo(Math.cos(a) * 0.33, Math.sin(a) * 0.165);
    marks.stroke({ width: 0.03, color: image.light, alpha: o, cap: 'round' });
  } else {
    body.scale.set(k);
    body.skew.x = 0;
    body.alpha = 0.65 * left;
    echo.visible = false;
  }
}
