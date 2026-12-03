import { handleConfigRequest, type PublishEnv } from 'config-service';
import { isRoomCode, makeRoomCode } from '../../../src/online/protocol';

export { RoomObject } from './room-object';

/**
 * The online front door (owner, 02/12/2026; TD-188). Routes:
 *   POST /api/rooms            creates a private room and returns { code }
 *   GET  /api/rooms/:code/ws   opens the WebSocket to that room's Durable Object (the page must be on the allowed origin)
 *   /api/admin/config/* and /api/admin/lore/*   Public Save: the admin's configuration publishing (TD-194), protected by the ADMIN_TOKEN secret; see `src/config/publish-service.ts`
 * Nothing is stored beyond the room's lifetime and no personal data is kept: a player is a display name and a random token.
 */
export interface Env extends PublishEnv {
  ROOMS: DurableObjectNamespace;
  ALLOWED_ORIGIN: string;
}

const MAX_CREATES_PER_MIN = 10;
const creates = new Map<string, number[]>();

function cors(env: Env, origin: string | null): Record<string, string> {
  const allowed = env.ALLOWED_ORIGIN === '*' || origin === env.ALLOWED_ORIGIN;
  return allowed && origin
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        Vary: 'Origin',
      }
    : {};
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const headers = cors(env, origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    if (url.pathname.startsWith('/api/admin/config/') || url.pathname.startsWith('/api/admin/lore/')) {
      if (origin !== null && !headers['Access-Control-Allow-Origin']) return new Response('Forbidden', { status: 403 });
      const res = await handleConfigRequest(request, env, fetch, {
        client: request.headers.get('CF-Connecting-IP') ?? 'local',
      });
      for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
      return res;
    }

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      if (origin !== null && !headers['Access-Control-Allow-Origin']) return new Response('Forbidden', { status: 403 });
      // A small per-address limit on creating rooms (best effort: it lives in this isolate's memory).
      const who = request.headers.get('CF-Connecting-IP') ?? 'local';
      const now = Date.now();
      const recent = (creates.get(who) ?? []).filter((t) => now - t < 60_000);
      if (recent.length >= MAX_CREATES_PER_MIN) return new Response('Too many rooms', { status: 429, headers });
      creates.set(who, [...recent, now]);
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = makeRoomCode(() => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32);
        const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        const r = await stub.fetch(`https://room/init?code=${code}`);
        if (r.status === 200) return Response.json({ code }, { headers });
      }
      return new Response('Could not create a room', { status: 503, headers });
    }

    const ws = /^\/api\/rooms\/([A-Z0-9]{5})\/ws$/.exec(url.pathname);
    if (ws && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const code = ws[1]!;
      if (!isRoomCode(code)) return new Response('Bad code', { status: 400 });
      if (env.ALLOWED_ORIGIN !== '*' && origin !== env.ALLOWED_ORIGIN)
        return new Response('Forbidden', { status: 403 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }
    return new Response('Stickman Arena online', { status: 404, headers });
  },
};
