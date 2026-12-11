import { describe, expect, it } from 'vitest';
import { BLOB_SHADOW, blobShadowSize } from '../../../src/rendering/blob-shadow';

describe('parkour blob shadow', () => {
  it('is hidden on the surface and shown, high contrast, in the air', () => {
    expect(blobShadowSize(0)).toBeNull();
    expect(blobShadowSize(0.6)).not.toBeNull();
    expect(BLOB_SHADOW.coreAlpha).toBeGreaterThanOrEqual(0.6);
  });

  it('shrinks with height but never below its minimum', () => {
    const low = blobShadowSize(0.5)!;
    const high = blobShadowSize(3)!;
    expect(high.rx).toBeLessThan(low.rx);
    expect(blobShadowSize(50)!.rx).toBeCloseTo(BLOB_SHADOW.radiusX * BLOB_SHADOW.minScale, 5);
  });
});
