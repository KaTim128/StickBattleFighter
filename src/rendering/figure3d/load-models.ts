import { isAnimal } from './cast-models';
import { parseModel, setFigureFetcher } from './figure-model';

/** Every baked body, by body style: `assets/models/<style>.bin`. */
const FILES = import.meta.glob<string>('../../../assets/models/*.bin', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** The files are packed (gzip); a server that already unpacked one is fine too. */
async function unpack(res: Response): Promise<ArrayBuffer> {
  const file = await res.arrayBuffer();
  const [a, b] = new Uint8Array(file, 0, 2);
  if (a !== 0x1f || b !== 0x8b) return file;
  return new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

const FILE_OF = new Map(
  Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.bin'.length), url]),
);

/** Let the page fetch the detailed bodies. One that fails to load is left out and its fighter is drawn the simple way, so a bad connection never stops a fight. */
export function enableFigureModels(): void {
  setFigureFetcher(async (style) => {
    const url = FILE_OF.get(style);
    if (!url) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseModel(await unpack(res), !isAnimal(style));
    } catch (e) {
      console.warn(`[models] ${style} stays simple: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  });
}
