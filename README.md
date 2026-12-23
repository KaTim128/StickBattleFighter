# Stickman Arena

An original, browser-based **2D top-down, real-time arena fighting game**. Fighters move freely across the arena (up, down, left, right), fight with one melee attack, three unique abilities and an ultimate, and use the furniture around them as cover, weapons and obstacles.

**Play it:** <https://katim128.github.io/StickBattleFighter/> (GitHub Pages preview, built from every push to the deploy branch)

| | |
|---|---|
| **Genre** | Free-movement 2D arena fighter, single player vs AI, online rooms, tournaments |
| **Platforms** | Desktop browsers first; phones and tablets with an on-screen joystick and five combat buttons |
| **Language / build** | TypeScript (strict), Vite |
| **Rendering / physics** | PixiJS 8 (all art is drawn in code, no sprite sheets), Rapier 2D |
| **Backend** | Cloudflare Worker + Durable Objects (online rooms, authoritative fight simulation, admin publishing) |
| **Quality gates** | Biome lint, `tsc`, about 2,700 Vitest tests (unit, integration, balance), Playwright end-to-end on desktop and mobile emulation |

## Features

- **20+ original fighters**, each with its own rig, animation set, three abilities, a fourth/fifth variant and an ultimate: fire, shadow, stone, ink, time, mind, sound and machine themes, plus summoners and shape-shifters.
- **One shared combat engine** for every fighter and mode: hit detection, blocking, dodging, clashes, stagger, knockdown, ultimates meter, and a data-driven ability framework with 40 delivery types (beams, projectiles, novas, dashes, summons, grabs and more).
- **Interactive arenas**: office, house, training yard and colosseum, with breakable and throwable furniture, walls, doors and cover.
- **Game modes**: 1 vs 1 Battle (fight or spectate), Tournament (brackets, seeding, statistics), Open Zone practice, 2 vs 2, 3 vs 3 Tag Team, Hide and Seek, Zombie Survival, Parkour, and a tutorial.
- **Online play**: room codes, 1 vs 1, 2 vs 2, Tag Team and Open Zone on an authoritative server that runs the same simulation as the client.
- **Admin Console** (token protected on the server): edit stats, abilities, descriptions, AI brains and presentation per fighter; review changes against the published version; Local Save on the device, Public Save as a reviewed commit to this repository; version history and restore; image and audio asset management; a Stickman Builder for custom fighters.
- **AI opponents** with difficulty levels, personalities, cooldown planning, cover and furniture use, and aim prediction.

## Architecture

```
src/
  abilities/    Ability framework: definitions, caster, world (all delivery types), kits
  ai/           Fighter brain, navigation grid, difficulty and personalities
  animation/    Skeleton, clips, procedural poses, state animator
  app/          Bootstrap, scenes (fight arena, abilities, summons, clash...), settings
  admin/        Admin Console: workspaces, config manager, publishing gate
  builder/      Stickman Builder: parts, custom fighters and abilities, animation editor
  combat/       Combatant state machine, damage, stamina, defence rules
  config/       Game configuration document: overrides, store, diff, publish client and service
  data/         Data-driven content: fighters, abilities, arenas, objects, audio, presentation
  environment/  Props, walls, doors, breakables, arena construction
  input/        Keyboard, pointer and touch devices behind one intent layer
  interface/    Front end screens, HUD, menus, lobby, tutorial UI
  modes/        Tournament, team, hide and seek, parkour, survival orchestration
  online/       Protocol, room rules, authoritative fight simulation, client
  physics/      Rapier world, character movement, climbing
  rendering/    Stickman and premium models drawn with PixiJS graphics
  vfx/          Ability and impact effects
backend/worker/ Cloudflare Worker: rooms (Durable Object), publish service, GitHub commit API
tests/          unit, integration (scene harness), e2e (Playwright)
docs/           Architecture overview, design sheets, workflow, QA and reference notes
```

Key design rules (see [`docs/ARCHITECTURE_OVERVIEW.md`](docs/ARCHITECTURE_OVERVIEW.md) and [`TECHNICAL_DECISIONS.md`](TECHNICAL_DECISIONS.md)):

- **Data first.** Fighters, abilities, arenas and settings live in `src/data/` and are validated; shared engines contain no per-fighter branches where data fits.
- **Simulation vs presentation.** Gameplay runs on a fixed step; rendering and VFX only read state. The same scene code runs in the browser and inside the server's Durable Object, versioned by `PROTOCOL_VERSION`.
- **Input isolation.** Only `src/input/` touches devices; everything else consumes intents.
- **Server trust boundary.** Publishing needs a server-side admin token; the client never decides anything that is published.

## Getting started

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev          # game at http://localhost:5173
npm run typecheck    # TypeScript (app and tooling configs)
npm run lint         # Biome (npm run format to fix)
npm test             # Vitest: unit, integration and balance tests
npm run build        # typecheck + production build into dist/
npx playwright install chromium   # once per machine
npm run e2e          # Playwright end-to-end (desktop and mobile emulation)
```

Useful query parameters: `?scene=engine-check` (engine check), `?tutorial`, `?lobby` (online), a backquote key press opens the debug overlay.

### Online server (optional, for local testing)

```bash
cd backend/worker
npm install --legacy-peer-deps
npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*'
```

See [`backend/worker/README.md`](backend/worker/README.md) for secrets (`ADMIN_TOKEN`, `GITHUB_TOKEN`), deployment and the publish routes. Secrets are never stored in the repository.

## Deployment

- **Game (GitHub Pages):** `.github/workflows/deploy-pages.yml` builds and publishes on every push to the deploy branch.
- **Worker:** the Pages workflow runs `.github/workflows/deploy-worker.yml` right after the new page is live, so the old version stays playable while an update builds (needs the `CLOUDFLARE_API_TOKEN` repository secret).
- **CI:** `.github/workflows/ci.yml` runs lint, type checks, tests and the build.

## Documentation

| Document | Purpose |
|---|---|
| [`STICKMAN_ARENA_MASTER_SPEC.md`](STICKMAN_ARENA_MASTER_SPEC.md) | Requirements, invariants and open questions |
| [`docs/ARCHITECTURE_OVERVIEW.md`](docs/ARCHITECTURE_OVERVIEW.md) | How the systems fit together |
| [`TECHNICAL_DECISIONS.md`](TECHNICAL_DECISIONS.md) | Architecture decision log (TD entries) |
| [`docs/project/`](docs/project/) | Project management records: progress, roadmap, plans, handoff, traceability |
| [`TESTING_CHECKLIST.md`](TESTING_CHECKLIST.md) | Verification checklist |
| [`docs/design/`](docs/design/) | Control scheme, fighter and arena design sheets, style guides |
| [`docs/workflow/`](docs/workflow/) | Development workflow and system ownership |

## Originality and boundaries

All characters, art, names and audio are original. Reference games and videos inform presentation and feel only; nothing is copied. Stickman Arena is not affiliated with any franchise.
