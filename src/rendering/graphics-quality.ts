/**
 * Graphics quality (owner, 20/12/2026: "better graphics in the settings for mobile and/or desktop so it looks 3D"). A presentation-only preference, read by the fighter
 * renderer; it never touches the simulation, so players on different settings still share one fight.
 *  - `low`: flat fighters, no pose shadow (cheapest, for slow phones);
 *  - `standard`: form shading and the pose shadow;
 *  - `high`: standard plus stronger volume, rim light, a grounding shadow and surface texture (Inferno's lava cracks and gloss).
 * `auto` picks `standard` on phones and other modest devices and `high` elsewhere.
 */
export type GraphicsChoice = 'auto' | 'low' | 'standard' | 'high';
export type GraphicsQuality = 'low' | 'standard' | 'high';

export const GRAPHICS_CHOICES: readonly GraphicsChoice[] = ['auto', 'low', 'standard', 'high'];

export function resolveGraphics(choice: GraphicsChoice, lite: boolean): GraphicsQuality {
  return choice === 'auto' ? (lite ? 'standard' : 'high') : choice;
}

export function parseGraphicsChoice(v: unknown): GraphicsChoice {
  return GRAPHICS_CHOICES.includes(v as GraphicsChoice) ? (v as GraphicsChoice) : 'auto';
}

let current: GraphicsQuality = 'standard';

export const graphicsQuality = (): GraphicsQuality => current;
export const setGraphicsQuality = (q: GraphicsQuality): void => {
  current = q;
};
