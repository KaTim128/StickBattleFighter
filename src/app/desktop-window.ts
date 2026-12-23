/**
 * Windowed desktop play (owner, 23/12/2026). The game runs in the shell's frame (`shell.ts`); when fullscreen is off the frame is laid out at the size a
 * fullscreen game would have (the screen) and scaled as one picture into the window, so layout, HUD, menus and touch points keep their proportions.
 */
export interface WindowFit {
  readonly scale: number;
  readonly left: number;
  readonly top: number;
}

/** Fit a design-sized picture into a window, centred, keeping its shape. */
export function fitWindow(designW: number, designH: number, winW: number, winH: number): WindowFit {
  const scale = Math.min(winW / designW, winH / designH);
  return { scale, left: (winW - designW * scale) / 2, top: (winH - designH * scale) / 2 };
}

/** Set on the frame by the game page; read by the shell on every resize. */
export const SCALED_FLAG = 'scaled';

export function layoutFrame(frame: HTMLIFrameElement, win: Window): void {
  const s = frame.style;
  if (!frame.dataset[SCALED_FLAG]) {
    Object.assign(s, { left: '0', top: '0', width: '100%', height: '100%', transform: '', transformOrigin: '' });
    return;
  }
  const { width, height } = win.screen;
  const fit = fitWindow(width, height, win.innerWidth, win.innerHeight);
  Object.assign(s, {
    left: `${fit.left}px`,
    top: `${fit.top}px`,
    width: `${width}px`,
    height: `${height}px`,
    transform: `scale(${fit.scale})`,
    transformOrigin: '0 0',
  });
}

/** Called by the game page once its settings are known. A page that is not inside the shell has nothing to scale. */
export function setWindowed(windowed: boolean, win: Window = window): void {
  if (win.parent === win) return;
  let frame: HTMLIFrameElement | null;
  try {
    frame = win.parent.document.getElementById('game-frame') as HTMLIFrameElement | null;
  } catch {
    return; // framed by another origin: leave it alone
  }
  if (!frame) return;
  if (windowed) frame.dataset[SCALED_FLAG] = '1';
  else delete frame.dataset[SCALED_FLAG];
  win.parent.dispatchEvent(new (win.parent as Window & typeof globalThis).Event('resize'));
}
