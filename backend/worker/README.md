# backend/worker
**Owner:** Backend Specialist. The online rooms server (TD-188): a Cloudflare Worker routes `POST /api/rooms` and `GET /api/rooms/:code/ws`; one Durable Object (`RoomObject`) per room holds the lobby. Lobby rules live in `src/online/room.ts`; message types in `src/online/protocol.ts`.

Local test: `npm i --legacy-peer-deps`, then `npx wrangler dev --local --port 8798` (set `ALLOWED_ORIGIN` in `wrangler.toml` to `*` for local use only). Typecheck: `npx tsc --noEmit`.

**Deployed 02/12/2026 (owner request)** at `https://stickman-arena-online.stickman-arena-online.workers.dev`, `ALLOWED_ORIGIN = https://katim128.github.io`. Redeploy only at the owner's request: `npx wrangler deploy` from this folder with `CLOUDFLARE_API_TOKEN` set in the environment (never in files). The Pages build points at it through `VITE_ONLINE_URL` in `.github/workflows/deploy-pages.yml`.

Free plan only: SQLite-backed Durable Object (`new_sqlite_classes`), hibernating WebSockets, one alarm per room, rooms close after 60 s idle. Test locally with `npx wrangler dev --local --port 8798 --var ALLOWED_ORIGIN:'*'`.

## Config publishing (TD-194)
Routes `/api/admin/{config,lore}/{status,current,history,version,publish}` (the game config and the lore; each writes only its own file). Set the secrets yourself, never in files:
```bash
npx wrangler secret put ADMIN_TOKEN
```
```bash
npx wrangler secret put GITHUB_TOKEN
```
`ADMIN_TOKEN` is 24 or more random characters. `GITHUB_TOKEN` is a fine-grained token for the one repository with Contents read and write; the online switch also needs Administration, Pages and Actions read and write (without them it refuses and changes nothing). `GITHUB_REPO` and `CONFIG_BRANCH` are in `wrangler.toml`. Local check: `node backend/worker/scripts/config-publish-check.mjs`; `site-switch-check.mjs` rehearses the online switch (off, on, two players fighting before and after) against a stand-in for GitHub.

**Online switch (TD-469).** Admin panel, Publishing Centre, "Online or offline". Offline makes the repository private, which takes the site down; `/admin/site` on this Worker stays up and is how it comes back. Keep that address.
