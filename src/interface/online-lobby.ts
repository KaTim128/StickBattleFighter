import { displayName } from '../admin/local-access';
import { publishedArenaShown } from '../arenas/arena-visibility';
import { OnlineClient, type OnlineFightInfo } from '../online/online-client';
import { BOT_LEVELS, type ClientMessage, isRoomCode, ONLINE_ARENAS, type RoomView } from '../online/protocol';
import { clearSavedRoom, loadSavedRoom, type SavedRoom, saveRoom } from '../online/saved-room';
import { remoteSeats, seatCount } from '../online/seats';
import { ChatPanel } from './chat-panel';
import { gameConfirm } from './game-dialog';
import { nameKeypad } from './name-keypad';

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
  /** Open the game's fighter selection screen for one seat; `done` gets the chosen fighter id (or null when the player backs out). */
  pickFighter(
    req: { title: string; current: string; taken: readonly string[] },
    done: (id: string | null) => void,
  ): void;
  /** The four abilities this player has on their buttons for a fighter (undefined: the standard four); sent with the pick so every screen fights with them. */
  equippedFor(id: string): string[] | undefined;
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
  /** Before a room: the Host / Join choice, or the Join page where the code is typed or pasted. */
  private page: 'choose' | 'join' = 'choose';
  private typed = '';
  /** The room this device was in, while it is being got back into (after a reload or a trip to another app). */
  private saved: SavedRoom | null = loadSavedRoom();
  /** Set when getting back into the saved room failed: the player chooses what to do (try again, or start a new room). */
  private lost: SavedRoom | null = null;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly onVisible = (): void => {
    if (document.visibilityState === 'visible') this.rejoin();
  };

  /** The in-room chat: its button shows (top left) once this player is in a room. */
  private readonly chat: ChatPanel;
  /** Tag Team: the three fighters being chosen (sent to the room once all three are different). */
  private crewDraft: string[] = ['', '', ''];
  /** The room's settings tab; until the player picks one, the host starts on the match and a guest on their fighter. */
  private tab: 'match' | 'you' | null = null;

  constructor(private readonly o: LobbyOptions) {
    this.chat = new ChatPanel(document.body, {
      send: (text) => this.client.send({ t: 'chat', text }),
      roomCode: () => this.view?.code ?? this.saved?.code ?? '',
    });
    this.chat.setVisible(false);
    this.client = new OnlineClient({
      chat: (line) => this.chat.addLine(line),
      chatlog: (lines) => this.chat.setLog(lines),
      room: (v) => {
        this.view = v;
        this.message = '';
        this.lost = null;
        this.retries = 0;
        // Kept on this device so the same room can be rejoined after leaving the page or switching apps.
        const me = v.members.find((m) => m.id === v.you);
        this.saved = { code: v.code, token: v.token, host: me?.host === true };
        saveRoom(this.saved);
        this.render();
      },
      error: (m) => {
        this.message = m;
        this.render();
      },
      start: (m) => {
        // Once the fight starts a seat label is the fight seat (p1 to p4), and the room frame that says so arrives before this message.
        const seat = Math.min(7, Math.max(0, Number((this.view?.you ?? 'p1').slice(1)) - 1)) as
          | 0
          | 1
          | 2
          | 3
          | 4
          | 5
          | 6
          | 7;
        const count = m.seats.length;
        const others = remoteSeats(seat, count);
        const [mate, foeA, foeB] = count === 8 ? [others[0], others[3], others[4]] : others;
        const token = this.client.seatToken;
        if (!token) return;
        this.o.onFightStart({
          code: this.view?.code ?? '',
          token,
          seat,
          name: this.name(),
          arena: m.arena,
          mine: m.seats[seat]?.fighter ?? '',
          // A Duel's opponent; in a 2 vs 2 the first foe, with the partner and the second foe alongside.
          theirs: m.seats[count === 2 ? mate! : foeA!]?.fighter ?? '',
          ...(m.mode === 'open' ? { mode: 'open' as const } : {}),
          ...(m.mode === 'tag' && m.seats[seat]?.crew && m.seats[mate!]?.crew
            ? { mode: 'tag' as const, crew: m.seats[seat]!.crew, foeCrew: m.seats[mate!]!.crew }
            : {}),
          ...(m.seats.some((x) => x.bot)
            ? {
                botSeats: m.seats.flatMap((x, i) => (x.bot ? [i] : [])),
                ...(m.difficulty ? { difficulty: m.difficulty } : {}),
              }
            : {}),
          ...(m.mode !== 'tag' && m.seats.some((x) => x.equipped)
            ? { loadouts: m.seats.map((x) => x.equipped ?? null) }
            : {}),
          ...(count === 4 && m.boss ? { boss: true } : {}),
          ...(count === 4
            ? { mode: '2v2' as const, ally: m.seats[mate!]?.fighter ?? '', foe2: m.seats[foeB!]?.fighter ?? '' }
            : {}),
          // 4 vs 4: your first teammate and the second foe as in a 2 vs 2, then the two other teammates and the two other foes.
          ...(count === 8
            ? {
                mode: '4v4' as const,
                ally: m.seats[mate!]?.fighter ?? '',
                foe2: m.seats[foeB!]?.fighter ?? '',
                more: {
                  allies: [others[1]!, others[2]!].map((o) => m.seats[o]?.fighter ?? ''),
                  foes: [others[5]!, others[6]!].map((o) => m.seats[o]?.fighter ?? ''),
                },
              }
            : {}),
        });
      },
      closed: (reason, detail) => {
        this.view = null;
        if (reason === 'expired' || reason === 'host-left' || reason === 'kicked') {
          // The room really ended: forget it.
          this.forget();
          this.message = reason === 'expired' ? 'The room closed.' : 'The host closed the room.';
        } else if (this.saved) {
          // A dropped or refused connection: the room may still be there (the host's room stays until they close it), so try to get back in.
          this.message = detail ? `Connection problem: ${detail}. Retrying...` : this.message;
          this.retryLater();
        } else {
          this.message = `Could not join that room: check the code, or ask the host to make a new room.${detail ? ` (${detail})` : ''}`;
        }
        this.render();
      },
    });
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('online', this.onVisible);
    // Back in the page with a saved room (a reload, or returning from another app): get back into it.
    if (this.saved) {
      this.message = 'Rejoining your room...';
      this.client.resume(this.saved.code, this.saved.token);
      this.client.join(this.saved.code, this.name());
    }
    // Ctrl+V / a long-press paste on the Join page fills the code (there is no text box, so no phone keyboard opens).
    this.root.addEventListener('paste', (e) => {
      if (this.page !== 'join' || this.view) return;
      this.takeCode((e as ClipboardEvent).clipboardData?.getData('text') ?? '');
    });
    this.render();
  }

  /** A code typed or pasted on the Join page: tidy it and show it; the Join button then uses it. */
  private takeCode(raw: string): void {
    const code = raw
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 5);
    this.typed = code;
    this.message = code && !isRoomCode(code) ? 'A room code is five letters or numbers (no 0, 1, I, L or O).' : '';
    this.render();
  }

  /** Leave this page WITHOUT leaving the room: the host's room stays open, a guest's seat is held for the reconnect window. */
  /** Settings → Main Menu from this page: a guest leaves the room for good (their seat is freed); a host's room stays open until they close it. */
  leaveForMainMenu(): void {
    const me = this.view?.members.find((m) => m.id === this.view?.you);
    if (me && !me.host) {
      this.client.leave();
      this.forget();
    }
    this.dispose();
    this.root.remove();
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('online', this.onVisible);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.chat.destroy();
    this.client.disconnect();
  }

  /** The room is over for this player: forget it on this device. */
  private forget(): void {
    this.saved = null;
    this.lost = null;
    this.retries = 0;
    clearSavedRoom();
  }

  /** The page is visible again, or the network is back: if the connection to a known room is gone, reconnect now. */
  private rejoin(): void {
    if (!this.saved || this.client.state === 'open' || this.client.state === 'connecting') return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retries = 0;
    this.lost = null;
    this.message = 'Rejoining your room...';
    this.client.resume(this.saved.code, this.saved.token);
    this.client.reconnect();
    this.render();
  }

  /** Try the saved room again a few times (2 s apart); then ask the player what to do, never leaving them stuck or the room removed. */
  private retryLater(): void {
    const saved = this.saved;
    if (!saved) return;
    if (this.retries >= 4) {
      this.lost = saved;
      this.message = '';
      return;
    }
    this.retries++;
    this.message = 'Connection lost: rejoining your room...';
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.client.resume(saved.code, saved.token);
      this.client.reconnect();
    }, 2000);
  }

  /** The old room could not be reached and the player wants a fresh one: close the old room if it is still there, then make a new one. */
  private async createReplacement(): Promise<void> {
    const old = this.lost ?? this.saved;
    this.message = 'Creating a new room...';
    this.render();
    if (old?.host) await this.client.discard(old.code, old.token);
    this.forget();
    this.message = '';
    await this.client.create(this.name());
  }

  private name(): string {
    return displayName(this.o.playerName() ?? 'PLAYER');
  }

  private render(): void {
    this.chat.setVisible(!!this.view);
    this.root.replaceChildren();
    if (!this.view) this.root.append(el('h2', 'fe-h', 'MULTIPLAYER'));
    if (!this.client.available) {
      this.root.append(
        el('p', 'fe-sub', 'Multiplayer is not set up on this build yet.'),
        btn('Back', 'fe-back', () => this.o.onBack()),
      );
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
    if (this.lost) return this.lostPage(this.lost);
    return this.page === 'join' ? this.joinPage() : this.choosePage();
  }

  /** Getting back into the saved room failed: try again, or (host) start a new room that replaces it, or choose something else. */
  private lostPage(old: SavedRoom): HTMLElement {
    const box = el('div', 'ol-entry');
    box.append(
      el(
        'p',
        'fe-sub',
        old.host
          ? `Could not get back into your room ${old.code}. It may have closed, or the connection is down.`
          : `Could not get back into room ${old.code}. It may have closed, or the connection is down.`,
      ),
      btn('Try again', 'fe-go', () => {
        this.retries = 0;
        this.lost = null;
        this.message = 'Rejoining your room...';
        this.client.resume(old.code, old.token);
        this.client.reconnect();
        this.render();
      }),
    );
    if (old.host)
      box.append(btn('Create a new room (replaces the old one)', 'fe-go', () => void this.createReplacement()));
    else
      box.append(
        btn('Join a different room', 'fe-go', () => {
          this.forget();
          this.message = '';
          this.render();
        }),
      );
    box.append(btn('Back', 'fe-back', () => this.o.onBack()));
    return box;
  }

  /** Host game or Join game. */
  private choosePage(): HTMLElement {
    const box = el('div', 'ol-entry');
    box.append(
      el(
        'p',
        'fe-sub',
        'Play a friend over the internet. One of you hosts and shares the room code; the other joins with it.',
      ),
    );
    const row = el('div', 'ol-row');
    row.append(
      btn('Host game', 'fe-go', () => void this.client.create(this.name())),
      btn('Join game', 'fe-go', () => {
        this.page = 'join';
        this.typed = '';
        this.message = '';
        this.render();
      }),
    );
    box.append(
      row,
      btn('Back', 'fe-back', () => this.o.onBack()),
    );
    return box;
  }

  /** Join game: type the host's code on the in-game keypad, or paste it, then Join. */
  private joinPage(): HTMLElement {
    const box = el('div', 'ol-entry');
    const field = el('div', 'ol-code ol-code-field', this.typed || '-----');
    field.setAttribute('aria-label', 'Room code');
    const type = btn('Type code', 'fe-back', () =>
      nameKeypad().open({
        title: 'ROOM CODE',
        initial: this.typed,
        onConfirm: (raw) => {
          const code = raw.trim().toUpperCase();
          if (!isRoomCode(code)) return { ok: false, error: 'A room code is five letters or numbers.' };
          this.typed = code;
          this.message = '';
          this.render();
          return { ok: true, name: code };
        },
      }),
    );
    const paste = btn('Paste code', 'fe-back', () => {
      if (!navigator.clipboard?.readText) {
        this.message = 'Paste is not available here: type the code instead.';
        this.render();
        return;
      }
      navigator.clipboard.readText().then(
        (t) => this.takeCode(t),
        () => {
          this.message = 'Could not read the clipboard: type the code instead.';
          this.render();
        },
      );
    });
    const join = btn('Join', 'fe-go', () => {
      if (!isRoomCode(this.typed)) {
        this.message = 'Enter the five-character code from the host first.';
        this.render();
        return;
      }
      this.client.join(this.typed, this.name());
    });
    join.disabled = !isRoomCode(this.typed);
    box.append(
      el('p', 'fe-sub', "Enter the host's room code."),
      field,
      el('div', 'ol-row'),
      btn('Back', 'fe-back', () => {
        this.page = 'choose';
        this.message = '';
        this.render();
      }),
    );
    box.querySelector('.ol-row')!.append(type, paste);
    box.insertBefore(join, box.lastElementChild);
    return box;
  }

  /** Put the room code on the clipboard so the host can paste it to a friend. */
  private copyCode(code: string, button: HTMLButtonElement): void {
    const done = (ok: boolean): void => {
      button.textContent = ok ? 'Copied!' : 'Copy failed';
      setTimeout(() => (button.textContent = 'Copy code'), 1500);
    };
    if (navigator.clipboard?.writeText)
      navigator.clipboard.writeText(code).then(
        () => done(true),
        () => done(false),
      );
    else done(false);
  }

  /** A labelled row of choices (mode, bots, level...): the label on the left, the control on the right. */
  private field(label: string, control: HTMLElement): HTMLElement {
    const row = el('div', 'ol-field');
    row.append(el('span', 'ol-label', label), control);
    return row;
  }

  /** A row of buttons of which one is on (a mode, a bot setting). Only the host may change what the room plays. */
  private segmented<T extends string>(
    label: string,
    options: readonly (readonly [T, string])[],
    current: T,
    enabled: boolean,
    pick: (value: T) => void,
  ): HTMLElement {
    const group = el('div', 'ol-modes');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', label);
    for (const [value, text] of options) {
      const on = value === current;
      const b = btn(text, `ol-mode${on ? ' selected' : ''}`, () => enabled && pick(value));
      b.dataset.value = value;
      // A guest sees the host's choice live: the buttons stay normal-looking (not greyed) but do nothing.
      if (!enabled) {
        b.classList.add('locked');
        b.setAttribute('aria-disabled', 'true');
      }
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(on));
      group.append(b);
    }
    return group;
  }

  /** The fighter-select screen covers the page: the chat button steps aside while it is open. */
  setCovered(covered: boolean): void {
    this.chat.setVisible(!covered && !!this.view);
  }

  /** A fighter slot: the chosen fighter's name (or a prompt); tapping it opens the full fighter selection screen. */
  private slot(prompt: string, fighterId: string, cls: string, open: () => void): HTMLElement {
    const name = this.o.fighters.find((x) => x.id === fighterId)?.name;
    const b = btn('', `ol-slot ${cls}${name ? ' chosen' : ''}`, open);
    b.dataset.fighter = fighterId;
    b.append(el('span', 'ol-slot-k', prompt), el('span', 'ol-slot-v', name ?? 'Tap to choose'));
    return b;
  }

  /** The players card: who is in the room, by side in a 2 vs 2, with the AI's seats shown as bots. */
  private playersCard(v: RoomView): HTMLElement {
    const card = el('div', 'ol-card ol-players');
    card.append(el('div', 'ol-card-h', 'PLAYERS'));
    // The host's current choice, live for everyone (a guest sees it change without opening the Match tab).
    const modeName = { duel: '1 vs 1', '2v2': '2 vs 2', '4v4': '4 vs 4', open: 'Open Zone', tag: 'Tag Team' }[v.mode];
    const bots =
      v.mode === '2v2' && v.bots !== 'none'
        ? ` · ${v.bots === 'boss' ? 'boss battle' : v.bots === 'foes' ? 'vs 2 bots' : 'bot partners'}`
        : '';
    const sum = el('div', 'ol-sum', `${modeName}${bots} · ${ARENA_NAMES[v.arena] ?? v.arena}`);
    sum.dataset.mode = v.mode;
    card.append(sum);
    const list = el('ul', 'ol-members');
    const row = (name: string, detail: string, state: string, cls = ''): HTMLElement => {
      const li = el('li', cls);
      li.append(el('span', 'ol-name', name), el('span', 'ol-detail', detail), el('span', 'ol-state', state));
      return li;
    };
    const rowOf = (m: RoomView['members'][number]): HTMLElement => {
      const f = this.o.fighters.find((x) => x.id === m.fighter);
      const detail =
        v.mode === 'tag'
          ? (m.crew?.map((id) => this.o.fighters.find((x) => x.id === id)?.name ?? id).join(', ') ?? 'no team yet')
          : (f?.name ?? 'no fighter');
      const li = row(
        m.name,
        `${m.host ? 'Host · ' : ''}${detail}`,
        m.connected ? (m.ready ? 'READY' : 'not ready') : 'away',
      );
      if (m.connected && m.ready) li.classList.add('on');
      li.dataset.id = m.id;
      return li;
    };
    const level = v.difficulty[0]!.toUpperCase() + v.difficulty.slice(1);
    const bot = (): HTMLElement => row('Bot', `${level} AI`, 'ready', 'ol-bot on');
    const open = (): HTMLElement => row('Open seat', 'waiting...', '', 'ol-wait');
    // The host drags a player onto another to swap their places, or onto an open seat to move there (four-player 2 vs 2 only).
    const me = v.members.find((m) => m.id === v.you);
    const movable = !!me?.host && v.mode === '2v2' && v.bots === 'none';
    if (movable) {
      card.append(el('div', 'ol-drag-hint', 'Drag a player onto another seat to swap'));
      list.classList.add('ol-movable');
      list.addEventListener('pointerdown', (e) => {
        const from = (e.target as HTMLElement).closest<HTMLElement>('li[data-id]');
        if (!from || e.button > 0) return;
        const a = from.dataset.id!;
        from.classList.add('dragging');
        const finish = (up: PointerEvent): void => {
          window.removeEventListener('pointerup', finish);
          window.removeEventListener('pointercancel', cancel);
          from.classList.remove('dragging');
          const to = document
            .elementFromPoint(up.clientX, up.clientY)
            ?.closest<HTMLElement>('li[data-id], li[data-open-team]');
          if (!to || to === from) return;
          if (to.dataset.id) this.client.send({ t: 'swapseats', a, b: to.dataset.id });
          else this.client.send({ t: 'moveseat', id: a, team: to.dataset.openTeam === '1' ? 1 : 0 });
        };
        const cancel = (): void => {
          window.removeEventListener('pointerup', finish);
          window.removeEventListener('pointercancel', cancel);
          from.classList.remove('dragging');
        };
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', cancel);
      });
    }
    if (v.mode === '4v4') {
      // Four a side: the AI plays every seat no player holds, so the empty seats are shown as bots.
      for (const t of [0, 1] as const) {
        const here = v.members.filter((m) => m.team === t);
        list.append(
          el('li', 'ol-side-h', t === 0 ? 'TEAM A' : 'TEAM B'),
          ...here.map(rowOf),
          ...Array.from({ length: Math.max(0, 4 - here.length) }, bot),
        );
      }
    } else if (v.mode === '2v2') {
      for (const t of [0, 1] as const) {
        const here = v.members.filter((m) => m.team === t);
        // The bots stand where the host's setting puts them: one beside each player, or both on the second side.
        // Boss Battle: your side (an AI partner joins a lone player) against the boss alone.
        const bots =
          v.bots === 'partners'
            ? 1
            : v.bots === 'foes' && t === 1
              ? 2
              : v.bots === 'boss'
                ? t === 1
                  ? 1
                  : Math.max(0, 2 - v.members.length)
                : 0;
        const slots = v.bots === 'boss' ? 0 : Math.max(0, 2 - here.length - bots);
        const side = el('li', 'ol-side-h', t === 0 ? 'TEAM A' : 'TEAM B');
        // The boss's seat names the boss the host picked (it used to read as a plain bot).
        const bossName = this.o.fighters.find((x) => x.id === v.boss)?.name;
        const boss = (): HTMLElement =>
          row(
            'Boss',
            bossName ? `${bossName} · ${level} AI` : 'not chosen yet',
            bossName ? 'ready' : '',
            'ol-bot ol-boss on',
          );
        list.append(
          side,
          ...here.map(rowOf),
          ...Array.from({ length: bots }, v.bots === 'boss' && t === 1 ? boss : bot),
        );
        if (v.bots === 'none' || here.length + bots < 2)
          list.append(
            ...Array.from({ length: slots }, () => {
              const seat = open();
              seat.dataset.openTeam = String(t);
              return seat;
            }),
          );
      }
    } else {
      list.append(...v.members.map(rowOf));
      for (let i = v.members.length; i < 2; i++) list.append(open());
    }
    card.append(list);
    return card;
  }

  /** What the room still needs before it can start, in a few words. */
  private hint(v: RoomView, host: boolean): string {
    if (v.mode === '4v4' && v.members.length > 0) {
      if (!v.members.every((m) => m.connected)) return 'A player is away: they can rejoin with the same code.';
      if (!v.members.every((m) => m.ready)) return 'Waiting for everyone to be ready... (the AI fills the empty seats)';
      return host ? 'Everyone is ready. Press Start!' : 'Waiting for the host to start...';
    }
    if (v.mode === '2v2' && v.bots === 'boss') {
      if (!v.members.every((m) => m.connected)) return 'A player is away: they can rejoin with the same code.';
      if (!v.members.every((m) => m.ready))
        return 'Waiting for everyone to be ready... (an AI partner joins a lone player)';
      return host ? 'Everyone is ready. Press Start!' : 'Waiting for the host to start...';
    }
    const need = v.mode === '2v2' && v.bots !== 'none' ? 2 : seatCount(v.mode);
    if (v.members.length < need) {
      const n = need - v.members.length;
      return need === 2 ? 'Waiting for a friend to join...' : `Waiting for ${n} more player${n === 1 ? '' : 's'}...`;
    }
    if (!v.members.every((m) => m.connected)) return 'A player is away: they can rejoin with the same code.';
    if (!v.members.every((m) => m.ready)) return 'Waiting for everyone to be ready...';
    return host ? 'Everyone is ready. Press Start!' : 'Waiting for the host to start...';
  }

  private room(v: RoomView): HTMLElement {
    const box = el('div', 'ol-room');
    const me = v.members.find((m) => m.id === v.you);
    const host = !!me?.host;
    const send = (m: ClientMessage): void => this.client.send(m);

    // Top bar: the room code with Copy on the left, the two ways out on the right.
    // Leaving this page keeps the room (so the host can check something in another app and come back); only Close room / Leave room end it.
    const bar = el('div', 'ol-bar');
    const codeBox = el('div', 'ol-coderow');
    const copy = btn('Copy code', 'fe-back ol-copy', () => this.copyCode(v.code, copy));
    codeBox.append(el('span', 'ol-label', host ? 'ROOM CODE' : 'ROOM'), el('div', 'ol-code', v.code), copy);
    const leave = el('div', 'ol-leave');
    leave.append(btn('Back', 'fe-back', () => this.o.onBack()));
    // Closing the room ends it for everyone, so it asks first. A guest leaves through Settings → Main Menu (owner, 26/12/2026).
    if (host)
      leave.append(
        btn('Close room', 'fe-back ol-danger', () => {
          const leaveNow = (): void => {
            this.client.leave();
            this.forget();
            this.view = null;
            this.o.onBack();
          };
          void gameConfirm('Close the room? Everyone in it returns to the menu.', {
            title: 'Close room',
            confirmLabel: 'Close room',
            danger: true,
          }).then((ok) => {
            if (ok) leaveNow();
          });
        }),
      );
    bar.append(codeBox, leave);
    box.append(bar);

    if (v.phase === 'fight') {
      box.append(el('p', 'fe-sub', 'The fight is starting...'));
      return box;
    }

    const body = el('div', 'ol-body');
    body.append(this.playersCard(v));

    // The settings card has two tabs: what the room plays (the host's choices) and what you play (your fighter and side).
    const tab = this.tab ?? (host ? 'match' : 'you');
    const card = el('div', 'ol-card ol-settings');
    const tabs = el('div', 'ol-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const [id, name] of [
      ['match', 'MATCH'],
      ['you', 'YOUR FIGHTER'],
    ] as const) {
      const t = btn(name, `ol-tab${tab === id ? ' selected' : ''}`, () => {
        this.tab = id;
        this.render();
      });
      t.dataset.tab = id;
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', String(tab === id));
      tabs.append(t);
    }
    const pane = el('div', 'ol-pane');
    if (tab === 'match') {
      pane.append(
        this.field(
          'MODE',
          this.segmented(
            'Multiplayer game mode',
            [
              ['duel', '1 vs 1'],
              ['2v2', '2 vs 2'],
              ['4v4', '4 vs 4'],
              ['open', 'Open Zone'],
              ['tag', 'Tag Team'],
            ],
            v.mode,
            host,
            (mode) => send({ t: 'mode', mode }),
          ),
        ),
      );
      if (v.mode === '2v2') {
        pane.append(
          this.field(
            'PLAYERS',
            this.segmented(
              'Who plays 2 vs 2',
              [
                ['none', '4 players'],
                ['partners', 'Bot partners'],
                ['foes', 'Vs 2 bots'],
                ['boss', 'Boss Battle'],
              ],
              v.bots,
              host,
              (fill) => send({ t: 'bots', fill, difficulty: v.difficulty, ...(v.boss ? { boss: v.boss } : {}) }),
            ),
          ),
        );
        if (v.bots === 'boss') {
          const boss = this.slot('Choose', v.boss ?? '', 'ol-boss-pick', () => {
            if (!host) return;
            this.o.pickFighter({ title: 'CHOOSE THE BOSS', current: v.boss ?? '', taken: [] }, (id) => {
              if (id) send({ t: 'bots', fill: 'boss', difficulty: v.difficulty, boss: id });
            });
          });
          pane.append(this.field('BOSS', boss));
        }
        if (v.bots !== 'none')
          pane.append(
            this.field(
              'LEVEL',
              this.segmented(
                'Bot difficulty',
                BOT_LEVELS.map((l) => [l, l[0]!.toUpperCase() + l.slice(1)] as const),
                v.difficulty,
                host,
                (difficulty) => send({ t: 'bots', fill: v.bots, difficulty, ...(v.boss ? { boss: v.boss } : {}) }),
              ),
            ),
          );
      }
      pane.append(
        this.field(
          'ARENA',
          this.segmented(
            'Arena',
            ONLINE_ARENAS.filter((a) => publishedArenaShown(a) || a === v.arena).map(
              (a) => [a, ARENA_NAMES[a] ?? a] as const,
            ),
            v.arena,
            host,
            (arena) => send({ t: 'arena', arena }),
          ),
        ),
      );
      if (!host) pane.append(el('p', 'ol-note', 'The host chooses the match.'));
    } else {
      if (v.mode === 'tag') {
        // Tag Team: three different fighters; the first starts in the arena and Tag brings in the next.
        if (this.crewDraft.every((x) => !x) && me?.crew) this.crewDraft = [...me.crew];
        const crewBox = el('div', 'ol-crew');
        ['1st (starts)', '2nd', '3rd'].forEach((label, i) => {
          const taken = this.crewDraft.filter((x, j) => x && j !== i);
          const s = this.slot(label, this.crewDraft[i] ?? '', 'ol-crew-pick', () =>
            this.o.pickFighter(
              { title: `TAG TEAM: ${label.toUpperCase()}`, current: this.crewDraft[i] ?? '', taken },
              (id) => {
                if (!id) return;
                this.crewDraft[i] = id;
                const chosen = this.crewDraft.filter(Boolean);
                if (chosen.length === 3 && new Set(chosen).size === 3) {
                  this.message = '';
                  send({ t: 'crew', fighters: [...this.crewDraft] });
                } else {
                  this.message = chosen.length === 3 ? 'Pick three different fighters.' : '';
                  this.render();
                }
              },
            ),
          );
          crewBox.append(s);
        });
        pane.append(this.field('YOUR TEAM', crewBox));
      } else {
        const slot = this.slot('Choose', me?.fighter ?? '', 'ol-fighter-pick', () =>
          this.o.pickFighter({ title: 'CHOOSE YOUR FIGHTER', current: me?.fighter ?? '', taken: [] }, (id) => {
            if (id) send({ t: 'pick', fighter: id, equipped: this.o.equippedFor(id) });
          }),
        );
        pane.append(this.field('FIGHTER', slot));
      }
      // 2 vs 2 with four players: pick a side. With bots the sides are set for you.
      if (
        (v.mode === '4v4' || v.mode === '2v2') &&
        me &&
        !(v.mode === '2v2' && (v.bots === 'foes' || v.bots === 'boss'))
      ) {
        const teams = el('div', 'ol-modes');
        teams.setAttribute('aria-label', 'Your team');
        for (const t of [0, 1] as const) {
          const b = btn(`Team ${t === 0 ? 'A' : 'B'}`, `ol-mode${me.team === t ? ' selected' : ''}`, () =>
            send({ t: 'team', team: t }),
          );
          b.dataset.team = String(t);
          teams.append(b);
        }
        pane.append(this.field('YOUR SIDE', teams));
      }
    }
    card.append(tabs, pane);
    body.append(card);
    box.append(body);

    // Bottom bar: what the room is waiting for, then Ready and (host) Start.
    const foot = el('div', 'ol-foot');
    foot.append(el('div', 'ol-hint', this.hint(v, host)));
    const actions = el('div', 'ol-actions');
    const ready = btn(me?.ready ? 'Not ready' : 'Ready', 'fe-go', () => send({ t: 'ready', ready: !me?.ready }));
    ready.disabled = v.mode === 'tag' ? !me?.crew : !me?.fighter;
    actions.append(ready);
    if (host) {
      const need = v.mode === '2v2' && v.bots !== 'none' ? 2 : seatCount(v.mode);
      const start = btn('Start', 'fe-go', () => send({ t: 'start' }));
      const sides = [0, 1].map((t) => v.members.filter((m) => m.team === t).length);
      const sidesOk =
        v.mode !== '2v2' ||
        (v.bots === 'none'
          ? sides[0] === 2 && sides[1] === 2
          : v.bots === 'foes' || v.bots === 'boss' || (sides[0] === 1 && sides[1] === 1));
      start.disabled =
        v.mode === '4v4'
          ? !(v.members.length > 0 && v.members.every((m) => m.ready) && sides.every((n) => n <= 4))
          : v.mode === '2v2' && v.bots === 'boss'
            ? !(v.members.length > 0 && v.members.every((m) => m.ready))
            : !(v.members.length === need && v.members.every((m) => m.ready) && sidesOk);
      actions.append(start);
    }
    foot.append(actions);
    box.append(foot);
    return box;
  }
}
