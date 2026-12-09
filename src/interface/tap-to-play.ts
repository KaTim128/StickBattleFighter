import titleArt from '../../assets/ui/title-menu.webp?url';
import { images } from '../assets/image-store';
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
  splash.dataset.imageSlot = 'menu-background';
  splash.dataset.builtin = titleArt;
  splash.style.backgroundImage = `url(${images().url('menu-background') ?? titleArt})`;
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
