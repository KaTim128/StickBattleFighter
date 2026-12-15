import { checkImageFile, IMAGE_LIMITS } from './image-store';

/**
 * Pasting a picture into the admin (owner, 15/12/2026): a copied image can be pasted into any picture field, in addition to the Upload button. Both ways end in the
 * same `File`, so the pasted picture goes through exactly the same checks (type, size) and the same save as an uploaded one.
 */

const EXTENSION: Readonly<Record<string, string>> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export interface PastedPicture {
  readonly file: File | null;
  /** In plain words, why nothing could be used (null when a picture was found, or when the clipboard simply held no picture). */
  readonly problem: string | null;
}

/** Give a clipboard blob (usually called "image.png" or nameless) a proper name so it is stored and shown like an upload. */
export function namePasted(blob: Blob, now = Date.now()): File {
  const ext = EXTENSION[blob.type] ?? 'png';
  return new File([blob], `pasted-${now}.${ext}`, { type: blob.type });
}

/** The first usable picture among the clipboard's files, or why none could be used. Pure: tests feed it plain files. */
export function pickPastedPicture(files: readonly (Blob | File)[], now = Date.now()): PastedPicture {
  const images = files.filter((f) => f.type.startsWith('image/'));
  if (images.length === 0) return { file: null, problem: null };
  const usable = images.find((f) => IMAGE_LIMITS.types.includes(f.type));
  if (!usable) return { file: null, problem: 'Use a PNG, JPEG or WebP picture.' };
  const file = namePasted(usable, now);
  const problem = checkImageFile(file);
  return problem ? { file: null, problem } : { file, problem: null };
}

/** Pictures on a paste event (Ctrl+V or the long-press menu on a phone). */
export function filesFromPasteEvent(e: ClipboardEvent): Blob[] {
  const out: Blob[] = [];
  for (const item of Array.from(e.clipboardData?.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) out.push(f);
    }
  }
  return out;
}

/** Pictures read straight from the clipboard (the Paste button); empty when the browser does not allow it. */
export async function filesFromClipboard(): Promise<{ files: Blob[]; blocked: boolean }> {
  if (!navigator.clipboard?.read) return { files: [], blocked: true };
  try {
    const files: Blob[] = [];
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) files.push(await item.getType(type));
    }
    return { files, blocked: false };
  } catch {
    return { files: [], blocked: true };
  }
}

const NONE = 'There is no picture on the clipboard. Copy a picture first, then paste.';
const BLOCKED =
  'This browser would not let the page read the clipboard. Click the box and press Ctrl+V (or long-press and Paste) instead.';

export interface PasteHooks {
  readonly onPicture: (file: File) => void;
  readonly onProblem: (message: string) => void;
}

/** Take pictures pasted while `zone` has focus (it is made focusable). A paste with no picture in it is left alone, so text fields keep working. */
export function listenForPastedPicture(zone: HTMLElement, hooks: PasteHooks): void {
  if (!zone.hasAttribute('tabindex')) zone.tabIndex = 0;
  zone.addEventListener('paste', (e) => {
    const got = pickPastedPicture(filesFromPasteEvent(e));
    if (got.file) {
      e.preventDefault();
      hooks.onPicture(got.file);
    } else if (got.problem) {
      e.preventDefault();
      hooks.onProblem(got.problem);
    }
  });
}

/** The "Paste picture" button: reads the clipboard on click. */
export function pasteButton(hooks: PasteHooks, className: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = 'Paste picture';
  b.dataset.action = 'paste-picture';
  b.addEventListener('click', () => {
    void filesFromClipboard().then(({ files, blocked }) => {
      if (blocked) return hooks.onProblem(BLOCKED);
      const got = pickPastedPicture(files);
      if (got.file) hooks.onPicture(got.file);
      else hooks.onProblem(got.problem ?? NONE);
    });
  });
  return b;
}
