import { Container, Matrix, Rectangle, type Renderer, RenderTexture, Sprite, Texture } from 'pixi.js';
import type { ViewRect } from './view-culler';

/** One painted square, pixels: about four to six of them fill a phone's screen. */
const TILE_PX = 1024;
/** Painted past the edge that is shown, so that two neighbours blend into the same picture there and meet without a seam. */
const LAP_PX = 2;
/** Never sharper than this many pixels a metre. */
const MAX_PX_PER_M = 128;
/** Painted this much sharper than asked for, so that a closer camera does not paint it all again. */
const SPARE = 1.15;
/** Fewer shapes than this are quicker to draw than to paint. */
const MIN_SHAPES = 150;

/** Scenery that never changes, drawn one after the other with nothing that moves in between. */
export interface StillRun {
  readonly parent: Container;
  readonly nodes: readonly Container[];
  /** From the parent's own space to the arena's screen metres. */
  readonly toWorld: Matrix;
}

const shapesIn = (n: Container): number =>
  ((n as { context?: { instructions: readonly unknown[] } }).context?.instructions.length ?? 0) +
  n.children.reduce((sum, c) => sum + shapesIn(c as Container), 0);

/** Find the still scenery under `parent`: everything but `moving` and what holds it. More may be put into `open` later, so that one always stays where it is. */
export function stillRuns(
  parent: Container,
  moving: ReadonlySet<Container>,
  open: Container | null = null,
  toWorld = new Matrix(),
): StillRun[] {
  const runs: StillRun[] = [];
  let run: Container[] = [];
  const close = (): void => {
    if (run.reduce((sum, n) => sum + shapesIn(n), 0) >= MIN_SHAPES) runs.push({ parent, nodes: run, toWorld });
    run = [];
  };
  const blends = (n: Container): boolean =>
    (n.blendMode !== 'inherit' && n.blendMode !== 'normal') || n.children.some(blends);
  const holdsMoving = (n: Container): boolean => n.children.some((c) => moving.has(c) || holdsMoving(c));
  for (const child of parent.children as Container[]) {
    // Light that is added to what lies under it can only be painted together with that: on the first run, which starts with the floor or the sky itself.
    if (moving.has(child) || (run[0] !== parent.children[0] && blends(child))) close();
    else if (child === open || holdsMoving(child)) {
      close();
      child.updateLocalTransform();
      if (child.alpha === 1) runs.push(...stillRuns(child, moving, open, toWorld.clone().append(child.localTransform)));
    } else run.push(child);
  }
  close();
  return runs;
}

interface Layer {
  readonly run: StillRun;
  /** The scenery itself, out of the picture. */
  readonly stage: Container;
  /** What stands in for it. */
  readonly shown: Container;
  readonly bounds: ViewRect;
  readonly tiles: Map<string, Sprite>;
}

/**
 * Paints an arena's still scenery once and shows the picture from then on (owner, 25/12/2026: phones ran hot and lagged; TD-423). A floor and walls are up to
 * 300,000 triangles that never change, and a phone drew all of them again sixty times a second. They are painted in squares the first time the camera comes
 * near, so a big arena takes no more memory than is seen of it.
 */
export class PaintedScenery {
  private readonly layers: Layer[];
  private pxPerM = 0;
  /** Smoothed, and copied from: only one is ever needed. */
  private canvas: RenderTexture | null = null;

  constructor(runs: readonly StillRun[]) {
    this.layers = runs.map((run) => {
      const index = run.parent.getChildIndex(run.nodes[0]!);
      const stage = new Container();
      const place = new Container();
      place.setFromMatrix(run.toWorld);
      place.addChild(...run.nodes);
      stage.addChild(place);
      const shown = new Container();
      shown.label = 'painted-scenery';
      shown.setFromMatrix(run.toWorld.clone().invert());
      run.parent.addChildAt(shown, index);
      const b = stage.getLocalBounds();
      return {
        run,
        stage,
        shown,
        bounds: { minX: b.minX, minY: b.minY, maxX: b.maxX, maxY: b.maxY },
        tiles: new Map(),
      };
    });
  }

