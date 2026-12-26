/**
 * The admin asset gallery and the Background Audio cards (owner, 23/12/2026). Putting a gallery file into a slot goes through that slot's own upload,
 * so limits, history and Public Save work exactly as for a fresh file, and the gallery keeps its copy.
 */
import { KIT_SLOTS } from '../abilities/ability-def';
import { ABILITY_KITS } from '../abilities/kits';
import { type GalleryItem, type GalleryKind, gallery } from '../assets/gallery';
import { IMAGE_SLOTS, images } from '../assets/image-store';
import { ARENA_MUSIC_SLOT, arenaMusicSlot, BACKGROUND_SLOTS } from '../audio/background-music';
import { customSounds, SOUND_LIMITS } from '../audio/custom-sounds';
import { trackUrl } from '../audio/music';
import { soundCatalogue } from '../audio/sound-catalogue';
import { abilityPictureSlot } from '../characters/ability-text-fields';
import { BUILT_IN_LIBRARY } from '../characters/library';
import { allPlayableFighters } from '../characters/roster';
import { MENU_ARENAS } from '../data/arenas/menu-arenas';
import type { AudioTrackDef } from '../data/audio/music';
import { gameConfirm } from '../interface/game-dialog';

/** Run a change, then show its message and redraw. */
export type Run = (change: () => Promise<string>) => void;

export interface Choice {
  readonly id: string;
  readonly label: string;
}

/** Every background track that can be replaced: the three built in, then one per arena over the default. */
export function backgroundChoices(): (Choice & { readonly builtIn: AudioTrackDef })[] {
  const fallback = BACKGROUND_SLOTS.find((s) => s.id === ARENA_MUSIC_SLOT)!.builtIn;
  return [
    ...BACKGROUND_SLOTS,
    ...MENU_ARENAS.map((a) => ({
      id: arenaMusicSlot(a.id),
      label: `${a.name} only (else the default arena music)`,
      builtIn: fallback,
    })),
  ];
}

/** Where a gallery file of this kind can be used. */
export function slotChoices(kind: GalleryKind): Choice[] {
  if (kind === 'sound')
    return [
      ...backgroundChoices().map((s) => ({ id: s.id, label: `Background Audio: ${s.label}` })),
      ...soundCatalogue().flatMap((g) =>
        g.rows.map((r) => ({ id: r.id, label: `${g.title}: ${r.uses.join(', ') || r.id}` })),
      ),
    ];
  return [
    ...IMAGE_SLOTS.map((s) => ({ id: s.id, label: `${s.group}: ${s.label}` })),
    ...allPlayableFighters(BUILT_IN_LIBRARY).flatMap((f) =>
      KIT_SLOTS.filter((slot) => ABILITY_KITS[f.abilityKit ?? '']?.[slot]).map((slot) => ({
        id: abilityPictureSlot(f.id, slot),
        label: `${f.displayName}: ${slot === 'ult' ? 'ultimate' : `ability ${slot.slice(1)}`} picture`,
      })),
    ),
  ];
}

/** Put a gallery file into a slot. */
export async function useInSlot(item: GalleryItem, slot: string): Promise<string> {
  const file = await gallery().file(item.id);
  if (!file) throw new Error('That file is no longer in the gallery.');
  if (item.kind === 'sound') await customSounds().upload(slot, file);
  else await images().upload(slot, file);
  return `${item.name} is now used for ${slot}.`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(label: string, act: () => void, cls: string): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', act);
  return b;
}

function options(select: HTMLSelectElement, first: string, choices: readonly Choice[]): void {
  select.append(new Option(first, ''), ...choices.map((c) => new Option(c.label, c.id)));
}

/** "From gallery…" beside a slot's own upload button; null while the gallery holds nothing of that kind. */
export function gallerySelect(kind: GalleryKind, slot: string, run: Run): HTMLSelectElement | null {
  const items = gallery().items(kind);
  if (!items.length) return null;
  const select = el('select', 'ac-gallery-pick');
  select.setAttribute('aria-label', `Choose from the gallery for ${slot}`);
  options(
    select,
    'From gallery…',
    items.map((i) => ({ id: i.id, label: i.name })),
  );
  select.addEventListener('change', () => {
    const item = items.find((i) => i.id === select.value);
    if (item) run(() => useInSlot(item, slot));
  });
  return select;
}

/** Files already saved as drafts before the gallery existed (or restored from history) are copied in, so none is lost by replacing it. */
export async function collectDrafts(): Promise<void> {
  for (const id of customSounds().ids()) {
    const c = customSounds().get(id);
    if (c) await gallery().add(c.blob, c.entry.name);
  }
  for (const slot of images().slotIds())
    for (const v of images().slot(slot).history) {
      const blob = await images().versionBlob(slot, v.id);
      if (blob) await gallery().add(blob, v.name);
    }
}

/** Object URLs of gallery files, made once and reused while the console redraws. */
const urls = new Map<string, string>();

async function urlOf(id: string): Promise<string | null> {
  const had = urls.get(id);
  if (had) return had;
  const file = await gallery().file(id);
  if (!file) return null;
  const url = URL.createObjectURL(file);
  urls.set(id, url);
  return url;
}

