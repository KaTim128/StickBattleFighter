# 3D figures (TD-411)

**Purpose:** draws fighters from detailed bodies inside the existing Pixi scene: stickmen and what they hold as flat 2D ink art (TD-424), animals as solid, lit bodies (TD-419). Presentation only: the fight never reads it.

- `figure-model.ts`: reads a baked body (`assets/models/<body style>.bin`), asks for one the first time it is needed and keeps it. Tests and the online server fetch none, so they draw the flat figure.
- `load-models.ts`: fetches and unpacks the files in the browser. Every file in `assets/models/` is found by its name.
- `flat-colours.ts`: repaints a stickman's body in its few main colours when it is loaded. `thin-body.ts`: the light version of a body for phones, and its shadow (TD-423).
- `figure-pose.ts`: turns the 2D skeleton the game already solves into 3D bones. Fists and head land exactly where that skeleton puts them; the head stays level.
- `figure-mesh.ts`: the Pixi object that draws a body (outline, body, flames) with depth, and its fists again over a held weapon. `DRAWN` and `MODELLED` are the two looks.
- `rabbit-pose.ts`: Magix's rabbit, an animal with its own joints and hop (and its flat drawing).

**The flat drawing still shows** when lighting is Low, while a body is loading or fails to load, for custom looks (Builder parts, changed colours), and for the styles in `FLAT` (`scripts/models/bake.mjs`): only the Bohemeth skeleton.

## Animals (TD-419)

`beast-mesh.ts` draws Mimic's animals and the Ancient Bison from ready-made joints: `../beast-skeleton.ts` for the animals, `bison-rig.ts` for the bison. `cast-models.ts` names the models a kit needs. Bodies: `scripts/models/beast.mjs`, `bison.mjs`.

The painted light and the outline come from `../painted-light.ts` (TD-416).

## Changing or adding a body

1. Fighters are built from their stored look: `PREMIUM_SKINS` in `premium-model.ts` → `scripts/models/roster.mjs`, with shared pieces (skirts, hoods, boots, capes, feathers) in `parts.mjs`. A new option on a skin needs its shape there. Hand-made bodies (`inferno.mjs`, `rabbit.mjs`) are listed in `OWN` in `bake.mjs`.
2. Run `node scripts/models/bake.mjs [style ...]` and commit the changed `.bin` files.
3. Compare idle, walk, every strike and every ability with the flat figure side by side.
4. Raise `STRIP_RENDERER_VERSION` (`strip-cache.ts`) so stored select-screen pictures are drawn again.
5. Run `tests/unit/rendering/figure3d.test.ts`: it holds every joint of every fighter to the original movements.

## Held items

`scripts/models/props.mjs` holds every item, lying along +x, and bakes them into one file (`node scripts/models/bake.mjs props`). `held-items.ts` says where each piece lies and `prop-rack.ts` hands out the meshes. The flat drawing remains the fallback, so an item needs both.

**Owner:** Rendering.
