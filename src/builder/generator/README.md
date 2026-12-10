# src/builder/generator

AI Stickman Generator for the admin Stickman Builder (TD-251). Free and offline: a fixed-vocabulary interpreter, no paid service, no network.

- ``src/data/generator/themes.ts`: the vocabulary (themes with a base fighter, look, parts, colours, idle style, minions, sounds and ability recipe pools).
- `archetypes.ts`: parameterised ability recipes, written as ordinary Ability Studio abilities (compiled by the shared engine).
- `design.ts`: description to `Design`; seeded regeneration of one section.
- `edit.ts`: instruction to a plan of exact changes; applying a plan touches only the listed paths.
- `project.ts`: projects, versions, live/AI layer comparison, local storage.
- `generator-pane.ts`: the admin UI.

Owner: Master Developer. Key interface: `generate`, `planEdit`, `applyPlan`, `designToRecords`.
- `../roster-reference.ts`: the permanent visual reference (TD-254). Every generated fighter is built on a roster fighter and named against its nearest roster references; heads are always plain and featureless (no eyes, mouth or mask).