export function galleryPane(body: HTMLElement, note: string, run: Run): void {
  body.append(
    el(
      'p',
      'ac-line',
      'Every picture and sound you import or upload is kept here, in this browser. Listen, look, download, or use one for a slot. Using a file copies it into the slot; removing it here changes nothing in the game.',
    ),
  );
  if (note) body.append(el('p', 'ac-line ac-gallery-note', note));
  const picker = el('input', 'ac-gallery-import');
  picker.type = 'file';
  picker.multiple = true;
  picker.accept = ['image/png', 'image/jpeg', 'image/webp', ...SOUND_LIMITS.types].join(',');
  picker.addEventListener('change', () => {
    const files = [...(picker.files ?? [])];
    run(async () => {
      let saved = 0;
      for (const f of files) if (await gallery().add(f)) saved++;
      return `${saved} of ${files.length} file${files.length === 1 ? '' : 's'} saved to the gallery.`;
    });
  });
  const label = el('label', 'ac-line', 'Import files ');
  label.append(picker);
  body.append(label);

  const list = el('div', 'ac-scroll ac-gallery');
  const items = gallery().items();
  if (!items.length) list.append(el('p', 'ac-line', 'Nothing saved yet.'));
  const slots = { picture: slotChoices('picture'), sound: slotChoices('sound') };
  for (const item of items) {
    const card = el('div', 'ac-item ac-gallery-item');
    card.dataset.kind = item.kind;
    const head = el('div', 'ac-row');
    head.append(
      el('strong', 'ac-gallery-name', item.name),
      el('span', 'ac-small', `${item.kind === 'sound' ? 'Sound' : 'Picture'} · ${(item.size / 1024).toFixed(0)} KB`),
    );
    const view = item.kind === 'sound' ? el('audio') : el('img', 'ac-gallery-thumb');
    if (view instanceof HTMLAudioElement) {
      view.controls = true;
      view.preload = 'metadata';
    } else view.alt = item.name;
    const download = el('a', 'ac-btn ac-gallery-download', 'Download');
    download.download = item.name;
    void urlOf(item.id).then((u) => {
      if (!u) return;
      view.src = u;
      download.href = u;
    });
    const target = el('select', 'ac-gallery-slot');
    target.setAttribute('aria-label', `Where to use ${item.name}`);
    options(target, 'Use for…', slots[item.kind]);
    target.addEventListener('change', () => {
      if (target.value) run(() => useInSlot(item, target.value));
    });
    const actions = el('div', 'ac-row');
    actions.append(
      target,
      download,
      button(
        'Remove',
        () => {
          void gameConfirm(`Remove ${item.name} from the gallery? Anything already using it keeps its own copy.`, {
            title: 'Remove from gallery',
            confirmLabel: 'Remove',
            danger: true,
          }).then((ok) => {
            if (ok)
              run(() =>
                gallery()
                  .remove(item.id)
                  .then(() => `${item.name} was removed from the gallery.`),
              );
          });
        },
        'ac-btn ac-gallery-remove',
      ),
    );
    card.append(head, view, actions);
    list.append(card);
  }
  body.append(list);
}

/** The Background Audio group at the top of the Sounds page. */
export function backgroundAudio(run: Run): HTMLDetailsElement {
  const details = el('details', 'ac-sound-group ac-background-audio');
  details.open = true;
  const choices = backgroundChoices();
  details.append(el('summary', 'ac-line', `Background Audio (${choices.length})`));
  const store = customSounds();
  for (const choice of choices) {
    const custom = store.entry(choice.id);
    const published = store.publishedEntry(choice.id);
    const card = el('div', 'ac-item ac-sound');
    card.dataset.sound = choice.id;
    const head = el('div', 'ac-row');
    head.append(
      el('strong', 'ac-sound-id', choice.label),
      el('span', 'ac-small', custom ? `Custom: ${custom.name}` : published ? 'Published track' : 'Built-in track'),
    );
    const player = el('audio');
    player.controls = true;
    player.preload = 'none';
    const own = store.get(choice.id);
    const key = own ? `${choice.id}:${own.entry.at}:${own.entry.name}` : '';
    if (own) {
      const url = urls.get(key) ?? URL.createObjectURL(own.blob);
      urls.set(key, url);
      player.src = url;
    } else player.src = trackUrl(choice.builtIn, (t) => new Audio().canPlayType(t));
    const file = el('input', 'ac-sound-file');
    file.type = 'file';
    file.accept = SOUND_LIMITS.types.join(',');
    file.hidden = true;
    file.addEventListener('change', () => {
      const f = file.files?.[0];
      if (f) run(() => store.upload(choice.id, f).then(() => `Uploaded ${f.name} for ${choice.label}.`));
    });
    const actions = el('div', 'ac-row');
    actions.append(
      file,
      button(custom ? 'Replace' : 'Upload', () => file.click(), 'ac-btn ac-sound-upload'),
    );
    const pick = gallerySelect('sound', choice.id, run);
    if (pick) actions.append(pick);
    if (custom) {
      const vol = el('input', 'ac-sound-volume');
      vol.type = 'range';
      vol.min = '0';
      vol.max = String(SOUND_LIMITS.maxVolume);
      vol.step = '0.05';
      vol.value = String(custom.volume);
      vol.setAttribute('aria-label', `Volume of ${choice.label}`);
      vol.addEventListener('change', () => store.setVolume(choice.id, Number(vol.value)));
      actions.append(
        vol,
        button(
          'Reset',
          () => run(() => store.reset(choice.id).then(() => `${choice.label} is back to what every player hears.`)),
          'ac-btn ac-sound-reset',
        ),
      );
    }
    card.append(head, player, actions);
    details.append(card);
  }
  return details;
}
