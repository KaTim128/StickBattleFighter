/**
 * A keypad key that acts the instant a finger lands (owner, 03/12/2026: the keypad felt slow to register). A `click` waits for the finger to lift, and a quick
 * tap that slides a hair off the key never sends one. Holding a key that repeats (backspace) keeps firing. A `click` with no pointer behind it (Enter or Space
 * on a focused key, or a screen reader) still works, so the keys stay usable without a touch screen.
 */
const REPEAT_DELAY_MS = 380;
const REPEAT_EVERY_MS = 70;

export function onKeyTap(b: HTMLElement, onTap: () => void, repeat = false): void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  b.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; // only the main button or a touch
    e.preventDefault(); // keeps focus off the key and the text selection still
    try {
      b.setPointerCapture(e.pointerId);
    } catch {
      // Not every pointer can be captured: the tap still fires.
    }
    onTap();
    if (!repeat) return;
    const again = (): void => {
      if (!b.isConnected) return; // the keys were redrawn: the finger's release can no longer reach this key
      onTap();
      timer = setTimeout(again, REPEAT_EVERY_MS);
    };
    stop();
    timer = setTimeout(again, REPEAT_DELAY_MS);
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(end, stop);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    // A pointer click (detail 1 or more) was already handled on pointerdown.
    if (e.detail === 0) onTap();
  });
}
