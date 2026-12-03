import titleArt from '../../assets/ui/title-menu.webp?url';
import { enterFullscreen } from './main-menu';

/**
 * The phone start screen (owner, 03/12/2026: open the game on a phone and it takes the whole screen, no status bar or browser bar). A browser only grants
 * fullscreen from a tap, so a phone's first screen is the title art with one big TAP TO PLAY: that tap asks for fullscreen and landscape at once, then the
 * main menu is there. Never shown on a desktop, in an installed app (already full screen), or when the page is already full screen.
 */
export function needsTapToPlay(touchDevice: boolean): boolean {
  if (!touchDevice) return false;
  // Browser tests that play the page itself (no fullscreen shell) skip it, unless one asks for it on purpose.
  try {
    if (sessionStorage.getItem('stickman-arena.no-shell') && !sessionStorage.getItem('stickman-arena.tap-splash'))
      return false;
  } catch {
    /* no storage: show it */
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  const installed =
    nav.standalone === true ||
    matchMedia('(display-mode: fullscreen)').matches ||
    matchMedia('(display-mode: standalone)').matches;
  return !installed && document.fullscreenElement === null;
}

export function showTapToPlay(parent: HTMLElement = document.body): void {
  const splash = document.createElement('div');
  splash.className = 'tap-splash';
  splash.setAttribute('role', 'button');
  splash.tabIndex = 0;
  splash.setAttribute('aria-label', 'Tap to play in full screen');
  splash.style.backgroundImage = `url(${titleArt})`;
  const button = document.createElement('div');
  button.className = 'tap-splash-btn';
  button.textContent = 'TAP TO PLAY';
  const sub = document.createElement('div');
  sub.className = 'tap-splash-sub';
  sub.textContent = 'Full screen · landscape';
  splash.append(button, sub);
  let gone = false;
  const go = (e: Event): void => {
    e.stopPropagation();
    if (gone) return;
    gone = true;
    enterFullscreen(); // inside the tap itself: the only place a browser allows it
    splash.classList.add('leaving');
    window.setTimeout(() => splash.remove(), 350);
  };
  splash.addEventListener('pointerup', go);
  splash.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') go(e);
  });
  parent.append(splash);
}

/**
 * A fight that opens on a page where sound is still locked (the player has not tapped or pressed a key yet): a dimmed TAP TO START holds the
 * countdown until they do, so the first tap unlocks the sound and the voice and the battle music then start on time (owner, 03/12/2026).
 */
export function showTapToStart(onGo: () => void, parent: HTMLElement = document.body): void {
  const gate = document.createElement('div');
  gate.className = 'audio-gate';
  gate.setAttribute('role', 'button');
  gate.tabIndex = 0;
  gate.setAttribute('aria-label', 'Tap to start the fight');
  const button = document.createElement('div');
  button.className = 'tap-splash-btn';
  button.textContent = 'TAP TO START';
  gate.append(button);
  let gone = false;
  const go = (): void => {
    if (gone) return;
    gone = true;
    window.removeEventListener('keydown', onKey, true);
    gate.remove();
    onGo();
  };
  // The page's own first-input listener (on the window) unlocks and resumes the sound from this same tap or key.
  const onKey = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    window.setTimeout(go, 0);
  };
  gate.addEventListener('pointerdown', () => window.setTimeout(go, 0));
  window.addEventListener('keydown', onKey, true);
  parent.append(gate);
}
