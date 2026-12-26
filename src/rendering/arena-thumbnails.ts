import { type Application, Container, Rectangle, type Texture } from 'pixi.js';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { buildArenaView } from './arena-view';
import { isoBounds } from './projection';
import { tallestPropM } from './prop-view';
import { hashText } from './strip-cache';

/**
 * Arena picture cards (owner, 18/12/2026): each arena's thumbnail is the arena itself, drawn by the game's own
 * `buildArenaView` and read back once, so it always shows the real floor, walls, props, lighting and layout.
 * Arena thumbnails never contain fighters.
 */
export const THUMB_W = 640;
export const THUMB_H = 360;

/** A view-space rectangle to fit into the picture. */
interface Box {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** The whole arena: walls and the tallest props included, the way the fight camera's overview frames it. */
function wholeArena(arena: ArenaLayout): Box {
  const t = arena.wallThicknessM;
  const tall = Math.max(2.4, tallestPropM(arena.props));
  return isoBounds(-t, -t, arena.widthM + t, arena.heightM + t, 0, tall);
}

/** Scales and centres `box` in the picture with a small margin. */
function fit(box: Box): { k: number; x: number; y: number } {
  const bw = box.maxX - box.minX;
  const bh = box.maxY - box.minY;
  const k = Math.min(THUMB_W / bw, THUMB_H / bh) * 0.97;
  return { k, x: (THUMB_W - bw * k) / 2 - box.minX * k, y: (THUMB_H - bh * k) / 2 - box.minY * k };
}

/** Darkens the corners and lays a soft light along the top, so every card reads as one family. */
function finish(ctx: CanvasRenderingContext2D): void {
  const v = ctx.createRadialGradient(
    THUMB_W / 2,
    THUMB_H / 2,
    THUMB_H * 0.35,
    THUMB_W / 2,
    THUMB_H / 2,
    THUMB_W * 0.62,
  );
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);
  const top = ctx.createLinearGradient(0, 0, 0, THUMB_H * 0.4);
  top.addColorStop(0, 'rgba(255,255,255,0.08)');
  top.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);
}

/** Bump when the picture drawing changes in a way the arena layout does not show (the cache key carries it). */
export const THUMB_RENDERER_VERSION = 2;

/** Browsers disagree on the last digits of a sine, and some layouts are placed with one: a millionth of a metre is close enough to be the same arena. */
const rounded = (_key: string, value: unknown): unknown =>
  typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value;

/** The cache key of an arena's picture: its id, a hash of its layout and the picture renderer version; null when the layout cannot be hashed. */
export function arenaThumbKey(arena: ArenaLayout): string | null {
  try {
    return `arena|${arena.id}|${hashText(JSON.stringify(arena, rounded))}|t${THUMB_RENDERER_VERSION}`;
  } catch {
    return null;
  }
}

/** Reads the drawn picture back, adds the card finish and encodes it as a JPEG blob off the main thread (a data URL when the browser has no `toBlob`). */
function toImage(app: Application, picture: Texture): Promise<Blob | string> {
  const canvas = app.renderer.extract.canvas(picture) as HTMLCanvasElement;
  const out = document.createElement('canvas');
  out.width = THUMB_W;
  out.height = THUMB_H;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0b0d14';
    ctx.fillRect(0, 0, THUMB_W, THUMB_H);
    ctx.drawImage(canvas, 0, 0);
    finish(ctx);
  }
  if (typeof out.toBlob !== 'function') return Promise.resolve(out.toDataURL('image/jpeg', 0.88));
  return new Promise((resolve) =>
    out.toBlob((b) => resolve(b ?? out.toDataURL('image/jpeg', 0.88)), 'image/jpeg', 0.88),
  );
}

/**
 * One arena's picture: the empty arena, no fighters. One arena per call (owner, 20/12/2026: faster selection screens), in three steps
 * with `pause` between them (build, draw, read back), so the page keeps answering instead of freezing for every arena at once.
 */
export async function renderArenaThumbnail(
  app: Application,
  arena: ArenaLayout,
  pause: () => Promise<void>,
): Promise<Blob | string> {
  const stage = new Container();
  const view = buildArenaView(arena);
  let picture: Texture | null = null;
  try {
    const f = fit(wholeArena(arena));
    view.world.scale.set(f.k);
    view.world.position.set(f.x, f.y);
    stage.addChild(view.world);
    // Let anything that moves on its own (Tokyo's rain, ripples and sign flicker) get going before the picture is taken.
    for (let i = 0; i < 12; i++) view.update?.(0.05);
    view.actors.update(); // near things over far ones, as in a fight
    await pause();
    picture = app.renderer.generateTexture({
      target: stage,
      frame: new Rectangle(0, 0, THUMB_W, THUMB_H),
      resolution: 1,
    });
    // The read-back waits for the graphics card to finish: give it frames to finish on its own first, so the page never stalls on it.
    await pause();
    await pause();
    return await toImage(app, picture);
  } finally {
    picture?.destroy(true);
    view.destroy();
    stage.destroy();
  }
}
