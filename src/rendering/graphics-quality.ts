/**
 * Graphics quality (owner, 20/12/2026: "better graphics in the settings for mobile and/or desktop so it looks 3D"). A presentation-only preference, read by the fighter
 * renderer; it never touches the simulation, so players on different settings still share one fight.
 *  - `low`: flat fighters, no pose shadow (cheapest, for slow phones);
 *  - `standard`: form shading and the pose shadow;
 *  - `high`: standard plus stronger volume, rim light, a grounding shadow and surface texture (Inferno's lava cracks and gloss).
 * `auto` picks `standard` on phones and other modest devices and `high` elsewhere.
 */
export type GraphicsChoice = 'auto' | 'low' | 'standard' | 'high' | 'custom';
export type GraphicsQuality = 'low' | 'standard' | 'high';

export const GRAPHICS_CHOICES: readonly GraphicsChoice[] = ['auto', 'low', 'standard', 'high', 'custom'];

export function resolveGraphics(choice: GraphicsChoice, lite: boolean): GraphicsQuality {
  if (choice === 'custom') return 'standard';
  return choice === 'auto' ? (lite ? 'standard' : 'high') : choice;
}

/**
 * Per-category detail (owner, 21/12/2026: Shadow, Lighting, Particles, Arena detail, Texture and Animation each Low, Standard or High). A preset fills all six
 * from one level; `custom` uses the player's own six. Performance Mode forces everything Low. Presentation only.
 *  - shadow: pose shadow on the floor (low none, standard soft, high plus contact shadow);
 *  - lighting: form shading and rim light on fighters (low flat);
 *  - particles: how many ability sparks and embers spawn (low about a third);
 *  - arenaDetail: ambient scenery such as Tokyo Streets' rain (low none);
 *  - texture: sharpness of the whole picture, as a share of the screen's pixel ratio (low 0.7, standard 0.85, high full);
 *  - animation: how often ambient scenery moves (low 15 times a second, otherwise every frame).
 */
export type DetailLevel = 'low' | 'standard' | 'high';
export const DETAIL_KEYS = ['shadow', 'lighting', 'particles', 'arenaDetail', 'texture', 'animation'] as const;
export type DetailKey = (typeof DETAIL_KEYS)[number];
export type GraphicsDetail = Record<DetailKey, DetailLevel>;
export const DETAIL_LEVELS: readonly DetailLevel[] = ['low', 'standard', 'high'];

export const presetDetail = (q: DetailLevel): GraphicsDetail => ({
  shadow: q,
  lighting: q,
  particles: q,
  arenaDetail: q,
  texture: q,
  animation: q,
});

export function parseDetail(v: unknown, fallback: GraphicsDetail = presetDetail('standard')): GraphicsDetail {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const out = { ...fallback };
  for (const k of DETAIL_KEYS) if (DETAIL_LEVELS.includes(r[k] as DetailLevel)) out[k] = r[k] as DetailLevel;
  return out;
}

export function resolveDetail(
  choice: GraphicsChoice,
  custom: GraphicsDetail,
  lite: boolean,
  performanceMode: boolean,
): GraphicsDetail {
  if (performanceMode) return presetDetail('low');
  return choice === 'custom' ? custom : presetDetail(resolveGraphics(choice, lite));
}

/** Share of the screen's device pixel ratio the picture is drawn at. */
export const TEXTURE_SCALE: Record<DetailLevel, number> = { low: 0.7, standard: 0.85, high: 1 };
/** The ambient scenery step when Animation is Low, seconds. */
export const LOW_ANIMATION_STEP_S = 1 / 15;

export function parseGraphicsChoice(v: unknown): GraphicsChoice {
  return GRAPHICS_CHOICES.includes(v as GraphicsChoice) ? (v as GraphicsChoice) : 'auto';
}

let current: GraphicsQuality = 'standard';

let detail: GraphicsDetail = presetDetail('standard');
export const graphicsDetail = (): GraphicsDetail => detail;
export const setGraphicsDetail = (d: GraphicsDetail): void => {
  detail = d;
};

export const graphicsQuality = (): GraphicsQuality => current;
export const setGraphicsQuality = (q: GraphicsQuality): void => {
  current = q;
};
