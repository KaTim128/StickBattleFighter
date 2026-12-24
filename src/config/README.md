# src/config

Purpose: the game configuration as data, in layers (built-in, public, local) for the Admin Configuration Manager (TD-194). Owner: Backend, with the Master Developer.

- `game-config.ts`: the `GameConfig` type, cleaning, merging, serialising (pure, also runs in the Worker).
- `settings-registry.ts`: the whitelisted game settings with limits.
- `config-store.ts`: Local Save, checkpoints, restore. Storage only: no network code. Also holds the Local Saves Only marks; publishing reads `publishableLocal()` (TD-397).
- `config-diff.ts`, `config-check.ts`: the review rows and the validation.
- `publish-service.ts`: the Worker handler for Public Save (secrets `ADMIN_TOKEN`, `GITHUB_TOKEN`). `publish-client.ts` is the browser side.
- `published.ts`, `published-library.ts`: the public config the game and server fights use.
- `publish-service.ts` serves two documents, the config and the lore (`DOCS`), each with a fixed file; `publish-client.ts` has `ConfigPublisher` and `LorePublisher`.
