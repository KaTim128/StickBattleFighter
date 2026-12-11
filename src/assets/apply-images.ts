import { IMAGES_CHANGED, images, pictureFor } from './image-store';

/**
 * Puts the administrator's pictures on the screens (owner, 09/12/2026). A picture slot is any element with `data-image-slot` (the slot id) and
 * `data-builtin` (its built-in picture, or empty): `refreshImages` gives it the custom picture when one is on show and the built-in one
 * otherwise. It runs when the pictures are loaded and again after every upload, restore or delete, so open screens change at once. Only the
 * background picture of the element changes, so every layout and responsive rule of the screens stays as it was.
 */
export function refreshImages(root: ParentNode = document): void {
  const store = images();
  for (const node of root.querySelectorAll<HTMLElement>('[data-image-slot]')) {
    const url = pictureFor(node.dataset.imageSlot ?? '', node.dataset.builtin);
    node.style.backgroundImage = url ? `url("${url}")` : '';
  }
  // The loading and splash screens use a CSS variable (their picture is set in the style sheet).
  const bg = store.url('menu-background');
  if (bg) document.documentElement.style.setProperty('--menu-bg-image', `url("${bg}")`);
  else document.documentElement.style.removeProperty('--menu-bg-image');
}

/** Load the saved pictures and keep the screens in step with them. Call once at start-up. */
export async function startImages(): Promise<void> {
  window.addEventListener(IMAGES_CHANGED, () => refreshImages());
  try {
    await images().load();
  } catch {
    // A blocked or broken store just means the built-in pictures.
  }
  refreshImages();
}

/** Mark an element as a picture slot and draw it. */
export function bindImage(node: HTMLElement, slot: string, builtIn: string): void {
  node.dataset.imageSlot = slot;
  node.dataset.builtin = builtIn;
  refreshImages(node.parentElement ?? document);
}