  /** Before each frame: have ready what the camera sees (`view`, screen metres) at `pxPerM` real pixels a metre. */
  paint(renderer: Renderer, view: ViewRect, pxPerM: number): void {
    const wanted = Math.min(pxPerM, MAX_PX_PER_M);
    if (wanted > this.pxPerM * 1.1) {
      this.wipe();
      this.pxPerM = Math.min(MAX_PX_PER_M, wanted * SPARE);
    }
    const side = (TILE_PX - LAP_PX * 2) / this.pxPerM;
    let ahead = 1;
    for (const layer of this.layers) {
      for (const tile of layer.tiles.values()) {
        const { x, y } = tile.position;
        tile.renderable = x < view.maxX && x + side > view.minX && y < view.maxY && y + side > view.minY;
      }
      const { bounds: b, tiles } = layer;
      const from = (low: number, start: number) => Math.max(0, Math.floor((low - start) / side));
      // One square beyond the edge of the screen is painted ahead each frame, so that running there does not have to wait for it.
      for (const near of [0, side * 0.5]) {
        for (let i = from(view.minX - near, b.minX); b.minX + i * side < Math.min(b.maxX, view.maxX + near); i++)
          for (let j = from(view.minY - near, b.minY); b.minY + j * side < Math.min(b.maxY, view.maxY + near); j++) {
            const key = `${i},${j}`;
            if (tiles.has(key) || (near > 0 && ahead-- <= 0)) continue;
            const tile = this.square(renderer, layer.stage, b.minX + i * side, b.minY + j * side);
            tiles.set(key, tile);
            layer.shown.addChild(tile);
          }
      }
    }
    if (ahead === 1 && this.canvas) {
      this.canvas.destroy(true);
      this.canvas = null;
    }
  }

  private square(renderer: Renderer, stage: Container, x: number, y: number): Sprite {
    const k = this.pxPerM;
    const size = { width: TILE_PX, height: TILE_PX };
    this.canvas ??= RenderTexture.create({ ...size, antialias: true, resolution: 1 });
    renderer.render({
      container: stage,
      target: this.canvas,
      clear: true,
      clearColor: [0, 0, 0, 0],
      transform: new Matrix(k, 0, 0, k, LAP_PX - x * k, LAP_PX - y * k),
    });
    const texture = RenderTexture.create({ ...size, resolution: 1 });
    renderer.renderTarget.copyToTexture(this.canvas, texture, { x: 0, y: 0 }, size, { x: 0, y: 0 });
    const shown = TILE_PX - LAP_PX * 2;
    const tile = new Sprite(
      new Texture({ source: texture.source, frame: new Rectangle(LAP_PX, LAP_PX, shown, shown) }),
    );
    tile.position.set(x, y);
    tile.scale.set(1 / k);
    return tile;
  }

  /** Nothing painted can be relied on any more (the graphics memory was lost): paint it again as it is seen. */
  forget(): void {
    this.wipe();
    this.canvas?.destroy(true);
    this.canvas = null;
  }

  private wipe(): void {
    for (const { tiles } of this.layers) {
      for (const t of tiles.values()) t.destroy({ texture: true, textureSource: true });
      tiles.clear();
    }
  }

  /** Put the scenery itself back. */
  release(): void {
    this.forget();
    for (const { run, stage, shown } of this.layers) {
      const at = run.parent.getChildIndex(shown);
      run.nodes.forEach((n, i) => {
        run.parent.addChildAt(n, at + i);
      });
      shown.destroy();
      stage.destroy({ children: true });
    }
    this.layers.length = 0;
  }

  /** The arena is gone, and what was shown with it. */
  destroy(): void {
    this.forget();
    for (const { stage } of this.layers) stage.destroy({ children: true });
    this.layers.length = 0;
  }
}
