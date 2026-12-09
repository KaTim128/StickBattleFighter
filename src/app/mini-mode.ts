import type { Application, Container } from 'pixi.js';
import { GameLoop } from '../core/game-loop';
import { PlayerIntents } from '../input/intents';
import { attachKeyboard, attachMouse, DesktopInput } from '../input/keyboard';
import { browserStorage, SettingsState } from '../input/settings-store';
import { attachTouchControls } from '../input/touch-controls';
import { keepFullscreen } from '../interface/main-menu';
import { SettingsPanel } from '../interface/settings-panel';
import { createRenderSurface } from '../rendering/renderer';

/**
 * The page frame the small fun modes share (Parkour, Zombie Survival; plan Phases 8 and 9): renderer, fixed-step loop, keyboard, mouse and touch input, the settings
 * panel (which pauses the game) and the way back to the main menu. A mode supplies only its rules and its drawing.
 */
export interface MiniFrame {
  readonly app: Application;
  readonly stage: Container;
  readonly intents: PlayerIntents;
  readonly params: URLSearchParams;
  /** Settings or a menu is open: the game is paused. */
  isPaused(): boolean;
  viewport(): { width: number; height: number };
  /** Go to the main menu (the page loads `?home`). */
  leaveToMenu(): void;
  /** Run the loop: `update` on the fixed step (not while paused), `draw` every frame. */
  start(update: (stepS: number) => void, draw: (dtS: number) => void): void;
}

export async function createMiniFrame(
  elements: { container: HTMLElement; status: HTMLElement },
  options: { bodyClass: string; background: number; ready: string },
): Promise<MiniFrame> {
  const { container, status } = elements;
  const params = new URLSearchParams(window.location.search);
  status.textContent = 'Loading…';
  document.body.classList.add('mini-mode', options.bodyClass);
  const app = await createRenderSurface(container, options.background);
  const intents = new PlayerIntents();
  const settings = new SettingsState(browserStorage());
  let paused = false;
  const desktop = new DesktopInput(intents, { paused: () => paused });
  attachKeyboard(window, desktop);
  attachMouse(container, desktop, intents);
  attachTouchControls(document.body, intents);
  if (navigator.webdriver !== true || params.has('fullscreen')) keepFullscreen();

  const leaveToMenu = (): void => {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    url.searchParams.set('home', '');
    window.location.assign(url.toString());
  };
  new SettingsPanel(
    document.body,
    settings,
    (open) => {
      paused = open;
    },
    { leave: leaveToMenu },
  );

  const frame: MiniFrame = {
    app,
    stage: app.stage,
    intents,
    params,
    isPaused: () => paused,
    viewport: () => ({ width: app.screen.width, height: app.screen.height }),
    leaveToMenu,
    start: (update, draw) => {
      let last: number | null = null;
      const loop = new GameLoop({
        update: (stepS) => {
          if (!paused) update(stepS);
        },
        render: () => {
          const now = performance.now();
          const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
          last = now;
          draw(dt);
          app.render();
        },
      });
      loop.start();
      status.dataset.state = 'ready';
      status.textContent = options.ready;
    },
  };
  return frame;
}
