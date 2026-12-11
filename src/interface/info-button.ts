/**
 * The small "i" button beside a setting or section (owner, 13/12/2026): a click opens a short plain-language note, another click (or a click elsewhere) closes it.
 * One shared listener closes whatever is open, so notes never pile up.
 */
let wired = false;
let openPop: HTMLElement | null = null;
let openBtn: HTMLButtonElement | null = null;

function closeOpen(): void {
  if (openPop) openPop.hidden = true;
  openBtn?.setAttribute('aria-expanded', 'false');
  openPop = null;
  openBtn = null;
}

/** Put the note under its button (above when there is no room), kept inside the screen. */
function place(b: HTMLElement, pop: HTMLElement): void {
  const r = b.getBoundingClientRect();
  const w = Math.min(300, window.innerWidth - 24);
  pop.style.left = `${Math.max(12, Math.min(r.left - 8, window.innerWidth - w - 12))}px`;
  const below = r.bottom + 8;
  pop.style.top = `${below + pop.offsetHeight > window.innerHeight - 8 ? Math.max(8, r.top - pop.offsetHeight - 8) : below}px`;
}

export function infoButton(text: string, about: string): HTMLSpanElement {
  if (!wired && typeof document !== 'undefined') {
    wired = true;
    document.addEventListener('click', (e) => {
      if (openPop && !(e.target instanceof Node && openPop.parentElement?.contains(e.target))) closeOpen();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openPop) {
        e.stopPropagation();
        closeOpen();
      }
    });
  }
  const wrap = document.createElement('span');
  wrap.className = 'ui-info';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ui-info-btn';
  b.textContent = 'i';
  b.setAttribute('aria-label', `What is ${about}?`);
  b.setAttribute('aria-expanded', 'false');
  const pop = document.createElement('span');
  pop.className = 'ui-info-pop';
  pop.setAttribute('role', 'note');
  pop.hidden = true;
  pop.textContent = text;
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const was = openPop === pop;
    closeOpen();
    if (was) return;
    pop.hidden = false;
    place(b, pop);
    b.setAttribute('aria-expanded', 'true');
    openPop = pop;
    openBtn = b;
  });
  wrap.append(b, pop);
  return wrap;
}
