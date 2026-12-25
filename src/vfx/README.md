# src/vfx
**Owner:** Rendering Specialist (2D) (timing from Animation, impact profiles from Combat). Pooled particles, trails, decals, flashes, screen shake, hit-stop visuals, ultimate overlays. Presentation targets PRS-1..11 (spec §11.2).

`spell-vfx.ts` draws the spells named by `MagicLook.spell` (TD-414): what gathers in the hand, the shot, its burst and its floor mark.

`volume-layer.ts` draws every material's shapes in one shader (TD-426); `element-fx.ts` picks them by `palette.matter`; `water-sheet.ts` and `water-vfx.ts` draw large bodies of water as curved sheets; `time-vfx.ts` draws Chronos's clockwork.

- `crystal-growth.ts`: stones that rise out of the floor at any angle. `water-floor.ts`: all standing water as one surface.
