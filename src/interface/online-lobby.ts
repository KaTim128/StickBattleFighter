import { nameKeypad } from './name-keypad';
import { OnlineClient, type OnlineFightInfo } from '../online/online-client';
import { ONLINE_ARENAS, type RoomView, isRoomCode } from '../online/protocol';

/**
 * The Online page (TD-188): make a private room or join one by code, then pick a fighter, choose the arena (host), ready up and start (host). Codes are typed
 * on the in-game keypad like names, so no phone keyboard opens. Battle synchronisation is the next slice: until then a started room only says so.
 */
export interface LobbyFighter {
  readonly id: string;
  readonly name: string;
}
export interface LobbyOptions {
  readonly fighters: readonly LobbyFighter[];
  playerName(): string | null;
  onBack(): void;
  /** Both players are in and the fight has begun: leave this page for the fight. */
  onFightStart(info: OnlineFightInfo): void;
}

const ARENA_NAMES: Readonly<Record<string, string>> = { colosseum: 'Colosseum', office: 'Office', house: 'The House' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function btn(label: string, cls: string, on: () => void): HTMLButtonElement {
  const b = el('button', `ui-btn ${cls}`, label);
  b.type = 'button';
  b.addEventListener('click', on);
  return b;
}

export class OnlineLobby {
  readonly root = el('section', 'ol-root');
  private readonly client: OnlineClient;
  private view: RoomView | null = null;
  private message = '';

  constructor(private readonly o: LobbyOptions) {
    this.client = new OnlineClient({
      room: (v) => {
        this.view = v;
        this.message = '';
        this.render();
      },
      error: (m) => {
        this.message = m;
        this.render();
      },
      start: (m) => {
        const seat = this.view?.you === 'p2' ? 1 : 0;
        const token = this.client.seatToken;
        if (!token) return;
        this.o.onFightStart({ code: this.view?.code ?? '', token, seat, name: this.name(), arena: m.arena, mine: m.seats[seat]?.fighter ?? '', theirs: m.seats[1 - seat]?.fighter ?? '' });
      },
      closed: (reason) => {
        this.view = null;
        this.message = reason === 'expired' ? 'The room closed.' : reason === 'host-left' ? 'The host left.' : 'Disconnected.';
        this.render();
      },
    });
    this.render();
  }

  dispose(): void {
    this.client.leave();
  }

  private name(): string {
    return this.o.playerName() ?? 'PLAYER';
  }

  private render(): void {
    this.root.replaceChildren();
    const h = el('h2', 'fe-h', 'ONLINE');
    this.root.append(h);
    if (!this.client.available) {
      this.root.append(el('p', 'fe-sub', 'Online play is not set up on this build yet.'), btn('Back', 'fe-back', () => this.o.onBack()));
      return;
    }
    this.root.append(this.view ? this.room(this.view) : this.entry());
    if (this.message) {
      const m = el('div', 'fe-name-error', this.message);
      m.setAttribute('role', 'alert');
      this.root.append(m);
    }
  }

  private entry(): HTMLElement {
    const box = el('div', 'ol-entry');
    box.append(
      el('p', 'fe-sub', 'Play a friend in a private 1 vs 1 room. One of you makes a room and shares the five-character code.'),
      btn('Create room', 'fe-go', () => void this.client.create(this.name())),
      btn('Join with code', 'fe-back', () =>
        nameKeypad().open({
          title: 'ROOM CODE',
          initial: '',
          onConfirm: (raw) => {
            const code = raw.trim().toUpperCase();
            if (!isRoomCode(code)) return { ok: false, error: 'A room code is five letters or numbers.' };
            this.client.join(code, this.name());
            return { ok: true, name: code };
          },
        }),
      ),
      btn('Back', 'fe-back', () => this.o.onBack()),
    );
    return box;
  }

  private room(v: RoomView): HTMLElement {
    const box = el('div', 'ol-room');
    const me = v.members.find((m) => m.id === v.you);
    const host = !!me?.host;
    box.append(el('div', 'ol-code', `ROOM ${v.code}`));
    const list = el('ul', 'ol-members');
    for (const m of v.members) {
      const f = this.o.fighters.find((x) => x.id === m.fighter);
      list.append(el('li', '', `${m.name}${m.host ? ' (host)' : ''} - ${f?.name ?? 'no fighter'} - ${m.connected ? (m.ready ? 'READY' : 'not ready') : 'reconnecting'}`));
    }
    if (v.members.length < 2) list.append(el('li', 'ol-wait', 'Waiting for a friend to join...'));
    box.append(list);

    if (v.phase === 'fight') {
      box.append(el('p', 'fe-sub', 'The fight is starting...'));
    } else {
      const pick = el('select', 'ol-select');
      pick.setAttribute('aria-label', 'Your fighter');
      pick.append(new Option('Choose your fighter', ''));
      for (const f of this.o.fighters) pick.append(new Option(f.name, f.id));
      pick.value = me?.fighter ?? '';
      pick.addEventListener('change', () => pick.value && this.client.send({ t: 'pick', fighter: pick.value }));
      const arena = el('select', 'ol-select');
      arena.setAttribute('aria-label', 'Arena');
      for (const a of ONLINE_ARENAS) arena.append(new Option(ARENA_NAMES[a] ?? a, a));
      arena.value = v.arena;
      arena.disabled = !host;
      arena.addEventListener('change', () => this.client.send({ t: 'arena', arena: arena.value as (typeof ONLINE_ARENAS)[number] }));
      const ready = btn(me?.ready ? 'Not ready' : 'Ready', 'fe-go', () => this.client.send({ t: 'ready', ready: !me?.ready }));
      ready.disabled = !me?.fighter;
      box.append(pick, arena, ready);
      if (host) {
        const start = btn('Start', 'fe-go', () => this.client.send({ t: 'start' }));
        start.disabled = !(v.members.length === 2 && v.members.every((m) => m.ready));
        box.append(start);
      }
    }
    box.append(
      btn('Leave room', 'fe-back', () => {
        this.client.leave();
        this.view = null;
        this.o.onBack();
      }),
    );
    return box;
  }
}
