import { PUBLISHED_CONFIG } from '../config/published';

/**
 * The online protocol version, shared by the page and the Cloudflare Worker (owner, 03/12/2026: players with an outdated open tab must update instead of
 * playing on old client logic). The page sends it with every room request (`?v=`); the Worker closes any socket that does not match with
 * `OUTDATED_CLIENT_CODE` (a browser cannot read the status of a refused WebSocket handshake, so the socket is accepted and closed with this code).
 *
 * Bump it in the same commit as any change to what the two sides must agree on (the snapshot or message shapes, the fight simulation, combat rules): the
 * Worker runs the same fight code as the page, so a page from an older build would disagree with it. Pure text changes need no bump.
 */
export const PROTOCOL_VERSION = 126;

/**
 * A short fingerprint of the published game config (owner, 08/12/2026: online fights must use the same settings on both sides). The Worker bundles the
 * config that was published when it was last deployed; the page bundles the one from its own build. A Public Save changes the file, so until the Worker is
 * redeployed the two differ and online play asks the page to reload instead of running two different games.
 */
function fingerprint(value: unknown): string {
  const text = JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
  let h = 0x811c9dc5; // FNV-1a, 32 bit
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

export const CONFIG_FINGERPRINT = fingerprint(PUBLISHED_CONFIG);

/** What a page and the Worker compare: the protocol version and the published config it was built with. */
export const PROTOCOL_TOKEN = `${PROTOCOL_VERSION}-${CONFIG_FINGERPRINT}`;

/** The WebSocket close code (the 4000-4999 range is for applications) and reason sent to a page whose version does not match the Worker's. */
export const OUTDATED_CLIENT_CODE = 4001;
export const OUTDATED_CLIENT = 'OUTDATED_CLIENT';

/** The query-string form of the version, appended to every room address. */
export const versionQuery = (): string => `v=${PROTOCOL_TOKEN}`;

/** True when a `?v=` value from a request is this build's protocol version. */
export function isCurrentProtocol(v: string | null): boolean {
  return v === PROTOCOL_TOKEN;
}
