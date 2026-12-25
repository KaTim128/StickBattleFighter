/**
 * The Chain Cage's spectators as solid, lit figures (owner, 25/12/2026, TD-418): rounded limbs, clothes and a hat or hood, painted once onto one small
 * sheet and shown as sprites, so a crowd of two hundred costs the same few triangles each. They are scenery, so nothing finer than that.
 */
import { Rectangle, Texture } from 'pixi.js';
import { shade } from './painted-light';

/** Pixels to a metre on the sheet. */
export const CROWD_PX_PER_M = 96;
const CELL = { w: 96, h: 184 } as const;
const ARM = { w: 48, h: 80 } as const;
/** Where the feet and the shoulder joint are inside their cells, as a share of it. */
export const BODY_ANCHOR = { x: 0.5, y: 172 / CELL.h } as const;
export const ARM_ANCHOR = { x: 0.4, y: 12 / ARM.h } as const;

type Headgear = 'none' | 'cap' | 'hood' | 'beanie' | 'band' | 'brim';

/** Skin, top, trousers and what they wear on their head: greys only, so the crowd never draws the eye from the fight (owner, 25/12/2026). */
export const LOOKS: readonly { skin: number; top: number; legs: number; on: Headgear }[] = [
  { skin: 0x6e6f74, top: 0x3a3b40, legs: 0x26272b, on: 'cap' },
  { skin: 0x5c5d62, top: 0x44454b, legs: 0x232428, on: 'hood' },
  { skin: 0x77787d, top: 0x55565c, legs: 0x2c2d31, on: 'none' },
  { skin: 0x64656a, top: 0x303136, legs: 0x26272b, on: 'beanie' },
  { skin: 0x6a6b70, top: 0x4b4c52, legs: 0x222327, on: 'brim' },
  { skin: 0x595a5f, top: 0x3e3f45, legs: 0x2f3035, on: 'band' },
  { skin: 0x707176, top: 0x2c2d32, legs: 0x35363b, on: 'hood' },
  { skin: 0x606166, top: 0x505157, legs: 0x26272b, on: 'none' },
];
export const CROWD_LOOKS = LOOKS.length;

export interface CrowdArt {
  readonly bodies: readonly Texture[];
  readonly arms: readonly Texture[];
  destroy(): void;
}

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const OUTLINE = 'rgba(8, 5, 12, 0.92)';

/** A rounded limb from one joint to the next: light on its upper left, dark round the other side. */
function limb(c: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], r: number, colour: number) {
  const path = (width: number, style: string, dx = 0, dy = 0): void => {
    c.beginPath();
    pts.forEach(([x, y], i) => {
      if (i) c.lineTo(x + dx, y + dy);
      else c.moveTo(x + dx, y + dy);
    });
    c.lineWidth = width;
    c.strokeStyle = style;
    c.stroke();
  };
  path(r * 2 + 3, OUTLINE);
  // From the shaded rim to the lit side, a little narrower and nearer the light each time.
  for (let i = 0; i < 6; i++) {
    const k = i / 5;
    path(r * 2 * (1 - k * 0.78), css(shade(colour, 0.5 + k * 0.85)), -r * 0.42 * k, -r * 0.22 * k);
  }
}

/** A ball lit from the upper left. */
function ball(c: CanvasRenderingContext2D, x: number, y: number, r: number, colour: number, squash = 1): void {
  const light = c.createRadialGradient(x - r * 0.4, y - r * 0.45 * squash, r * 0.05, x, y, r * 1.05);
  light.addColorStop(0, css(shade(colour, 1.5)));
  light.addColorStop(0.45, css(shade(colour, 1.02)));
  light.addColorStop(1, css(shade(colour, 0.42)));
  c.beginPath();
  c.ellipse(x, y, r, r * squash, 0, 0, Math.PI * 2);
  c.fillStyle = light;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = OUTLINE;
  c.stroke();
}

