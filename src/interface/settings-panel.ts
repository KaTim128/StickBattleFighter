import { displayName, editableName } from '../admin/local-access';
import type { SettingsState } from '../input/settings-store';
import { isTypingTarget } from '../input/typing';
import type { NameCheck } from '../progression/player-name';
import { type DetailKey, type DetailLevel, parseGraphicsChoice } from '../rendering/graphics-quality';

const DETAIL_ROWS: readonly (readonly [DetailKey, string])[] = [
  ['shadow', 'Shadow'],
  ['lighting', 'Lighting'],
  ['particles', 'Particles'],
  ['arenaDetail', 'Arena detail'],
  ['texture', 'Texture'],
  ['animation', 'Animation'],
];

import { nameKeypad } from './name-keypad';

/**
 * The General Settings screen (owner, 11/11/2026; master plan 16/11/2026): opened with the gear
 * button or Escape. Global settings only: separate music and sound-effect volumes (applied as the
 * sliders move) and the player's profile name. Key layouts are per fighter and live in Fighter
 * Controls (`fighter-controls.ts`), reached with "Change Fighter Keybinds". There is no Fullscreen
 * button (the game is fullscreen automatically, REQ-UI-39), no Fire Beam controls and no touch button size here.
 */
export class SettingsPanel {
  readonly root: HTMLElement;
  private readonly button: HTMLButtonElement;
  private openState = false;

