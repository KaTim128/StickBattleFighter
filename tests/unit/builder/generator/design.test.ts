import { describe, expect, it } from 'vitest';
import { soundIds } from '../../../../src/audio/sound-board';
import { compileAbility } from '../../../../src/builder/custom-ability';
import { ABILITY_SLOTS } from '../../../../src/builder/custom-fighter';
import { type ArchetypeId, RECIPES } from '../../../../src/builder/generator/archetypes';
import { detectTheme, generate, regenerateSection, tokens } from '../../../../src/builder/generator/design';
import { BUILT_IN_LIBRARY } from '../../../../src/characters/library';
import { THEMES } from '../../../../src/data/generator/themes';

const IDS = {
  a1: 'cab-t-a1',
  a2: 'cab-t-a2',
  a3: 'cab-t-a3',
  a4: 'cab-t-a4',
  a5: 'cab-t-a5',
  ult: 'cab-t-ult',
} as const;

describe('generator design', () => {
  it('every recipe makes a valid ability that compiles to the shared engine', () => {
    const ids = Object.keys(RECIPES) as ArchetypeId[];
    for (const id of ids) {
      const a = RECIPES[id]({
        id: 'cab-x',
        name: 'Test',
        colour: 0xff0000,
        minion: 'zombie-walker',
        sounds: ['fire-charge', 'fire-whoosh', 'fire-burst-small'],
      });
      expect(a.status).toBe('ready');
      expect(compileAbility(a).id).toBeTruthy();
    }
  });

  it('every theme uses real sounds, real bases and known recipes', () => {
    const sounds = new Set(soundIds());
    for (const t of THEMES) {
      for (const triple of Object.values(t.sounds))
        for (const s of triple) expect(sounds.has(s), `${t.id} ${s}`).toBe(true);
      expect(t.bases.some((b) => BUILT_IN_LIBRARY.characters[b]?.capabilities.isPlayable)).toBe(true);
      for (const slot of ABILITY_SLOTS) for (const a of t.slots[slot]) expect(RECIPES[a], `${t.id} ${a}`).toBeTruthy();
    }
  });

  it('turns a description into a whole fighter with six real abilities', () => {
    const r = generate(
      'A hunched zombie with a red cape that infects enemies and summons a horde',
      7,
      BUILT_IN_LIBRARY,
      IDS,
    );
    expect(r.design.theme).toBe('zombie');
    expect(r.design.animation.idle).toBe('proc.idle.crawler');
    expect(r.design.appearance.parts.cape).toBeTruthy();
    expect(ABILITY_SLOTS.map((s) => r.design.abilities[s].id)).toEqual(Object.values(IDS));
    expect(new Set(Object.values(r.design.abilities).map((a) => a.name)).size).toBe(6);
  });

  it('is deterministic per seed and varies between seeds', () => {
    const a = generate('a vampire lord', 1, BUILT_IN_LIBRARY, IDS).design;
    const b = generate('a vampire lord', 1, BUILT_IN_LIBRARY, IDS).design;
    const c = generate('a vampire lord', 99, BUILT_IN_LIBRARY, IDS).design;
    expect(b).toEqual(a);
    expect(JSON.stringify(c)).not.toBe(JSON.stringify(a));
  });

  it('says plainly when it does not understand', () => {
    const r = generate('a flibbertigibbet from outer glorp', 3, BUILT_IN_LIBRARY, IDS);
    expect(r.notes.join(' ')).toMatch(/No theme word was recognised/);
    expect(r.unrecognised).toContain('flibbertigibbet');
    expect(detectTheme(tokens('zombies and ghouls')).theme.id).toBe('zombie');
  });

  it('regenerating one section leaves the others untouched', () => {
    const d = generate('a fire demon', 5, BUILT_IN_LIBRARY, IDS).design;
    const ab = regenerateSection(d, 'abilities', 11, IDS);
    expect(ab.appearance).toEqual(d.appearance);
    expect(ab.attributes).toEqual(d.attributes);
    expect(ab.animation).toEqual(d.animation);
    const ap = regenerateSection(d, 'appearance', 11, IDS);
    expect(ap.abilities).toEqual(d.abilities);
    const an = regenerateSection(d, 'animation', 11, IDS);
    expect(an.animation.idle).not.toBe(d.animation.idle);
    expect(an.appearance).toEqual(d.appearance);
    const st = regenerateSection(d, 'statistics', 11, IDS);
    expect(st.abilities).toEqual(d.abilities);
  });
});

describe('look words', () => {
  it('colours the body and the part it names ("a green zombie with a red cape")', () => {
    const d = generate('a green zombie with a red cape', 2, BUILT_IN_LIBRARY, IDS).design;
    expect(d.appearance.skinColour).toBe(0x4f9d4b);
    expect(d.appearance.parts.cape!.cloth).toBe(0xc0392b);
  });
});
