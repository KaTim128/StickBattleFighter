/**
 * Copy and paste for the in-game keypads (owner, 03/12/2026: "the keypad should allow players to copy and paste as well"). The phone keyboard is never
 * used, so the keypads read and write the clipboard themselves. Both calls need a tap (the keypad buttons are one) and a secure page; when the browser
 * refuses, the keypad says so instead of failing silently.
 */
export type ClipResult<T> = { ok: true; value: T } | { ok: false; error: string };

export async function readClipboard(): Promise<ClipResult<string>> {
  try {
    if (!navigator.clipboard?.readText) return { ok: false, error: 'Paste is not available in this browser.' };
    return { ok: true, value: await navigator.clipboard.readText() };
  } catch {
    return { ok: false, error: 'Paste was blocked: allow clipboard access for this page.' };
  }
}

export async function writeClipboard(text: string): Promise<ClipResult<null>> {
  try {
    if (!navigator.clipboard?.writeText) return { ok: false, error: 'Copy is not available in this browser.' };
    await navigator.clipboard.writeText(text);
    return { ok: true, value: null };
  } catch {
    return { ok: false, error: 'Copy was blocked by the browser.' };
  }
}

/** Text from the clipboard made fit for a single-line box: line breaks and tabs become spaces, other control characters go. */
export const singleLine = (text: string): string =>
  text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\p{Cc}/gu, '')
    .trim();

/** Text for a text area: line breaks are kept as "\n"; other control characters go. */
export const multiLine = (text: string): string =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/(?![\n])\p{Cc}/gu, '')
    .trim();
