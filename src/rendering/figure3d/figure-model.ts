import { Buffer, BufferUsage, Geometry } from 'pixi.js';
import type { BoneLengths } from '../../animation/skeleton';
import { thinned } from './thin-body';

/** Bytes per vertex: place (4 × int16), direction (4 × int8), colour (4 × uint8), material (4 × uint8), bones (4 × uint8). See `scripts/models/solid.mjs`. */
export const VERTEX_BYTES = 24;
export const MODEL_VERSION = 1;

interface ModelHeader {
  readonly version: number;
  readonly bones: readonly string[];
  readonly vertices: number;
  /** Triangle corners in each part: outlined solids, trims without an outline, flames. */
  readonly solid: number;
  /** The corners at the end of `solid` that are the near fist and, after it, the far one. */
  readonly near: number;
  readonly far: number;
  readonly trim: number;
  readonly flame: number;
  readonly wide: boolean;
  /** The bones the body was modelled with. */
  readonly rest: BoneLengths;
  /** How large its hands are, for a body whose fingers have bones. */
  readonly hand?: number;
  /** The file of held things (`props`): where each one's triangles start, then how many corners are outline only, solids, and drawn without an outline. */
  readonly items?: Readonly<Record<string, readonly [number, number, number, number]>>;
}

/** Where a body's triangles are in its index list, and how many corners each part has. */
export interface FigureParts extends Pick<ModelHeader, 'solid' | 'near' | 'far' | 'trim' | 'flame' | 'items'> {
  readonly at: number;
}

export interface FigureModel extends ModelHeader {
  readonly geometry: Geometry;
  /** Every triangle that was modelled. */
  readonly full: FigureParts;
  /** The same body in far fewer triangles: for phones, where a figure is a few hundred pixels tall. */
  readonly thin: FigureParts;
  /** Only its outline on the floor. */
  readonly cast: Pick<FigureParts, 'at' | 'solid'>;
}

/** Split a baked file into its header, vertices and triangles; throws on anything that is not one. */
export function readModelFile(file: ArrayBuffer): {
  header: ModelHeader;
  vertices: Uint8Array;
  index: Uint16Array | Uint32Array;
} {
  const size = file.byteLength >= 4 ? new DataView(file).getUint32(0, true) : 0;
  if (size === 0 || size > file.byteLength - 4) throw new Error('not a model file');
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as ModelHeader;
  if (header.version !== MODEL_VERSION) throw new Error(`model version ${header.version}, expected ${MODEL_VERSION}`);
  const at = 4 + size;
  const vertices = new Uint8Array(file, at, header.vertices * VERTEX_BYTES);
  const corners = header.solid + header.trim + header.flame;
  const from = at + vertices.byteLength;
  const index = header.wide ? new Uint32Array(file, from, corners) : new Uint16Array(file, from, corners);
  return { header, vertices, index };
}

/** How a body's vertices are laid out for the figures' shader. */
export function figureGeometry(
  buffer: Buffer,
  indexBuffer: Geometry['indexBuffer'] | Uint16Array | Uint32Array,
): Geometry {
  const at = (format: 'snorm16x4' | 'snorm8x4' | 'unorm8x4', offset: number) => ({
    buffer,
    format,
    stride: VERTEX_BYTES,
    offset,
  });
  return new Geometry({
    attributes: {
      aPlace: at('snorm16x4', 0),
      aNormal: at('snorm8x4', 8),
      aColour: at('unorm8x4', 12),
      aMaterial: at('unorm8x4', 16),
      aBones: at('unorm8x4', 20),
    },
    indexBuffer,
  });
}

export function parseModel(file: ArrayBuffer): FigureModel {
  const { header, vertices, index } = readModelFile(file);
  const light = thinned(vertices, index, header);
  const buffer = new Buffer({ data: vertices, usage: BufferUsage.VERTEX, label: 'figure3d' });
  const geometry = figureGeometry(buffer, light.index);
  return { ...header, geometry, full: { ...header, at: 0 }, thin: light.parts, cast: light.cast };
}

/** Fetches one body, or gives null when there is none for that style. Set by the game page; without it (tests, the server) every figure stays 2D. */
type Fetcher = (style: string) => Promise<FigureModel | null>;
let fetcher: Fetcher | null = null;
export const setFigureFetcher = (f: Fetcher | null): void => {
  fetcher = f;
};

/** Asked-for bodies by style: loaded, on the way, or null when there is none. */
const models = new Map<string, FigureModel | null | Promise<void>>();

/**
 * The body for a body style (`effects.body`; a plain one has the style `solid`), or null while it is not here: the figure is then drawn the 2D way.
 * Asking for it is what starts its download, so a page only fetches the fighters it draws.
 */
export function figureModel(style: string): FigureModel | null {
  const at = models.get(style);
  if (at === undefined && fetcher)
    models.set(
      style,
      fetcher(style).then((model) => {
        models.set(style, model);
      }),
    );
  return at === undefined || at instanceof Promise ? null : at;
}

/** Ask for these bodies and wait until each has arrived or failed (and for any others already on the way). */
export async function figuresReady(styles: readonly string[] = []): Promise<void> {
  for (const s of styles) figureModel(s);
  await Promise.all([...models.values()].filter((m) => m instanceof Promise));
}
