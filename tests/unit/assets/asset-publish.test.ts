import { beforeEach, describe, expect, it } from 'vitest';
import {
  ASSET_MANIFEST_PATH,
  type AssetManifest,
  bytesToBase64,
  checkManifest,
  cleanManifest,
  emptyManifest,
  fileNameFor,
  parseManifest,
  serializeManifest,
  sha256HexOfBytes,
  sniffType,
} from '../../../src/assets/asset-manifest';
import { planAssets } from '../../../src/assets/asset-publisher';
import { handleConfigRequest, isPublishPath, type PublishEnv } from '../../../src/config/publish-service';

const TOKEN = 'b'.repeat(32);
const ENV: PublishEnv = {
  ADMIN_TOKEN: TOKEN,
  GITHUB_TOKEN: 'ghp_fake',
  GITHUB_REPO: 'owner/repo',
  CONFIG_BRANCH: 'deploy',
};

/** A GitHub with many files on one branch; remembers every write in order. */
class FakeRepo {
  files = new Map<string, { text: string; sha: string }>();
  writes: string[] = [];
  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const path = decodeURIComponent(url.pathname.replace(/^\/repos\/owner\/repo\/contents\//, ''));
    if ((init?.method ?? 'GET') === 'GET') {
      const f = this.files.get(path);
      return f ? Response.json({ sha: f.sha, content: f.text }) : new Response('{}', { status: 404 });
    }
    const body = JSON.parse(String(init?.body)) as { content: string; sha?: string };
    const had = this.files.get(path);
    if (had && body.sha !== had.sha) return new Response('{}', { status: 422 });
    this.files.set(path, { text: body.content, sha: `s${this.writes.length + 1}` });
    this.writes.push(path);
    return Response.json({ commit: { sha: `c${this.writes.length}`, html_url: 'https://example.test/c' } });
  };
}

const PNG = (extra = 0): Uint8Array =>
  Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: 24 + extra }, (_, i) => i)]);
const OGG = (): Uint8Array => Uint8Array.from([0x4f, 0x67, 0x67, 0x53, ...Array.from({ length: 40 }, (_, i) => i)]);

