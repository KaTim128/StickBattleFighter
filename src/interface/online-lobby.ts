import { OnlineClient, type OnlineFightInfo } from '../online/online-client';
import { isRoomCode, ONLINE_ARENAS, type RoomView } from '../online/protocol';
import { clearSavedRoom, loadSavedRoom, type SavedRoom, saveRoom } from '../online/saved-room';
import { remoteSeats, seatCount } from '../online/seats';
import { ChatPanel } from './chat-panel';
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
        const seat = Math.min(3, Math.max(0, Number((this.view?.you ?? 'p1').slice(1)) - 1)) as 0 | 1 | 2 | 3;
        const count = m.seats.length;
        const [mate, foeA, foeB] = remoteSeats(seat, count);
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
          ...(count === 4
            ? { mode: '2v2' as const, ally: m.seats[mate!]?.fighter ?? '', foe2: m.seats[foeB!]?.fighter ?? '' }
            : {}),
        });
      },
      closed: (reason) => {
        this.view = null;
        if (reason === 'expired' || reason === 'host-left' || reason === 'kicked') {
          // The room really ended: forget it.
          this.forget();
          this.message = reason === 'expired' ? 'The room closed.' : 'The host closed the room.';
        } else if (this.saved) {
          // A dropped or refused connection: the room may still be there (the host's room stays until they close it), so try to get back in.
          this.retryLater();
        } else {
          this.message = 'Could not join that room: check the code, or ask the host to make a new room.';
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
    return this.o.playerName() ?? 'PLAYER';
  }

  private render(): void {
    this.chat.setVisible(!!this.view);
    this.root.replaceChildren();
    const h = el('h2', 'fe-h', 'MULTIPLAYER');
    this.root.append(h);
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
      btn('Host game', 'fe-go', () => void this.client.create(this.name())),
      btn('Join game', 'fe-go', () => {
        this.page = 'join';
        this.typed = '';
        this.message = '';
        this.render();
      }),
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

  private room(v: RoomView): HTMLElement {
    const box = el('div', 'ol-room');
    const me = v.members.find((m) => m.id === v.you);
    const host = !!me?.host;
    box.append(
      el('div', 'fe-sub', host ? 'Share this code with your friend:' : 'Room code:'),
      el('div', 'ol-code', v.code),
    );
    const copy = btn('Copy code', 'fe-back', () => this.copyCode(v.code, copy));
    box.append(copy);
    const need = seatCount(v.mode);
    const list = el('ul', 'ol-members');
    for (const m of v.members) {
      const f = this.o.fighters.find((x) => x.id === m.fighter);
      const crewNames = m.crew?.map((id) => this.o.fighters.find((x) => x.id === id)?.name ?? id).join(', ');
      const side = v.mode === '2v2' ? `${m.team === 0 ? 'Team A' : 'Team B'} - ` : '';
      list.append(
        el(
          'li',
          '',
          `${side}${m.name}${m.host ? ' (host)' : ''} - ${v.mode === 'tag' ? (crewNames ?? 'no team yet') : (f?.name ?? 'no fighter')} - ${m.connected ? (m.ready ? 'READY' : 'not ready') : 'reconnecting'}`,
        ),
      );
    }
    if (v.members.length < need)
      list.append(
        el(
          'li',
          'ol-wait',
          need === 2 ? 'Waiting for a friend to join...' : `Waiting for ${need - v.members.length} more to join...`,
        ),
      );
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
      // Tag Team: three different fighters instead of one; the first starts in the arena and Tag brings in the next.
      const crewBox = el('div', 'ol-crew');
      if (v.mode === 'tag') {
        if (this.crewDraft.every((x) => !x) && me?.crew) this.crewDraft = [...me.crew];
        const note = el('p', 'fe-sub', 'Pick your team of three. The first one starts; Tag swaps in the next.');
        crewBox.append(note);
        ['Fighter 1 (starts)', 'Fighter 2', 'Fighter 3'].forEach((label, i) => {
          const s = el('select', 'ol-select ol-crew-pick');
          s.setAttribute('aria-label', label);
          s.append(new Option(label, ''));
          for (const f of this.o.fighters) s.append(new Option(f.name, f.id));
          s.value = this.crewDraft[i] ?? '';
          s.addEventListener('change', () => {
            this.crewDraft[i] = s.value;
            const chosen = this.crewDraft.filter(Boolean);
            if (chosen.length === 3 && new Set(chosen).size === 3) {
              this.message = '';
              this.client.send({ t: 'crew', fighters: [...this.crewDraft] });
            } else {
              this.message = chosen.length === 3 ? 'Pick three different fighters.' : '';
              this.render();
            }
          });
          crewBox.append(s);
        });
      }
      // Multiplayer game modes: the host picks 1 vs 1, 2 vs 2, Tag Team (teams of three) or the Open Zone (free respawn and fighter change, no winner).
      const modes = el('div', 'ol-modes');
      modes.setAttribute('role', 'radiogroup');
      modes.setAttribute('aria-label', 'Multiplayer game mode');
      for (const [id, name, ready] of [
        ['duel', '1 vs 1 Duel', true],
        ['2v2', '2 vs 2', true],
        ['open', 'Open Zone', true],
        ['tag', 'Tag Team', true],
      ] as const) {
        const on = ready && id === v.mode;
        const m = btn(name, `ol-mode${on ? ' selected' : ''}`, () => {
          this.client.send({ t: 'mode', mode: id });
        });
        m.dataset.mode = id;
        m.disabled = !ready || !host;
        m.setAttribute('role', 'radio');
        m.setAttribute('aria-checked', String(on));
        modes.append(m);
      }
      box.append(modes);
      if (v.mode === '2v2' && me) {
        const teams = el('div', 'ol-modes');
        teams.setAttribute('aria-label', 'Your team');
        for (const t of [0, 1] as const) {
          const n = v.members.filter((m) => m.team === t).length;
          const b = btn(`Team ${t === 0 ? 'A' : 'B'} (${n}/2)`, `ol-mode${me.team === t ? ' selected' : ''}`, () =>
            this.client.send({ t: 'team', team: t }),
          );
          b.dataset.team = String(t);
          teams.append(b);
        }
        box.append(teams);
      }
      const arena = el('select', 'ol-select');
      arena.setAttribute('aria-label', 'Arena');
      for (const a of ONLINE_ARENAS) arena.append(new Option(ARENA_NAMES[a] ?? a, a));
      arena.value = v.arena;
      arena.disabled = !host;
      arena.addEventListener('change', () =>
        this.client.send({ t: 'arena', arena: arena.value as (typeof ONLINE_ARENAS)[number] }),
      );
      const ready = btn(me?.ready ? 'Not ready' : 'Ready', 'fe-go', () =>
        this.client.send({ t: 'ready', ready: !me?.ready }),
      );
      ready.disabled = v.mode === 'tag' ? !me?.crew : !me?.fighter;
      box.append(...(v.mode === 'tag' ? [crewBox] : [pick]), arena, ready);
      if (host) {
        const start = btn('Start', 'fe-go', () => this.client.send({ t: 'start' }));
        const sides = [0, 1].map((t) => v.members.filter((m) => m.team === t).length);
        start.disabled = !(
          v.members.length === need &&
          v.members.every((m) => m.ready) &&
          (v.mode !== '2v2' || (sides[0] === 2 && sides[1] === 2))
        );
        box.append(start);
      }
    }
    if (host && v.members.length > 1 && !v.members.some((m) => !m.host && m.connected))
      box.append(el('p', 'ol-wait', 'Your friend is away: they can rejoin with the same code.'));
    if (!host && v.members.some((m) => m.host && !m.connected))
      box.append(el('p', 'ol-wait', 'The host is away: the room stays open for when they come back.'));
    // Leaving this page keeps the room (so the host can check something in another app and come back); only Close room / Leave room end it.
    box.append(
      btn('Back to menu (room stays open)', 'fe-back', () => {
        this.o.onBack();
      }),
      btn(host ? 'Close room' : 'Leave room', 'fe-back', () => {
        this.client.leave();
        this.forget();
        this.view = null;
        this.o.onBack();
      }),
    );
    return box;
  }
}
