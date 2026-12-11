/**
 * The game's own dialogs (owner, 13/12/2026: no browser alert, confirm or prompt may reach a player; the browser draws them as "<site> says", outside the game's look).
 * `gameConfirm`, `gameAlert` and `gamePrompt` replace `window.confirm`, `alert` and `prompt`: one dark panel in the shared UI tokens, with `.ui-btn` buttons, over a
 * dimmed backdrop. Enter accepts, Escape (or a tap outside) cancels. Several can be asked in a row; they queue and show one at a time. Nothing here touches the fight.
 */
export interface DialogOptions {
  /** A short heading; defaults to nothing. */
  readonly title?: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  /** The action cannot be undone: the confirm button is red and the safe button has focus. */
  readonly danger?: boolean;
}

interface Pending {
  readonly kind: 'confirm' | 'alert' | 'prompt';
  readonly message: string;
  readonly initial: string;
  readonly opts: DialogOptions;
  readonly done: (value: boolean | string | null) => void;
}

const queue: Pending[] = [];
let showing: HTMLElement | null = null;

function button(label: string, cls: string, onTap: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `ui-btn ${cls}`;
  b.textContent = label;
  b.addEventListener('click', onTap);
  return b;
}

function next(): void {
  if (showing || queue.length === 0) return;
  const p = queue.shift()!;
  const backdrop = document.createElement('div');
  backdrop.className = 'gd-backdrop';
  backdrop.dataset.dialog = p.kind;
  const panel = document.createElement('div');
  panel.className = `gd-panel${p.opts.danger ? ' gd-danger' : ''}`;
  panel.setAttribute('role', p.kind === 'alert' ? 'alertdialog' : 'dialog');
  panel.setAttribute('aria-modal', 'true');
  if (p.opts.title) {
    const h = document.createElement('h2');
    h.className = 'gd-title';
    h.textContent = p.opts.title;
    panel.append(h);
  }
  const text = document.createElement('p');
  text.className = 'gd-message';
  text.textContent = p.message;
  panel.append(text);
  let input: HTMLInputElement | null = null;
  if (p.kind === 'prompt') {
    input = document.createElement('input');
    input.className = 'gd-input';
    input.type = 'text';
    input.value = p.initial;
    input.autocomplete = 'off';
    panel.append(input);
  }
  const finish = (value: boolean | string | null): void => {
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    showing = null;
    p.done(value);
    next();
  };
  const accept = (): void => finish(p.kind === 'prompt' ? (input?.value ?? '') : true);
  const cancel = (): void => finish(p.kind === 'prompt' ? null : p.kind === 'alert');
  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    } else if (e.key === 'Enter' && (p.kind !== 'confirm' || !p.opts.danger)) {
      e.preventDefault();
      e.stopPropagation();
      accept();
    }
  }
  const row = document.createElement('div');
  row.className = 'gd-actions';
  const no = p.kind === 'alert' ? null : button(p.opts.cancelLabel ?? 'Cancel', 'ui-btn--secondary gd-cancel', cancel);
  const yes = button(
    p.opts.confirmLabel ?? (p.kind === 'alert' ? 'OK' : p.kind === 'prompt' ? 'Save' : 'Yes'),
    `${p.opts.danger ? 'ui-btn--danger' : 'ui-btn--primary'} gd-ok`,
    accept,
  );
  if (no) row.append(no);
  row.append(yes);
  panel.append(row);
  backdrop.append(panel);
  backdrop.addEventListener('pointerdown', (e) => {
    if (e.target === backdrop && p.kind !== 'alert') cancel();
  });
  document.addEventListener('keydown', onKey, true);
  document.body.append(backdrop);
  showing = backdrop;
  // A dangerous question starts on the safe answer, so a stray Enter or tap cannot confirm it.
  (input ?? (p.opts.danger && no ? no : yes)).focus();
  input?.select();
}

function ask(p: Omit<Pending, 'done'>): Promise<boolean | string | null> {
  return new Promise((done) => {
    queue.push({ ...p, done });
    next();
  });
}

/** True when the player confirms, false when they cancel. */
export async function gameConfirm(message: string, opts: DialogOptions = {}): Promise<boolean> {
  return (await ask({ kind: 'confirm', message, initial: '', opts })) === true;
}

/** A notice with one OK button. */
export async function gameAlert(message: string, opts: DialogOptions = {}): Promise<void> {
  await ask({ kind: 'alert', message, initial: '', opts });
}

/** The typed text, or null when cancelled. */
export async function gamePrompt(message: string, initial = '', opts: DialogOptions = {}): Promise<string | null> {
  const v = await ask({ kind: 'prompt', message, initial, opts });
  return typeof v === 'string' ? v : null;
}