function drawBody(c: CanvasRenderingContext2D, look: (typeof LOOKS)[number]): void {
  const x = CELL.w * BODY_ANCHOR.x;
  const foot = CELL.h * BODY_ANCHOR.y;
  const m = CROWD_PX_PER_M;
  const at = (dx: number, up: number): [number, number] => [x + dx * m, foot - up * m];
  // Turned three quarters toward the ring: the far leg is a little behind and higher.
  c.fillStyle = 'rgba(8, 5, 12, 0.4)';
  c.beginPath();
  c.ellipse(x + 4, foot + 1, 25, 8, 0, 0, Math.PI * 2);
  c.fill();
  for (const [hip, knee, toe, back] of [
    [-0.06, -0.12, -0.13, 0.04],
    [0.07, 0.12, 0.11, 0],
  ] as const) {
    limb(c, [at(hip, 0.66), at(knee, 0.36 + back), at(toe, 0.06 + back)], 7, look.legs);
    limb(c, [at(toe, 0.03 + back), at(toe + 0.07, 0.015 + back)], 5, 0x3a3238);
  }
  // Chest over waist, then neck and head.
  limb(c, [at(0, 0.7), at(0.005, 0.86)], 11, look.top);
  limb(c, [at(0.005, 0.88), at(0.01, 1.07)], 14.5, look.top);
  if (look.on === 'hood') limb(c, [at(-0.07, 1.18), at(0.06, 1.16)], 9, look.top);
  limb(c, [at(0.01, 1.18), at(0.015, 1.26)], 5, look.skin);
  const [hx, hy] = at(0.02, 1.4);
  if (look.on === 'hood') {
    ball(c, hx - 2, hy - 1, 20, look.top, 1.06);
    ball(c, hx + 4, hy + 2, 13.5, shade(look.skin, 0.8));
    return;
  }
  ball(c, hx, hy, 17, look.skin);
  const cloth = shade(look.top, 1.15);
  if (look.on === 'none') return;
  c.save();
  if (look.on === 'band') {
    c.beginPath();
    c.arc(hx, hy, 17, 0, Math.PI * 2);
    c.clip();
    limb(
      c,
      [
        [hx - 18, hy - 5],
        [hx + 18, hy - 3],
      ],
      3.4,
      cloth,
    );
  } else {
    if (look.on === 'brim')
      limb(
        c,
        [
          [hx - 21, hy - 6],
          [hx + 21, hy - 5],
        ],
        3,
        cloth,
      );
    if (look.on === 'cap')
      limb(
        c,
        [
          [hx + 6, hy - 5],
          [hx + 23, hy - 1],
        ],
        3,
        cloth,
      );
    // The crown of the hat covers the top of the head.
    c.beginPath();
    c.rect(0, 0, CELL.w, hy - 4);
    c.clip();
    ball(c, hx, hy - 1, 18.5, cloth, look.on === 'cap' ? 0.98 : 1.12);
  }
  c.restore();
}

function drawArm(c: CanvasRenderingContext2D, look: (typeof LOOKS)[number]): void {
  const [x, y] = [ARM.w * ARM_ANCHOR.x, ARM.h * ARM_ANCHOR.y];
  const elbow: [number, number] = [x + 9, y + 25];
  limb(c, [elbow, [x + 11, y + 48]], 5, look.skin);
  ball(c, x + 11, y + 52, 6.5, look.skin);
  limb(c, [[x, y], elbow], 6.5, look.top);
}

/** The painted sheet, or blank figures where there is no screen (tests, the online server). */
export function paintCrowd(): CrowdArt {
  if (typeof document === 'undefined') {
    const blank = LOOKS.map(() => Texture.EMPTY);
    return { bodies: blank, arms: blank, destroy: () => {} };
  }
  const sheet = document.createElement('canvas');
  sheet.width = CELL.w * LOOKS.length;
  sheet.height = CELL.h + ARM.h;
  const c = sheet.getContext('2d')!;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  LOOKS.forEach((look, i) => {
    c.save();
    c.translate(i * CELL.w, 0);
    drawBody(c, look);
    c.translate(0, CELL.h);
    drawArm(c, look);
    c.restore();
  });
  const whole = Texture.from(sheet, true);
  const cut = (x: number, y: number, w: number, h: number) =>
    new Texture({ source: whole.source, frame: new Rectangle(x, y, w, h) });
  const bodies = LOOKS.map((_, i) => cut(i * CELL.w, 0, CELL.w, CELL.h));
  const arms = LOOKS.map((_, i) => cut(i * CELL.w, CELL.h, ARM.w, ARM.h));
  return {
    bodies,
    arms,
    destroy: () => {
      for (const t of [...bodies, ...arms]) t.destroy();
      whole.destroy(true);
    },
  };
}
