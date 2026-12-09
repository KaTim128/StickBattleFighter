import { describe, expect, it } from 'vitest';
import {
  CONFIG_FINGERPRINT,
  isCurrentProtocol,
  PROTOCOL_TOKEN,
  PROTOCOL_VERSION,
  versionQuery,
} from '../../../src/online/version';

/** Owner, 08/12/2026: online play needs the same game on both sides, the published settings included. */
describe('online protocol token', () => {
  it('carries the protocol version and the published-config fingerprint', () => {
    expect(PROTOCOL_TOKEN).toBe(`${PROTOCOL_VERSION}-${CONFIG_FINGERPRINT}`);
    expect(CONFIG_FINGERPRINT).toMatch(/^[0-9a-f]{8}$/);
    expect(versionQuery()).toBe(`v=${PROTOCOL_TOKEN}`);
  });
  it('accepts only the exact token: an old page, a bare version or another config is refused', () => {
    expect(isCurrentProtocol(PROTOCOL_TOKEN)).toBe(true);
    expect(isCurrentProtocol(String(PROTOCOL_VERSION))).toBe(false);
    expect(isCurrentProtocol(`${PROTOCOL_VERSION}-00000000`)).toBe(false);
    expect(isCurrentProtocol(`${PROTOCOL_VERSION - 1}-${CONFIG_FINGERPRINT}`)).toBe(false);
    expect(isCurrentProtocol(null)).toBe(false);
  });
});
