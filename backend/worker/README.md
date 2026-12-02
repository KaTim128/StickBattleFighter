# backend/worker
**Owner:** Backend Specialist. The online rooms server (TD-188): a Cloudflare Worker routes `POST /api/rooms` and `GET /api/rooms/:code/ws`; one Durable Object (`RoomObject`) per room holds the lobby. Lobby rules live in `src/online/room.ts`; message types in `src/online/protocol.ts`.

Local test: `npm i --legacy-peer-deps`, then `npx wrangler dev --local --port 8798` (set `ALLOWED_ORIGIN` in `wrangler.toml` to `*` for local use only). Typecheck: `npx tsc --noEmit`.

**Never deployed without the owner's approval.** Deploying needs the owner's Cloudflare account/token (secure credential form, never in files); `ALLOWED_ORIGIN` must be the page's own origin. The fight simulation is not here yet (slice B).
