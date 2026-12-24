# src/admin
**Owner:** Master Developer (tooling). The Character Editor (`admin.html`, TD-039): a local, validated editor for character JSON with an animation and hit-area preview. Nothing is published from it: export the JSON and commit it. Server-side admin tooling arrives with the backend (Phase 14, REQ-BE-4).

**Try in game** saves the draft locally and opens it in the training yard; the **Opponent** selector (owner, 12/11/2026, admin preview only) picks who it fights, any built-in character (`?opponent=<id>`).

- `config-manager.ts`: the Game Config tab (Local Save, review, Public Save, restore). Local Save never calls the network (TD-194).

- `publish-gate.ts`: the one Public Save gate (review, confirm, PUBLISH, token) used for both the game config and the lore (TD-196). Layout for phones is in `index.html` (`.admin-console` media queries).

- `config-pages.ts` (pure page model for Game Configuration), `help-text.ts` (plain-language notes) and `workspaces.ts` (sidebar workspaces) drive the paged console (TD-267). `config-manager.ts` now shows one page at a time and keeps unsaved typing in a draft across pages.

- `local-saves.ts` (categories and search, pure) and `change-picker.ts` (tick-box list) drive Review Changes and Local Saves Only (TD-397).
