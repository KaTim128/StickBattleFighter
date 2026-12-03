import { cleanEntries, type LoreEntries } from './lore-store';

/**
 * The published lore as one document (`src/data/lore/published.json`), for Public Save of lore (owner request 03/12/2026: lore updates GitHub straight from the
 * Admin Console). Pure, so the browser and the Worker publish service share it. Whatever arrives is cleaned first: only well-formed keys and bounded text survive.
 */
export const LORE_PATH = 'src/data/lore/published.json';
export const MAX_LORE_ENTRIES = 1000;

export interface LoreDoc {
  readonly version: 1;
  readonly entries: LoreEntries;
}

export const emptyLore = (): LoreDoc => ({ version: 1, entries: {} });

export function cleanLore(raw: unknown): LoreDoc {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyLore();
  return { version: 1, entries: cleanEntries((raw as Record<string, unknown>).entries) };
}

export function parseLore(text: string): LoreDoc {
  try {
    return cleanLore(JSON.parse(text));
  } catch {
    return emptyLore();
  }
}

/** The exact file content: keys sorted, so the same lore always gives the same text. */
export function serializeLore(doc: LoreDoc): string {
  const entries = Object.fromEntries(
    Object.entries(cleanLore(doc).entries).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  return `${JSON.stringify({ version: 1, entries }, null, 2)}\n`;
}

export function checkLore(doc: LoreDoc): string[] {
  const n = Object.keys(doc.entries).length;
  return n > MAX_LORE_ENTRIES ? [`Too many lore entries (${n}; at most ${MAX_LORE_ENTRIES}).`] : [];
}