let repo: FakeRepo;
// The fake stores base64 as written; the service reads it back as base64 text, so the repo mirrors GitHub's content field.
const get = (path: string, token: string | null = TOKEN, client = 'a1') =>
  handleConfigRequest(
    new Request(`https://w.example/api/admin/assets/${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
    ENV,
    repo.fetch as typeof fetch,
    { client },
  );
const post = (body: unknown, token: string | null = TOKEN, client = 'a2') =>
  handleConfigRequest(
    new Request('https://w.example/api/admin/assets/publish', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
    ENV,
    repo.fetch as typeof fetch,
    { client },
  );

async function ref(bytes: Uint8Array, type: string) {
  const file = fileNameFor(await sha256HexOfBytes(bytes), type)!;
  return { file, type, bytes: bytes.length };
}

beforeEach(() => {
  repo = new FakeRepo();
});

describe('asset manifest', () => {
  it('keeps only well-formed entries and writes stable text', async () => {
    const good = await ref(PNG(), 'image/png');
    const m = cleanManifest({
      images: { 'mode:battle': good, 'not a slot': good, 'mode:x': { ...good, type: 'audio/ogg' } },
      sounds: { 'clash-start': { ...(await ref(OGG(), 'audio/ogg')), volume: 9 } },
    });
    expect(Object.keys(m.images)).toEqual(['mode:battle']);
    expect(m.sounds['clash-start']!.volume).toBe(2);
    expect(parseManifest(serializeManifest(m))).toEqual(m);
    expect(checkManifest({ images: { 'mode:battle': good, bad: good } })).toContain('A picture entry is not valid.');
  });

  it('carries no-picture slots: kept when valid, dropped when they also have a picture, stable text, and planned as changes', async () => {
    const good = await ref(PNG(), 'image/png');
    const m = cleanManifest({
      images: { 'mode:battle': good },
      blank: ['mode:parkour', 'mode:battle', 'not a slot', 'mode:parkour', 7],
    });
    expect(m.blank).toEqual(['mode:parkour']);
    expect(parseManifest(serializeManifest(m))).toEqual(m);
    expect(serializeManifest(emptyManifest())).not.toContain('blank');
    expect(checkManifest({ images: {}, blank: ['mode:parkour', 'bad slot'] })).toContain(
      'A no-picture entry is not valid.',
    );
    // Planning: a no-picture slot takes the public picture away; a picture later takes the slot off the list.
    const plan = planAssets(
      { version: 1, images: { 'mode:2v2': good }, sounds: {} },
      { version: 1, images: {}, sounds: {}, blank: ['mode:2v2', 'mode:tutorial'] },
    );
    expect(plan.next.images).toEqual({});
    expect(plan.next.blank).toEqual(['mode:2v2', 'mode:tutorial']);
    expect(plan.changes.map((c) => c.id).sort()).toEqual(['mode:2v2', 'mode:tutorial']);
    const back = planAssets(plan.next, { version: 1, images: { 'mode:tutorial': good }, sounds: {} });
    expect(back.next.blank).toEqual(['mode:2v2']);
    expect(planAssets(plan.next, { version: 1, images: {}, sounds: {}, blank: ['mode:2v2'] }).changes).toEqual([]);
  });

  it('sniffs real file types', () => {
    expect(sniffType(PNG(), 'image/png')).toBe(true);
    expect(sniffType(OGG(), 'image/png')).toBe(false);
    expect(sniffType(new Uint8Array(30), 'audio/ogg')).toBe(false);
  });
});

describe('asset Public Save (service)', () => {
  it('is a publish path, needs the admin token and starts from an empty manifest', async () => {
    expect(isPublishPath('/api/admin/assets/publish')).toBe(true);
    expect((await get('current', null)).status).toBe(401);
    const r = (await (await get('current')).json()) as { manifest: AssetManifest; hash: string };
    expect(r.manifest).toEqual(emptyManifest());
  });

  it('writes the new files first and the manifest last, once', async () => {
    const png = PNG();
    const ogg = OGG();
    const pr = await ref(png, 'image/png');
    const sr = await ref(ogg, 'audio/ogg');
    const manifest = { version: 1, images: { 'mode:battle': pr }, sounds: { 'clash-start': { ...sr, volume: 1.5 } } };
    const cur = (await (await get('current')).json()) as { hash: string };
    const res = await post({
      manifest,
      expectedHash: cur.hash,
      label: 'first',
      files: { [pr.file]: bytesToBase64(png), [sr.file]: bytesToBase64(ogg) },
    });
    expect(res.status).toBe(200);
    expect(repo.writes.at(-1)).toBe(ASSET_MANIFEST_PATH);
    expect(repo.writes.slice(0, -1).sort()).toEqual(
      [`public/custom-assets/${pr.file}`, `public/custom-assets/${sr.file}`].sort(),
    );
    // The same publish again says there is nothing to do and writes nothing.
    const again = (await (await get('current')).json()) as { hash: string; manifest: AssetManifest };
    expect(again.manifest.images['mode:battle']!.file).toBe(pr.file);
    const before = repo.writes.length;
    const dup = await post({ manifest, expectedHash: again.hash, files: {} });
    expect(dup.status).toBe(400);
    expect(repo.writes).toHaveLength(before);
  });

  it('refuses a file that is not what it says, is the wrong size, is missing, or does not match its name', async () => {
    const png = PNG();
    const good = await ref(png, 'image/png');
    const cur = (await (await get('current')).json()) as { hash: string };
    const base = { expectedHash: cur.hash };
    const m = (r: object) => ({ version: 1, images: { 'mode:battle': r }, sounds: {} });
    expect((await post({ ...base, manifest: m(good), files: {} })).status).toBe(400); // missing
    expect((await post({ ...base, manifest: m(good), files: { [good.file]: bytesToBase64(OGG()) } })).status).toBe(422); // wrong bytes
    expect(
      (await post({ ...base, manifest: m({ ...good, bytes: 5 }), files: { [good.file]: bytesToBase64(png) } })).status,
    ).toBe(422); // size
    const other = await ref(PNG(3), 'image/png');
    expect((await post({ ...base, manifest: m(other), files: { [other.file]: bytesToBase64(png) } })).status).toBe(422); // hash vs name
    expect(repo.writes).toHaveLength(0);
  });

  it('refuses a stale review before writing any file', async () => {
    const png = PNG();
    const good = await ref(png, 'image/png');
    const res = await post({
      manifest: { version: 1, images: { 'mode:battle': good }, sounds: {} },
      expectedHash: 'stale',
      files: { [good.file]: bytesToBase64(png) },
    });
    expect(res.status).toBe(409);
    expect(repo.writes).toHaveLength(0);
  });

  it('caps the new files in one publish', async () => {
    const files: Record<string, string> = {};
    const images: Record<string, unknown> = {};
    for (let i = 0; i < 17; i++) {
      const b = PNG(i);
      const r = await ref(b, 'image/png');
      images[`mode:m${i}`] = r;
      files[r.file] = bytesToBase64(b);
    }
    const cur = (await (await get('current')).json()) as { hash: string };
    const res = await post({ manifest: { version: 1, images, sounds: {} }, expectedHash: cur.hash, files });
    expect(res.status).toBe(400);
    expect(repo.writes).toHaveLength(0);
  });
});
