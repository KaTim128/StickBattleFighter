/**
 * Pictures fetched and decoded before a screen shows them, kept as the very elements that go on screen. Asking for the same address again is not enough: a few
 * seconds after loading, the browser forgets it has the picture and a new element starts out empty (owner, 25/12/2026: no fighter is ever blank).
 */
const held = new Map<string, HTMLImageElement[]>();
/** Handed out a moment ago and perhaps not in the page yet. */
const givenOut = new Set<HTMLImageElement>();

function load(url: string): HTMLImageElement {
  const img = new Image();
  img.src = url;
  held.set(url, [...(held.get(url) ?? []), img]);
  return img;
}

/** Fetch and decode pictures before they are needed; each one only once. */
export function preloadPictures(urls: readonly string[]): void {
  if (typeof Image === 'undefined') return;
  for (const url of urls) {
    if (held.has(url)) continue;
    void load(url)
      .decode?.()
      .catch(() => held.delete(url)); // a lost connection: asked for again next time
  }
}

/** An element showing `url`, already drawn when it was preloaded: one that no screen is using, or a new one when all are in use. */
export function pictureElement(url: string | undefined, className: string): HTMLImageElement {
  const spare = url && held.get(url)?.find((i) => !i.isConnected && !givenOut.has(i) && i.getAttribute('src') === url);
  const img = spare || (url && held.has(url) ? load(url) : new Image());
  if (spare) for (const a of [...spare.attributes]) if (a.name !== 'src') spare.removeAttribute(a.name);
  if (url && !img.hasAttribute('src')) img.src = url;
  img.className = className;
  img.alt = '';
  img.decoding = 'sync';
  givenOut.add(img);
  setTimeout(() => givenOut.delete(img), 0);
  return img;
}
