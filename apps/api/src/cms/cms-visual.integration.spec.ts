import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import { CmsService } from './cms.service.js';
import { CmsVisualService } from './cms-visual.service.js';
import { CmsMediaController } from './cms-media.controller.js';

describe.skipIf(!process.env.CMS_TEST_DATABASE_URL)('Visual CMS PostgreSQL lifecycle and races', () => {
  let db: PrismaClient, cms: CmsService, visual: CmsVisualService, actor: string;
  const key = () => 'visual-' + randomUUID();
  const content = (title = 'Visual') => ({ format: 'ds-mart-page', schemaVersion: 2, registryVersion: 1, title, design: { source: 'site' }, tree: [] });
  beforeAll(async () => {
    const url = new URL(process.env.CMS_TEST_DATABASE_URL!);
    if (!url.pathname.startsWith('/commerce_cms_validation_')) throw Error('Isolated CMS test database required');
    db = new PrismaClient({ datasourceUrl: url.toString() });
    await db.$connect();
    actor = (await db.adminUser.create({ data: { email: randomUUID() + '@visual.test', passwordHash: 'fixture-only', role: 'SUPER_ADMIN' } })).id;
    cms = new CmsService(db as never);
    visual = new CmsVisualService(db as never, cms);
  });
  afterAll(async () => { await db?.$disconnect(); });
  afterEach(() => vi.unstubAllEnvs());
  it('publishes exact versions, preserves publication/schedule on restore, and keeps draft edits private', async () => {
    vi.stubEnv('CMS_VISUAL_PAGES_ENABLED', 'true');
    const name = key();
    const first = await visual.save(name, content('Live'), 0, actor);
    await expect(cms.published('PAGE', name)).rejects.toThrow('Published content not found');
    await visual.publish(name, first.revision, actor, first.version);
    const live = await cms.published('PAGE', name);
    const second = await visual.save(name, content('Private edit'), 2, actor);
    await visual.schedule(name, second.revision, actor, second.version, new Date(Date.now() + 3600000).toISOString());
    const before = await db.cmsDocument.findUniqueOrThrow({ where: { kind_key: { kind: 'PAGE', key: name } } });
    const restored = await visual.restore(name, 1, 4, actor);
    expect(restored.version).toBe(3);
    const after = await db.cmsDocument.findUniqueOrThrow({ where: { id: before.id } });
    for (const field of ['state', 'publishedVersionId', 'scheduledVersionId', 'scheduledAt', 'scheduledBy'] as const) expect(after[field]).toEqual(before[field]);
    expect(await cms.published('PAGE', name)).toEqual(live);
    expect((await visual.version(name, 2)).content.title).toBe('Private edit');
    expect((await visual.version(name, 3)).content.title).toBe('Live');
    expect(await db.cmsVersion.count({ where: { documentId: after.id } })).toBe(3);
    const event = await db.cmsAuditEvent.findFirstOrThrow({ where: { documentId: after.id, versionId: restored.versionId, action: 'DRAFT_SAVED' } });
    expect(event.metadata).toEqual({ reason: 'restore', sourceVersion: 1 });
  });
  it('admits exactly one stale-revision save or publish and retains immutable history', async () => {
    vi.stubEnv('CMS_VISUAL_PAGES_ENABLED', 'true');
    const name = key();
    await visual.save(name, content(), 0, actor);
    const results = await Promise.allSettled([
      visual.save(name, content('New draft'), 1, actor),
      visual.publish(name, 1, actor, 1),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect((await visual.load(name)).revision).toBe(2);
    const publication = await cms.published('PAGE', name).catch(() => null);
    if (results[1].status === 'fulfilled') expect(publication?.content).toEqual(content());
    else expect(publication).toBeNull();
  });
  it('protects references against concurrent deletion regardless of lock winner', async () => {
    const removed = vi.fn().mockResolvedValue(undefined);
    const media = new CmsMediaController({ remove: removed } as never, db as never);
    for (let round = 0; round < 6; round++) {
      const asset = await db.cmsMediaAsset.create({ data: { storageKey: `cms/${randomUUID()}.webp`, mimeType: 'image/webp', bytes: 64, url: '/uploads/cms/fixture.webp', uploadedBy: actor } });
      const page = { ...content(), tree: [{ id: randomUUID(), type: 'media.image', props: { src: { assetId: asset.id }, alt: 'Fixture', width: 100 }, styles: { source: 'local', values: { background: '#ffffff', color: '#000000', padding: 0, margin: 0, radius: 0 }, bindings: {} }, slots: {} }] };
      const name = key();
      const results = await Promise.allSettled([
        visual.save(name, page, 0, actor),
        media.remove(asset.id),
      ]);
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      const retained = await db.cmsMediaAsset.findUniqueOrThrow({ where: { id: asset.id } });
      const count = await db.cmsAssetReference.count({ where: { assetId: asset.id } });
      if (results[0].status === 'fulfilled') {
        expect(retained.deletedAt).toBeNull();
        expect(count).toBe(1);
        await expect(media.remove(asset.id)).rejects.toThrow('retained CMS version');
      } else { expect(retained.deletedAt).not.toBeNull(); expect(count).toBe(0); }
    }
  });
  it('executes a pinned visual schedule after actor and content revalidation', async () => {
    vi.stubEnv('CMS_VISUAL_PAGES_ENABLED', 'true');
    const name = key();
    const draft = await visual.save(name, content('Scheduled'), 0, actor);
    await visual.schedule(name, 1, actor, 1, new Date(Date.now() + 3600000).toISOString());
    await db.cmsDocument.update({ where: { id: draft.documentId }, data: { scheduledAt: new Date(0) } });
    await cms.publishDue();
    expect((await cms.published('PAGE', name)).content).toEqual(content('Scheduled'));
    const doc = await db.cmsDocument.findUniqueOrThrow({ where: { id: draft.documentId } });
    expect(doc.scheduledVersionId).toBeNull();
    expect(doc.publishedVersionId).toBe(draft.versionId);
  });
});