  constructor(
    parent: HTMLElement,
    private readonly settings: SettingsState,
    private readonly onOpenChange: (open: boolean) => void,
    /** Game actions shown at the bottom: leave the fight; open the controls of the fighter being played. */
    actions: {
      leave?: () => void;
      /** Online fights only: back to the multiplayer lobby, in the same room (Main Menu goes to the title instead, owner 05/12/2026). */
      lobby?: () => void;
      fighterControls?: () => void;
      /** A test fight opened from the admin Stickman Creator: back to the creator page it came from. */
      creator?: () => void;
      /** A preview fight started from the admin fighter settings: back to those settings. */
      fighterSettings?: () => void;
      changeCharacter?: () => void /** Change Character shows only while this is true (Open Zone, owner 02/12/2026). */;
      canChangeCharacter?: () => boolean;
      /** Open Zone (owner, 20/12/2026): pick a different opponent; shown only while `canChangeCharacter` is true. */
      changeOpponent?: () => void;
      /** Open Zone (owner, 25/12/2026): choose which abilities the fighter has on its buttons; shown while `canChangeCharacter` is true. */
      customizeAbilities?: () => void;
      /** Offline fights: whether to offer the "No cooldowns" switch (the administrator only), asked each time the panel opens. */
      canSwitchCooldowns?: () => boolean;
    } = {},
    /** Escape cancels an ability being aimed instead (owner, 12/11/2026); true when it did. */
    private readonly escapeTaken: () => boolean = () => false,
  ) {
    this.button = document.createElement('button');
    this.button.className = 'settings-button';
    this.button.type = 'button';
    this.button.title = 'Settings (Esc)';
    this.button.setAttribute('aria-label', 'Settings');
    this.button.textContent = '⚙';
    this.button.addEventListener('click', () => this.setOpen(!this.openState));
    parent.appendChild(this.button);

    this.root = document.createElement('div');
    this.root.className = 'settings-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Settings');
    this.root.innerHTML = `
      <div class="settings-card">
        <div class="settings-head">
          <h2>Settings</h2>
          <button type="button" class="settings-close" aria-label="Close settings">✕</button>
        </div>
        <div class="settings-tabs" role="tablist">
          <button type="button" role="tab" data-tab="audio" class="active">Audio</button>
          <button type="button" role="tab" data-tab="graphics">Graphics</button>
          <button type="button" role="tab" data-tab="profile" hidden>Profile</button>
        </div>
        <section data-pane="audio">
          <label class="settings-slider">Music and ambience volume
            <input type="range" min="0" max="100" step="1" data-volume="musicVolume" />
            <output></output>
          </label>
          <label class="settings-slider">Sound effects volume
            <input type="range" min="0" max="100" step="1" data-volume="sfxVolume" />
            <output></output>
          </label>
        </section>
        <section data-pane="graphics" hidden>
          <div class="settings-graphics" role="radiogroup" aria-label="Graphics quality">
            <button type="button" role="radio" data-graphics="auto">Auto</button>
            <button type="button" role="radio" data-graphics="low">Low</button>
            <button type="button" role="radio" data-graphics="standard">Standard</button>
            <button type="button" role="radio" data-graphics="high">High (3D look)</button>
            <button type="button" role="radio" data-graphics="custom">Custom</button>
          </div>
          <div class="settings-detail" data-detail-rows hidden>
            ${DETAIL_ROWS.map(([key, label]) => `<div class="settings-detail-row" role="radiogroup" aria-label="${label}"><span>${label}</span>${(['low', 'standard', 'high'] as const).map((l) => `<button type="button" role="radio" data-detail="${key}" data-level="${l}">${l === 'standard' ? 'Std' : l === 'low' ? 'Low' : 'High'}</button>`).join('')}</div>`).join('')}
          </div>
          <button type="button" class="settings-perf" role="switch" data-performance>Performance Mode: Off</button>
          <p class="settings-graphics-note">High adds stronger shading, rim light, grounding shadows and surface detail so fighters look more 3D. Low is the lightest for slow phones. Auto picks Standard on phones and High on computers. Custom sets Shadow, Lighting, Particles, Arena detail, Texture and Animation one by one; Performance Mode forces everything Low. It changes only how things are drawn, never the fight.</p>
        </section>
        <section data-pane="profile" hidden>
          <div class="settings-name">Player name
            <button type="button" class="settings-name-input" aria-label="Player name: tap to change"></button>
          </div>
          <div class="settings-name-message" role="status" aria-live="polite"></div>
        </section>
        <div class="settings-actions">
          <button type="button" class="settings-name-save">Change name</button>
          <button type="button" class="settings-change-character" hidden>Change Character</button>
          <button type="button" class="settings-customize" hidden>Customize Abilities</button>
          <button type="button" class="settings-change-opponent" hidden>Change Opponent</button>
          <button type="button" class="settings-no-cooldowns" role="switch" hidden>No Cooldowns: Off</button>
          <button type="button" class="settings-fighter-keys">Change Fighter Keybinds</button>
          <button type="button" class="settings-lobby" hidden>Back to Lobby</button>
          <button type="button" class="settings-creator" hidden>Back to Fighter Creator</button>
          <button type="button" class="settings-fighter-settings" hidden>Back to Fighter Settings</button>
          <button type="button" class="settings-leave">Main Menu</button>
        </div>
      </div>`;
    parent.appendChild(this.root);
    const leave = this.root.querySelector<HTMLButtonElement>('.settings-leave')!;
    const keys = this.root.querySelector<HTMLButtonElement>('.settings-fighter-keys')!;
    const change = this.root.querySelector<HTMLButtonElement>('.settings-change-character')!;
    change.hidden = true;
    const changeOpp = this.root.querySelector<HTMLButtonElement>('.settings-change-opponent')!;
    changeOpp.hidden = true;
    const customize = this.root.querySelector<HTMLButtonElement>('.settings-customize')!;
    customize.hidden = true;
    const free = this.root.querySelector<HTMLButtonElement>('.settings-no-cooldowns')!;
    const showFree = (): void => {
      const on = this.settings.current.noCooldowns;
      free.setAttribute('aria-checked', String(on));
      free.textContent = `No Cooldowns: ${on ? 'On' : 'Off'}`;
    };
    free.addEventListener('click', () => {
      this.settings.update({ noCooldowns: !this.settings.current.noCooldowns });
      showFree();
    });
    this.refreshChange = (): void => {
      free.hidden = !(actions.canSwitchCooldowns?.() ?? false);
      showFree();
      const allowed = actions.canChangeCharacter?.() ?? true;
      change.hidden = !actions.changeCharacter || !allowed;
      customize.hidden = !actions.customizeAbilities || !allowed;
      changeOpp.hidden = !actions.changeOpponent || !allowed;
    };
    customize.addEventListener('click', () => {
      this.setOpen(false);
      actions.customizeAbilities?.();
    });
    changeOpp.addEventListener('click', () => {
      this.setOpen(false);
      actions.changeOpponent?.();
    });
    change.addEventListener('click', () => {
      this.setOpen(false);
      actions.changeCharacter?.();
    });
    leave.hidden = !actions.leave;
    const lobby = this.root.querySelector<HTMLButtonElement>('.settings-lobby')!;
    lobby.hidden = !actions.lobby;
    lobby.addEventListener('click', () => {
      this.setOpen(false);
      actions.lobby?.();
    });
    const creator = this.root.querySelector<HTMLButtonElement>('.settings-creator')!;
    creator.hidden = !actions.creator;
    creator.addEventListener('click', () => {
      this.setOpen(false);
      actions.creator?.();
    });
    const back = this.root.querySelector<HTMLButtonElement>('.settings-fighter-settings')!;
    back.hidden = !actions.fighterSettings;
    back.addEventListener('click', () => {
      this.setOpen(false);
      actions.fighterSettings?.();
    });
    keys.hidden = !actions.fighterControls;
    leave.addEventListener('click', () => {
      this.setOpen(false);
      actions.leave?.();
    });
    keys.addEventListener('click', () => {
      this.setOpen(false);
      actions.fighterControls?.();
    });

