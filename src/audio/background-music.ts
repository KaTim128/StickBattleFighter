import { publishedAssets } from '../assets/published-assets';
import { type AudioTrackDef, BATTLE_MUSIC, HIDE_SEEK_MUSIC, MENU_MUSIC } from '../data/audio/music';
import { customSounds } from './custom-sounds';
import { AudioClip } from './music';

/**
 * Background audio (owner, 23/12/2026): the looping tracks the game plays, each a slot under Background Audio in the Admin Console. A slot holds an
 * administrator's own file (this device's draft, or the published one) or nothing, in which case the built-in track plays.
 */
export const DEFAULT_ARENA_MUSIC = 'japanese-boss';

export interface BackgroundSlot {
  readonly id: string;
  readonly label: string;
  readonly builtIn: AudioTrackDef;
}

const PUBLISHED_WAIT_MS = 4000;
export const ARENA_MUSIC_SLOT = 'music-arena';
export const MENU_MUSIC_SLOT = 'music-menu';
export const HOUSE_MUSIC_SLOT = 'music-house';
/** One arena's own track, over the default for every arena. */
export const arenaMusicSlot = (arenaId: string): string => `${ARENA_MUSIC_SLOT}-${arenaId}`;

const builtInArenaTrack = (music: string | undefined): AudioTrackDef =>
  BATTLE_MUSIC[music ?? DEFAULT_ARENA_MUSIC] ?? BATTLE_MUSIC[DEFAULT_ARENA_MUSIC]!;

export const BACKGROUND_SLOTS: readonly BackgroundSlot[] = [
  { id: ARENA_MUSIC_SLOT, label: 'Default arena music (every arena)', builtIn: builtInArenaTrack(undefined) },
  { id: MENU_MUSIC_SLOT, label: 'Menu music', builtIn: MENU_MUSIC },
  { id: HOUSE_MUSIC_SLOT, label: 'Hide and Seek music', builtIn: HIDE_SEEK_MUSIC },
];

/** A looping track that plays the first of its slots that holds a file, and the built-in track when none does. Decided when it is first loaded. */
export class SlotClip {
  private current: AudioTrackDef;
  private loading: Promise<AudioBuffer | null> | null = null;

  constructor(
    private readonly slots: readonly string[],
    private readonly builtIn: AudioTrackDef,
  ) {
    this.current = builtIn;
  }

  get def(): AudioTrackDef {
    return this.current;
  }

  load(ctx: BaseAudioContext): Promise<AudioBuffer | null> {
    this.loading ??= this.open(ctx);
    return this.loading;
  }

  private async open(ctx: BaseAudioContext): Promise<AudioBuffer | null> {
    // A published track may still be on its way; a slow connection only delays the music so long.
    await Promise.race([publishedAssets(), new Promise((done) => setTimeout(done, PUBLISHED_WAIT_MS))]);
    const own = this.slots.map((id) => customSounds().get(id)).find((c) => c !== null);
    if (own) {
      try {
        const buffer = await ctx.decodeAudioData(await own.blob.arrayBuffer());
        // The whole file loops; its saved volume scales the level the built-in track plays at.
        this.current = { ogg: '', mp3: '', level: this.builtIn.level * own.entry.volume };
        return buffer;
      } catch (e) {
        console.warn('A replacement track could not be decoded; the built-in one plays.', e);
      }
    }
    return new AudioClip(this.builtIn).load(ctx);
  }
}

/** The music of a fight in this arena: its own slot, then (for an arena with no track of its own) the default slot, then the built-in track. */
export function arenaClip(arena: { id: string; music?: string }): SlotClip {
  const custom = arena.music !== undefined && arena.music !== DEFAULT_ARENA_MUSIC;
  const slots = custom ? [arenaMusicSlot(arena.id)] : [arenaMusicSlot(arena.id), ARENA_MUSIC_SLOT];
  return new SlotClip(slots, builtInArenaTrack(arena.music));
}
