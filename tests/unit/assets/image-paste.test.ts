import { describe, expect, it } from 'vitest';
import { namePasted, pickPastedPicture } from '../../../src/assets/image-paste';
import { IMAGE_LIMITS } from '../../../src/assets/image-store';

const blob = (type: string, bytes = 10) => new Blob([new Uint8Array(bytes)], { type });

describe('pasting a picture', () => {
  it('names a clipboard picture like an upload, with the right extension', () => {
    expect(namePasted(blob('image/png'), 5).name).toBe('pasted-5.png');
    expect(namePasted(blob('image/jpeg'), 5).name).toBe('pasted-5.jpg');
    expect(namePasted(blob('image/webp'), 5).name).toBe('pasted-5.webp');
  });
  it('takes the first picture it can use', () => {
    const r = pickPastedPicture([blob('text/plain'), blob('image/png')]);
    expect(r.problem).toBeNull();
    expect(r.file?.type).toBe('image/png');
  });
  it('a clipboard with no picture is not an error, so text pastes keep working', () => {
    expect(pickPastedPicture([blob('text/plain')])).toEqual({ file: null, problem: null });
    expect(pickPastedPicture([])).toEqual({ file: null, problem: null });
  });
  it('refuses a picture type that cannot be used, and one that is too big or empty, in plain words', () => {
    expect(pickPastedPicture([blob('image/gif')]).problem).toMatch(/PNG, JPEG or WebP/);
    expect(pickPastedPicture([blob('image/png', IMAGE_LIMITS.maxBytes + 1)]).problem).toMatch(/limit/);
    expect(pickPastedPicture([blob('image/png', 0)]).problem).toMatch(/empty/);
  });
});
