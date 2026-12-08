/**
 * The online protocol version, shared by the page and the Cloudflare Worker (owner, 03/12/2026: players with an outdated open tab must update instead of
 * playing on old client logic). The page sends it with every room request (`?v=`); the Worker closes any socket that does not match with
 * `OUTDATED_CLIENT_CODE` (a browser cannot read the status of a refused WebSocket handshake, so the socket is accepted and closed with this code).
 *
 * Bump it in the same commit as any change to what the two sides must agree on (the snapshot or message shapes, the fight simulation, combat rules): the
 * Worker runs the same fight code as the page, so a page from an older build would disagree with it. Pure text changes need no bump.
 */
export const PROTOCOL_VERSION = 12;

/** The WebSocket close code (the 4000-4999 range is for applications) and reason sent to a page whose version does not match the Worker's. */
export const OUTDATED_CLIENT_CODE = 4001;
export const OUTDATED_CLIENT = 'OUTDATED_CLIENT';

/** The query-string form of the version, appended to every room address. */
export const versionQuery = (): string => `v=${PROTOCOL_VERSION}`;

/** True when a `?v=` value from a request is this build's protocol version. */
export function isCurrentProtocol(v: string | null): boolean {
  return v === String(PROTOCOL_VERSION);
}
