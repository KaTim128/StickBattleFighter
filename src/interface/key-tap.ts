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
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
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
    // Each tap redraws the keypad, so this key is soon replaced by a new one: the release is heard on the window, and the repeat carries on
    // (one character at a time) until the finger lifts (owner, 13/12/2026: holding backspace deletes letter by letter).
    const again = (): void => {
      onTap();
      timer = setTimeout(again, REPEAT_EVERY_MS);
    };
    stop();
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    timer = setTimeout(again, REPEAT_DELAY_MS);
  });
  for (const end of ['pointerup', 'pointercancel'] as const) b.addEventListener(end, stop);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    // A pointer click (detail 1 or more) was already handled on pointerdown.
    if (e.detail === 0) onTap();
  });
}

/** How long after a keypad closes on a finger's touch its trailing `click` may still arrive, ms. */
const TAP_THROUGH_MS = 800;

/**
 * Stop a keypad that closes on pointerdown (Done, Confirm, a tap outside) from passing the same touch's `click` to whatever lies under it (plan 1D,
 * 05/12/2026). A phone fires that click when the finger lifts and hit-tests it then, when the keypad is already gone. In the admin fighter settings, Done
 * sat over "Reset to public", which threw the edits away and closed the panel; on other screens the same touch reached PLAY or Resume tournament. The click
 * after such a close is swallowed; a new touch, or a click from a key (detail 0), is never touched.
 */
export function guardTapThrough(root: HTMLElement): void {
  let openAtDown = false;
  root.addEventListener(
    'pointerdown',
    () => {
      openAtDown = !root.hidden;
    },
    true,
  );
  // Bubble phase on window: runs after the keypad's own handlers have acted on this pointerdown.
  window.addEventListener('pointerdown', () => {
    const closedNow = openAtDown && (root.hidden || !root.isConnected);
    openAtDown = false;
    if (closedNow) swallowNextClick();
  });
}

function swallowNextClick(): void {
  const end = (): void => {
    clearTimeout(timer);
    window.removeEventListener('click', swallow, true);
    window.removeEventListener('pointerdown', end, true);
  };
  const swallow = (e: MouseEvent): void => {
    if (e.detail === 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    end();
  };
  const timer = setTimeout(end, TAP_THROUGH_MS);
  window.addEventListener('click', swallow, true);
  window.addEventListener('pointerdown', end, true);
}