    this.root.querySelector('.settings-close')!.addEventListener('click', () => this.setOpen(false));
    // Clicking the dimmed backdrop (not the card) closes it.
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.setOpen(false);
    });
    for (const tab of this.root.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      tab.addEventListener('click', () => this.showTab(tab.dataset.tab ?? 'audio'));
    }

    for (const input of this.root.querySelectorAll<HTMLInputElement>('[data-volume]')) {
      const key = input.dataset.volume as 'musicVolume' | 'sfxVolume';
      input.addEventListener('input', () => {
        this.settings.update({ [key]: Number(input.value) / 100 });
        this.refreshVolumes();
      });
    }

    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-detail]')) {
      b.addEventListener('click', () => {
        const key = b.dataset.detail as DetailKey;
        this.settings.update({
          graphicsCustom: { ...this.settings.current.graphicsCustom, [key]: b.dataset.level as DetailLevel },
        });
        this.refreshVolumes();
      });
    }
    this.root.querySelector<HTMLButtonElement>('[data-performance]')?.addEventListener('click', () => {
      this.settings.update({ performanceMode: !this.settings.current.performanceMode });
      this.refreshVolumes();
    });
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-graphics]')) {
      b.addEventListener('click', () => {
        this.settings.update({ graphics: parseGraphicsChoice(b.dataset.graphics) });
        this.refreshVolumes();
      });
    }

    // Capture phase on window: Esc opens and closes the settings through the game's own key handling.
    window.addEventListener('keydown', this.onKey, true);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());

    this.refreshVolumes();
  }

  get isOpen(): boolean {
    return this.openState;
  }

  private refreshChange: () => void = () => {};
  private profile: { name(): string | null; save(raw: string): NameCheck } | null = null;
  private get keypad() {
    return nameKeypad();
  }

  /**
   * The Profile tab (owner, 13/11/2026): change the registered player name, validated like the
   * first time (10 characters at most).
   */
  setProfile(profile: { name(): string | null; save(raw: string): NameCheck }): void {
    this.profile = profile;
    const tab = this.root.querySelector<HTMLButtonElement>('[data-tab="profile"]')!;
    tab.hidden = false;
    const field = this.root.querySelector<HTMLButtonElement>('.settings-name-input')!;
    const msg = this.root.querySelector<HTMLElement>('.settings-name-message')!;
    field.textContent = displayName(profile.name() ?? '');
    // The name is typed on the in-game keypad only (owner, 02/12/2026): the field is a button, never an input, so no phone keyboard can open.
    const edit = (): void =>
      this.keypad.open({
        title: 'PLAYER NAME',
        initial: editableName(profile.name()),
        onConfirm: (raw) => {
          const r = profile.save(raw);
          msg.textContent = r.ok ? `Saved: ${displayName(r.name)}` : r.error;
          msg.dataset.kind = r.ok ? 'ok' : 'error';
          if (r.ok) field.textContent = displayName(r.name);
          return r;
        },
      });
    field.addEventListener('click', edit);
    this.root.querySelector('.settings-name-save')!.addEventListener('click', edit);
  }

  setOpen(open: boolean): void {
    if (open === this.openState) return;
    this.openState = open;
    this.root.hidden = !open;
    this.button.classList.toggle('active', open);
    if (open) {
      this.refreshChange();
      this.refreshVolumes();
      const field = this.root.querySelector<HTMLElement>('.settings-name-input');
      if (field && this.profile) field.textContent = displayName(this.profile.name() ?? '');
      const msg = this.root.querySelector<HTMLElement>('.settings-name-message');
      if (msg) msg.textContent = '';
    }
    this.onOpenChange(open);
  }

  private showTab(tab: string): void {
    this.root.querySelector<HTMLElement>('.settings-card')?.setAttribute('data-tab', tab);
    for (const t of this.root.querySelectorAll<HTMLButtonElement>('[data-tab]'))
      t.classList.toggle('active', t.dataset.tab === tab);
    for (const p of this.root.querySelectorAll<HTMLElement>('[data-pane]')) p.hidden = p.dataset.pane !== tab;
  }

  /** Esc opens and closes the settings (owner, master plan: handled by the game's own key events). */
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code !== 'Escape' || e.repeat) return;
    // Another panel on top (fighter controls, a rebinding in progress) takes Escape itself.
    if (document.querySelector('.fighter-controls:not([hidden])')) return;
    if (isTypingTarget(e.target) && !this.openState) return;
    e.preventDefault();
    if (!this.openState && this.escapeTaken()) return;
    this.setOpen(!this.openState);
  };

  private refreshVolumes(): void {
    const s = this.settings.current;
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-graphics]'))
      b.setAttribute('aria-checked', String(b.dataset.graphics === s.graphics));
    this.root.querySelector<HTMLElement>('[data-detail-rows]')?.toggleAttribute('hidden', s.graphics !== 'custom');
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-detail]'))
      b.setAttribute('aria-checked', String(s.graphicsCustom[b.dataset.detail as DetailKey] === b.dataset.level));
    const perf = this.root.querySelector<HTMLButtonElement>('[data-performance]');
    if (perf) {
      perf.setAttribute('aria-checked', String(s.performanceMode));
      perf.textContent = `Performance Mode: ${s.performanceMode ? 'On' : 'Off'}`;
    }
    for (const input of this.root.querySelectorAll<HTMLInputElement>('[data-volume]')) {
      const v = s[input.dataset.volume as 'musicVolume' | 'sfxVolume'];
      input.value = String(Math.round(v * 100));
      input.style.setProperty('--val', `${Math.round(v * 100)}%`);
      const out = input.nextElementSibling;
      if (out) out.textContent = `${Math.round(v * 100)}%`;
    }
  }
}
