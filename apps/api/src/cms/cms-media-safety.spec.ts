import { describe, expect, it, vi } from 'vitest';
import { CmsMediaController } from './cms-media.controller.js';
import sharp from 'sharp';
import { assertVisualAssetCapabilities } from './cms-asset-capabilities.js';

describe('retained CMS media safety', () => {
  it('rejects video in image fields and images in video fields including nested collections', () => {
    const image = { assetId: 'image' };
    const video = { assetId: 'video' };
    const assets = [
      { id: 'image', mimeType: 'image/webp' },
      { id: 'video', mimeType: 'video/mp4' },
    ];
    const document = (type: string, props: unknown) => ({
      format: 'ds-mart-page',
      tree: [{ type, props, slots: {} }],
    });
    expect(() =>
      assertVisualAssetCapabilities(
        document('media.video', { src: video, poster: image }),
        assets,
      ),
    ).not.toThrow();
    expect(() =>
      assertVisualAssetCapabilities(
        document('media.video', { src: image }),
        assets,
      ),
    ).toThrow('incompatible');
    expect(() =>
      assertVisualAssetCapabilities(
        document('media.gallery', { images: [{ src: video }] }),
        assets,
      ),
    ).toThrow('incompatible');
    expect(() =>
      assertVisualAssetCapabilities({ title: 'Legacy', sections: [] }, assets),
    ).not.toThrow();
  });
  function fixture(references: unknown[], deletedAt: Date | null = null) {
    const storage = { remove: vi.fn().mockResolvedValue(undefined) };
    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(0),
      cmsMediaCleanupJob: { upsert: vi.fn().mockResolvedValue({}), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      cmsMediaAsset: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'asset',
          storageKey: 'cms/image.webp',
          references,
          deletedAt,
        }),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const db = {
      $transaction: (work: (value: typeof tx) => unknown) => work(tx),
      cmsMediaCleanupJob: tx.cmsMediaCleanupJob,
    };
    const controller = new CmsMediaController(storage as never, db as never);
    return { controller, storage, tx };
  }
  for (const state of ['draft', 'scheduled', 'historical', 'published'])
    it(`protects ${state} immutable references`, async () => {
      const f = fixture([{ versionId: state }]);
      await expect(f.controller.remove('asset')).rejects.toThrow(
        'retained CMS version',
      );
      expect(f.tx.$executeRaw).toHaveBeenCalledOnce();
      expect(f.tx.cmsMediaAsset.update).not.toHaveBeenCalled();
      expect(f.storage.remove).not.toHaveBeenCalled();
    });
  it('locks before checking references and deleting an unreferenced asset', async () => {
    const f = fixture([]);
    await expect(f.controller.remove('asset')).resolves.toEqual({
      success: true,
      id: 'asset',
    });
    expect(f.tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      f.tx.cmsMediaAsset.findUnique.mock.invocationCallOrder[0],
    );
    expect(f.storage.remove).toHaveBeenCalledWith('cms', 'image.webp');
  });
  it('does not delete an already deleted object again', async () => {
    const f = fixture([], new Date());
    await expect(f.controller.remove('asset')).rejects.toThrow(
      'Asset not found',
    );
    expect(f.storage.remove).not.toHaveBeenCalled();
  });
  it('edits bounded alt metadata without accepting storage or owner changes', async () => {
    const f = fixture([]);
    await expect(
      f.controller.metadata('asset', { altText: 'বাংলা image' }),
    ).resolves.toEqual({ id: 'asset', altText: 'বাংলা image' });
    expect(f.tx.cmsMediaAsset.update).toHaveBeenCalledWith({
      where: { id: 'asset' },
      data: { altText: 'বাংলা image' },
    });
    await expect(f.controller.metadata('asset', { caption: 'A persistent caption' })).resolves.toEqual({ id: 'asset', caption: 'A persistent caption' });
    await expect(f.controller.metadata('asset', { caption: 'x'.repeat(2001) })).rejects.toThrow();
    await expect(f.controller.metadata('asset', { caption: '<script>\u0000' })).rejects.toThrow();
    for (const body of [
      { altText: 'x', url: '/evil' },
      { uploadedBy: 'other' },
      { altText: 'x'.repeat(501) },
      { altText: null },
    ])
      await expect(f.controller.metadata('asset', body)).rejects.toThrow();
  });
  it('retains the tombstone and reports cleanup failures without returning storage details', async () => {
    const f = fixture([]);
    f.storage.remove.mockRejectedValueOnce(
      new Error('private storage credentials'),
    );
    await expect(f.controller.remove('asset')).resolves.toEqual({
      success: true,
      id: 'asset',
    });
    expect(f.tx.cmsMediaAsset.update).toHaveBeenCalledOnce();
    expect(f.tx.cmsMediaCleanupJob.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { storageKey: 'cms/image.webp' } }));
    expect(f.tx.cmsMediaCleanupJob.updateMany).not.toHaveBeenCalled();
  });
  it('records only re-encoded persistent image metadata', async () => {
    const buffer = await sharp({
      create: { width: 32, height: 32, channels: 3, background: 'red' },
    })
      .png()
      .toBuffer();
    const create = vi.fn().mockImplementation(async ({ data }) => data);
    const storage = {
      put: vi
        .fn()
        .mockResolvedValue({
          key: 'image.webp',
          url: '/uploads/cms/image.webp',
          thumbnailUrl: '/uploads/cms/thumb.webp',
        }),
    };
    const controller = new CmsMediaController(
      storage as never,
      { cmsMediaAsset: { create } } as never,
    );
    const result = await controller.upload(
      { buffer } as never,
      { admin: { id: 'admin' } } as never,
    );
    expect(result).toMatchObject({
      storageKey: 'cms/image.webp',
      mimeType: 'image/webp',
      uploadedBy: 'admin',
      width: 32,
      height: 32,
    });
    expect(result.bytes).toBeGreaterThan(0);
  });
  it('compensates an uploaded object when metadata commit fails', async () => {
    const buffer = await sharp({
      create: { width: 32, height: 32, channels: 3, background: 'red' },
    })
      .png()
      .toBuffer();
    const storage = {
      put: vi.fn().mockResolvedValue({ key: 'image.webp' }),
      remove: vi.fn().mockResolvedValue(undefined),
    };
    const controller = new CmsMediaController(
      storage as never,
      {
        cmsMediaAsset: {
          create: vi.fn().mockRejectedValue(new Error('commit failed')),
        },
      } as never,
    );
    await expect(
      controller.upload(
        { buffer } as never,
        { admin: { id: 'admin' } } as never,
      ),
    ).rejects.toThrow('commit failed');
    expect(storage.remove).toHaveBeenCalledWith('cms', 'image.webp');
  });
  it('rejects executable image payloads before persistent storage', async () => {
    const storage = { put: vi.fn() };
    const controller = new CmsMediaController(storage as never, {} as never);
    await expect(
      controller.upload(
        { buffer: Buffer.from('<svg onload="alert(1)"/>') } as never,
        {} as never,
      ),
    ).rejects.toThrow('Image content');
    expect(storage.put).not.toHaveBeenCalled();
  });
});
