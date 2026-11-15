import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import { CmsService } from './cms.service.js';
import { CmsVisualService } from './cms-visual.service.js';
import { CmsMediaController } from './cms-media.controller.js';
import { CmsPreviewController } from './cms-preview.controller.js';
import { createHash } from 'node:crypto';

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
  it('persists library captions and original filenames in the asset projection', async () => {
    const asset = await db.cmsMediaAsset.create({ data: { storageKey: `cms/${randomUUID()}.webp`, url: '/uploads/cms/retained.webp', mimeType: 'image/webp', bytes: 100, uploadedBy: actor, originalFilename: 'Original image.webp' } });
    const controller = new CmsMediaController({} as never, db as never);
    await controller.metadata(asset.id, { altText: 'Library alternative', caption: 'Library caption' });
    const library = await cms.media({ page: 1, limit: 100 } as never);
    expect(library.items.find((row) => row.id === asset.id)).toMatchObject({ caption: 'Library caption', originalFilename: 'Original image.webp' });
  });
  it('binds durable previews to actor/session/version, rejects scope changes, expiry and revocation', async () => {
    vi.stubEnv('CMS_VISUAL_PREVIEW_SESSIONS_ENABLED', 'true');
    const name = key(), saved = await visual.save(name, content('Pinned preview'), 0, actor);
    const token = randomUUID();
    const session = await db.adminSession.create({ data: { userId: actor, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 3600000) } });
    const req = { headers: { cookie: `commerce_admin_session=${token}` }, admin: { id: actor } } as never;
    const controller = new CmsPreviewController(db as never);
    const grant = await controller.create({ kind: 'PAGE', key: name, version: saved.version, expectedRevision: saved.revision }, req);
    expect(grant.token).toMatch(/^[a-f0-9]{64}$/);
    expect((await controller.read(grant.id, grant.token, req)).version).toBe(1);
    expect((await db.cmsPreviewSession.findUniqueOrThrow({ where: { id: grant.id } })).tokenHash).not.toBe(grant.token);
    await expect(controller.read(grant.id, '0'.repeat(64), req)).rejects.toThrow();
    await expect(controller.create({ kind: 'PAGE', key: name, version: 1, expectedRevision: 0 }, req)).rejects.toThrow();
    const otherToken = randomUUID();
    await db.adminSession.create({ data: { userId: actor, tokenHash: createHash('sha256').update(otherToken).digest('hex'), expiresAt: new Date(Date.now() + 3600000) } });
    await expect(controller.read(grant.id, grant.token, { headers: { cookie: `commerce_admin_session=${otherToken}` }, admin: { id: actor } } as never)).rejects.toThrow();
    await db.cmsPreviewSession.createMany({ data: Array.from({ length: 19 }, () => ({ tokenHash: createHash('sha256').update(randomUUID()).digest('hex'), actorId: actor, sessionId: session.id, kind: 'PAGE', key: name, versionId: saved.versionId, expiresAt: new Date(Date.now() + 60000) })) });
    await expect(controller.create({ kind: 'PAGE', key: name, version: 1, expectedRevision: 1 }, req)).rejects.toMatchObject({ status: 429 });
    await db.cmsPreviewSession.update({ where: { id: grant.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(controller.read(grant.id, grant.token, req)).rejects.toThrow();
    await db.cmsPreviewSession.update({ where: { id: grant.id }, data: { expiresAt: new Date(Date.now() + 60000) } });
    await db.adminSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    await expect(controller.read(grant.id, grant.token, req)).rejects.toThrow();
    expect((await visual.load(name)).revision).toBe(1);
  });
  it('persists immutable idempotency receipts and rejects changed retry bodies/actors', async () => {
    vi.stubEnv('CMS_VISUAL_AUTOSAVE_ENABLED', 'true');
    const name = key(), operation = { id: randomUUID(), reason: 'manual' as const };
    const first = await visual.save(name, content('Receipt'), 0, actor, operation);
    expect(await visual.save(name, content('Receipt'), 0, actor, operation)).toEqual(first);
    await expect(visual.save(name, content('Different'), 0, actor, operation)).rejects.toThrow('different content or actor');
    await expect(visual.save(name, content('Receipt'), 0, randomUUID(), operation)).rejects.toThrow('different content or actor');
    expect(await db.cmsVersion.count({ where: { documentId: first.documentId } })).toBe(1);
    await expect(db.$executeRaw`DELETE FROM cms_save_operations WHERE "documentId" = ${first.documentId}`).rejects.toThrow();
    const attempts = await Promise.allSettled([visual.save(name, content('Concurrent'), 1, actor, { id: randomUUID(), reason: 'manual' }), visual.save(name, content('Concurrent'), 1, actor, { id: randomUUID(), reason: 'manual' })]);
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
    await expect(visual.save(name, content('Too fast'), 2, actor, { id: randomUUID(), reason: 'autosave' })).rejects.toMatchObject({ status: 429 });
    expect((await visual.load(name)).revision).toBe(2);
    const concurrentKey = key(), identical = { id: randomUUID(), reason: 'manual' as const };
    const retries = await Promise.allSettled([visual.save(concurrentKey, content('Same request'), 0, actor, identical), visual.save(concurrentKey, content('Same request'), 0, actor, identical)]);
    expect(retries.some((result) => result.status === 'fulfilled')).toBe(true);
    const repeated = await visual.save(concurrentKey, content('Same request'), 0, actor, identical);
    expect(await db.cmsVersion.count({ where: { documentId: repeated.documentId } })).toBe(1);
  });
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
