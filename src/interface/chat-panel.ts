import { CHAT_MAX_LENGTH, type ChatLine } from '../online/protocol';
import { fieldKeypad } from './field-keypad';

/**
 * In-room text chat (owner, 03/12/2026): one small button at the top left, a red number on it for messages not read yet, and a panel with the
 * conversation and a text box. The box uses the game's own keypad on touch screens (it is an ordinary text field, so the field keypad opens for it); clicking
 * the button again closes the panel and the keypad together. Used by the multiplayer lobby and by the fight page. Messages are shown as plain text only.
 */
export interface ChatPanelOptions {
  /** Send one message to the room. */
  send(text: string): void;
  /** The room code, so each room remembers what has been read (a reload or a trip to the fight and back keeps the count right). */
  roomCode(): string;
}

const SEEN_KEY = 'stickman-arena.chat-seen.';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class ChatPanel {
  private readonly button: HTMLButtonElement;
  private readonly badge: HTMLSpanElement;
  private readonly panel: HTMLDivElement;
  private readonly list: HTMLDivElement;
  private readonly input: HTMLInputElement;
  private lines: ChatLine[] = [];
  private open = false;
  private unread = 0;
  private layoutTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    parent: HTMLElement,
    private readonly o: ChatPanelOptions,
  ) {
    this.button = el('button', 'chat-btn');
    this.button.type = 'button';
    this.button.setAttribute('aria-label', 'Chat');
    this.button.append(el('span', 'chat-icon', '💬'));
    this.badge = el('span', 'chat-badge');
    this.badge.hidden = true;
    this.button.append(this.badge);
    this.button.addEventListener('click', () => this.toggle());

    this.panel = el('div', 'chat-panel');
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', 'Chat');
    this.list = el('div', 'chat-list');
    this.list.setAttribute('role', 'log');
    this.list.setAttribute('aria-live', 'polite');
    const row = el('div', 'chat-row');
    this.input = el('input', 'chat-input');
    this.input.type = 'text';
    this.input.maxLength = CHAT_MAX_LENGTH;
    this.input.placeholder = 'Message';
    this.input.setAttribute('aria-label', 'Message');
    this.input.autocomplete = 'off';
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.submit();
      e.stopPropagation(); // typing here must never move the fighter
    });
    this.input.addEventListener('keyup', (e) => e.stopPropagation());
    const send = el('button', 'chat-send', 'Send');
    send.type = 'button';
    send.addEventListener('click', () => this.submit());
    row.append(this.input, send);
    this.panel.append(this.list, row);
    // Touches here are chat's, never the fight's controls underneath.
    for (const e of ['pointerdown', 'touchstart'] as const) {
      this.panel.addEventListener(e, (ev) => ev.stopPropagation());
      this.button.addEventListener(e, (ev) => ev.stopPropagation());
    }
    parent.append(this.button, this.panel);
  }

  /** The recent messages when this player joined or came back (replaces what is shown). */
  setLog(lines: readonly ChatLine[]): void {
    this.lines = [...lines];
    const seen = this.seen();
    this.unread = this.open ? 0 : this.lines.filter((l) => !l.mine && l.n > seen).length;
    this.render();
  }

  addLine(line: ChatLine): void {
    if (this.lines.some((l) => l.n === line.n)) return;
    this.lines.push(line);
    if (!this.open && !line.mine) this.unread++;
    if (this.open) this.markSeen();
    this.render();
  }

  setVisible(visible: boolean): void {
    this.button.hidden = !visible;
    document.body.classList.toggle('has-chat', visible);
    if (!visible) this.close();
  }

  destroy(): void {
    this.close();
    this.button.remove();
    document.body.classList.remove('has-chat');
    this.panel.remove();
  }

  private toggle(): void {
    if (this.open) this.close();
    else this.show();
  }

  private show(): void {
    this.open = true;
    this.panel.hidden = false;
    this.unread = 0;
    this.markSeen();
    this.render();
    this.layout();
    this.layoutTimer = setInterval(() => this.layout(), 100);
  }

  /** Keeps the chat display clear of the keypad: with the keypad open the display shrinks to fit above its top edge, never under it. */
  private layout(): void {
    const kp = document.querySelector<HTMLElement>('.fk-root:not([hidden]) .fk-panel');
    this.panel.classList.toggle('kp', !!kp);
    if (!kp) {
      this.list.style.maxHeight = '';
      return;
    }
    const room = kp.getBoundingClientRect().top - this.panel.getBoundingClientRect().top - 24; // padding, border and a gap
    this.list.style.maxHeight = `${Math.max(20, Math.floor(room))}px`;
    this.list.scrollTop = this.list.scrollHeight;
  }

  /** Closes the panel and the keypad together. */
  private close(): void {
    if (!this.open && this.panel.hidden) return;
    this.open = false;
    this.panel.hidden = true;
    if (this.layoutTimer) clearInterval(this.layoutTimer);
    this.layoutTimer = null;
    this.panel.classList.remove('kp');
    this.list.style.maxHeight = '';
    this.input.blur();
    fieldKeypad().close();
  }

  private submit(): void {
    const text = this.input.value.replace(/\s+/g, ' ').trim();
    if (!text) return;
    this.o.send(text);
    this.input.value = '';
    this.input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private seen(): number {
    try {
      return Number(localStorage.getItem(SEEN_KEY + this.o.roomCode())) || 0;
    } catch {
      return 0;
    }
  }

  private markSeen(): void {
    try {
      const last = this.lines.at(-1)?.n ?? 0;
      if (last > this.seen()) localStorage.setItem(SEEN_KEY + this.o.roomCode(), String(last));
    } catch {
      // Not remembered: the count simply starts again next time.
    }
  }

  private render(): void {
    this.badge.hidden = this.unread === 0;
    this.badge.textContent = this.unread > 99 ? '99+' : String(this.unread);
    this.button.setAttribute('aria-label', this.unread > 0 ? `Chat, ${this.unread} new` : 'Chat');
    if (this.panel.hidden) return;
    this.list.replaceChildren();
    if (this.lines.length === 0) this.list.append(el('p', 'chat-empty', 'No messages yet.'));
    for (const l of this.lines) {
      const row = el('div', `chat-msg${l.mine ? ' mine' : ''}`);
      row.append(el('b', 'chat-name', l.mine ? 'You' : l.name), el('span', 'chat-text', l.text));
      this.list.append(row);
    }
    this.list.scrollTop = this.list.scrollHeight;
  }
}
