/**
 * Character finishers (owner, 10/12/2026): when a fighter knocks out another fighter, the one who falls goes out in the winner's own way (Inferno chars them, Necro
 * consumes them in dark energy, Titan crushes the ground under them...). One entry per fighter. Plain numbers so the Game Config settings registry can edit them
 * (enable, length, strength, volume, and which look and sound it uses: replace one fighter's finisher with another's); the looks and the sounds are numbered from 1 in
 * the order of the two lists below.
 */
export const FINISHER_STYLES = [
  'charred', // 1  Inferno: engulfed in flames, left a charred husk, then ash
  'void', // 2  Necro: drawn into a spiral of dark energy
  'crush', // 3  Titan: flattened into the cracked ground
  'vampire', // 4  Vesper: drained pale while bats burst out of the body
  'swarm', // 5  Gutrot: dragged under by a zombie horde
  'statue', // 6  Goliath: rusts into a bronze statue that cracks apart
  'light', // 7  Aerion: lifted into a column of light
  'shock', // 8  Voltar: electrocuted, blackened and scattered in sparks
  'mind', // 9  Psion: held in a spinning ring of thought, then imploded
  'sand', // 10 Chronos: glitches, then runs out like sand
  'overload', // 11 Geargrind: overheats and bursts apart in sparks and smoke
  'riddled', // 12 DX07: a rattle of muzzle flashes
  'slashed', // 13 Kenshiro: three clean cuts and a fall of petals
  'confetti', // 14 Magix: turned into a card trick that pops into confetti
  'crystal', // 15 Prismor: crystallised, then shattered
  'marsh', // 16 Rawa: bound by vines and pulled into the mud
  'resonance', // 17 Reson: shaken apart by rings of sound
  'vanish', // 18 Shroud: gone in a plume of black smoke
  'toxic', // 19 Vexoris: melts in a bubbling green gas
  'ink', // 20 Kurojin: runs into a pool of ink
  'pummel', // 21 Bohemeth: a rapid barrage of blows, then a knock-out burst
  'petrify', // 22 Brock: turned to grey stone by cracking ground, then crumbled to rubble
  'heartbreak', // 23 Crazella: flushes pink, cracks like a heart and bursts into a shower of petals
  'drown', // 24 Aquaris: a rising column of water lifts the loser, then bursts into spray
  'pinned', // 25 Dr. Puncture: needle glints at pressure points one by one, the body locks stiff, then goes limp and fades in a teal ring
  'stampede', // 26 Kahrok: the ground shakes and dust rolls in, a bison's shape thunders over the loser, then the dust settles
  'doorway', // 27 Riftwalker: a portal opens under the loser, rings of cyan light climb them and they are drawn down and away
  'starfall', // 28 Sorcerer: a circle of symbols opens underfoot, motes of light stream down onto the loser, who brightens and breaks up into stars
  'manyfaces', // 29 Mimic: the loser is wrenched through shapes not their own, then crumples small and is gone
  'shackled', // 30 Hexon: a hex opens underfoot, golden bands climb the body and drag it down into the seal
  'jade', // 31 Spiritual Monk: a seal of jade opens underfoot, a sphere closes round the loser and lifts them, and it breaks with nobody in it
  'umbra', // 32 Zanei: the loser's own shadow comes loose from the floor, winds up round them and pulls them down into it
] as const;

export type FinisherStyle = (typeof FINISHER_STYLES)[number];

/** The sounds a finisher can use, in the same order as the looks: each has its own recipe in the sound board (`fin-<name>`). */
export const FINISHER_SOUNDS: readonly string[] = FINISHER_STYLES.map((s) => `fin-${s}`);

export interface FinisherSetting {
  /** 1 = plays, 0 = the usual fade. */
  enabled: number;
  /** How long the finisher lasts, seconds. Always inside the time before a fighter gets back up, and only drawn: it never holds up a match result. */
  durationS: number;
  /** How strong the effects are (particles, shake), 1 = as designed. */
  intensity: number;
  /** Sound volume, 1 = as designed. */
  volume: number;
  /** Which look (1-based, `FINISHER_STYLES`). */
  style: number;
  /** Which sound (1-based, `FINISHER_SOUNDS`). */
  sound: number;
}

export const FINISHER_MIN_S = 1;
/** A finisher starts this long after the fall begins (the body is down) and must be over before an open-zone fighter gets back up (3 s after the knock-out). */
export const FINISHER_DELAY_S = 0.3;
export const FINISHER_MAX_S = 2.6;

const entry = (n: number): FinisherSetting => ({
  enabled: 1,
  durationS: 2.2,
  intensity: 1,
  volume: 1,
  style: n,
  sound: n,
});

/** Character id → the finisher that fighter performs. A fighter without an entry (training dummy, custom builds, minions) uses the usual fade. */
export const FINISHERS: Record<string, FinisherSetting> = {
  inferno: entry(1),
  necro: entry(2),
  rampage: entry(3),
  vesper: entry(4),
  gutrot: entry(5),
  goliath: entry(6),
  aerion: entry(7),
  voltar: entry(8),
  psion: entry(9),
  chronos: entry(10),
  geargrind: entry(11),
  gunsmith: entry(12),
  kenshiro: entry(13),
  magix: entry(14),
  prismor: entry(15),
  rawa: entry(16),
  reson: entry(17),
  shroud: entry(18),
  vexoris: entry(19),
  inkmaster: entry(20),
  bohemeth: entry(21),
  quarrion: entry(22),
  crazella: entry(23),
  aquaris: entry(24),
  puncture: entry(25),
  sorcerer: entry(28),
  mimic: entry(29),
  kahrok: entry(26),
  riftwalker: entry(27),
  wraithwitch: entry(30),
  spiritualmonk: entry(31),
  zanei: entry(32),
};

/** The finisher of the winner `characterId` as it is now configured, or null when it has none or it is switched off. */
export function finisherFor(characterId: string): FinisherSetting | null {
  const f = FINISHERS[characterId];
  return f && f.enabled >= 0.5 ? f : null;
}

/** The look a setting names (out of range numbers are clamped, so a bad value never breaks a fight). */
export function styleOf(f: FinisherSetting): FinisherStyle {
  const i = Math.min(FINISHER_STYLES.length, Math.max(1, Math.round(f.style))) - 1;
  return FINISHER_STYLES[i]!;
}

export function soundOf(f: FinisherSetting): string {
  const i = Math.min(FINISHER_SOUNDS.length, Math.max(1, Math.round(f.sound))) - 1;
  return FINISHER_SOUNDS[i]!;
}
