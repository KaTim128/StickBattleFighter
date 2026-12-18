import { type Application, Container, Rectangle } from 'pixi.js';
import { idlePose } from '../animation/greybox-motion';
import type { Pose } from '../animation/skeleton';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import type { FighterDef } from '../data/fighters/fighter-def';
import { buildArenaView } from './arena-view';
import { iso, isoBounds } from './projection';
import { tallestPropM } from './prop-view';
import { StickmanView } from './stickman-view';

/**
 * Arena picture cards (owner, 18/12/2026): each arena's thumbnail is the arena itself, drawn by the game's own
 * `buildArenaView` and read back once, so it always shows the real floor, walls, props, lighting and layout.
 * Arena thumbnails never contain fighters.
 */
export const THUMB_W = 640;
export const THUMB_H = 360;

const rad = (d: number): number => (d * Math.PI) / 180;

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

function toImage(app: Application, stage: Container): string {
  const canvas = app.renderer.extract.canvas({
    target: stage,
    frame: new Rectangle(0, 0, THUMB_W, THUMB_H),
    resolution: 1,
    clearColor: 0x0b0d14,
  }) as HTMLCanvasElement;
  const out = document.createElement('canvas');
  out.width = THUMB_W;
  out.height = THUMB_H;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.drawImage(canvas, 0, 0);
    finish(ctx);
  }
  return out.toDataURL('image/jpeg', 0.88);
}

/** One picture per arena (id → data URL): the empty arena, no fighters. */
export function renderArenaThumbnails(app: Application, arenas: readonly ArenaLayout[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const arena of arenas) {
    const stage = new Container();
    const view = buildArenaView(arena);
    try {
      const f = fit(wholeArena(arena));
      view.world.scale.set(f.k);
      view.world.position.set(f.x, f.y);
      stage.addChild(view.world);
      // Let anything that moves on its own (Tokyo's rain, ripples and sign flicker) get going before the picture is taken.
      for (let i = 0; i < 12; i++) view.update?.(0.05);
      out.set(arena.id, toImage(app, stage));
    } finally {
      view.destroy();
      stage.destroy();
    }
  }
  return out;
}
