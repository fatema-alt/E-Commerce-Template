import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  validateCmsContent,
  assertCmsDraftFormat,
  assertCmsPublishable,
} from './cms-validation.js';
import { CmsService } from './cms.service.js';
const visual = () => ({
  format: 'ds-mart-page',
  schemaVersion: 2,
  registryVersion: 1,
  title: 'Visual',
  design: { source: 'site' },
  tree: [],
});
const legacy = () => ({ title: 'Legacy', sections: [] });
function fixture(latest: unknown, publication?: unknown) {
  const doc = {
    id: 'document',
    kind: 'PAGE',
    key: 'test',
    revision: 1,
    publishedVersionId: publication ? 'publication' : null,
    state: 'DRAFT',
  };
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(0),
    cmsDocument: {
      findUnique: vi.fn().mockResolvedValue(doc),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    cmsVersion: {
      findFirst: vi
        .fn()
        .mockImplementation(({ where }: { where: { id?: string } }) =>
          Promise.resolve({
            id: where.id || 'latest',
            version: 1,
            content: where.id ? publication : latest,
          }),
        ),
      create: vi
        .fn()
        .mockResolvedValue({
          id: 'new-version',
          version: 2,
          contentHash: 'hash',
        }),
    },
    cmsMediaAsset: { findMany: vi.fn().mockResolvedValue([]) },
    cmsAuditEvent: { create: vi.fn() },
    cmsPublicationEvent: { create: vi.fn() },
    adminUser: {
      findUnique: vi
        .fn()
        .mockResolvedValue({
          id: 'actor',
          role: 'SUPER_ADMIN',
          isActive: true,
        }),
    },
  };
  const db = {
    $transaction: (work: (tx: unknown) => Promise<unknown>) => work(tx),
    cmsDocument: {
      findMany: vi
        .fn()
        .mockResolvedValue([{ id: doc.id, kind: 'PAGE', key: 'test' }]),
    },
  };
  return { cms: new CmsService(db as never), tx, doc };
}
describe('visual contract production foundation without publication', () => {
  it('distinguishes withdrawn visual publications from absent or never-published pages', async () => {
    const findUnique = vi.fn();
    const cms = new CmsService({ cmsDocument: { findUnique } } as never);
    findUnique.mockResolvedValue(null);
    await expect(cms.published('PAGE', 'test')).rejects.toMatchObject({ status: 404 });
    findUnique.mockResolvedValue({ state: 'DRAFT', publication: null, publications: [] });
    await expect(cms.published('PAGE', 'test')).rejects.toMatchObject({ status: 404 });
    findUnique.mockResolvedValue({ state: 'DRAFT', publication: null, publications: [{ version: { content: visual() } }] });
    await expect(cms.published('PAGE', 'test')).rejects.toMatchObject({ status: 410 });
    findUnique.mockResolvedValue({ state: 'DRAFT', publication: null, publications: [{ version: { content: legacy() } }] });
    await expect(cms.published('PAGE', 'test')).rejects.toMatchObject({ status: 404 });
  });
  afterEach(() => vi.unstubAllEnvs());
  it('permits opt-in exact-version publication, rollback and pinned scheduling through the existing transaction', async () => {
    vi.stubEnv('CMS_VISUAL_PAGES_ENABLED', 'true');
    const { cms, tx } = fixture(visual());
    await expect(cms.publish('PAGE', 'test', 1, 'actor')).rejects.toThrow(/exact saved version/);
    const result = await cms.publish('PAGE', 'test', 1, 'actor', 1);
    expect(result).toEqual({ publishedVersion: 1, revision: 2 });
    expect(tx.cmsDocument.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ publishedVersionId: 'latest', state: 'PUBLISHED' }) }));
    expect(tx.cmsPublicationEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'PUBLISHED', versionId: 'latest' }) }));
    await cms.publish('PAGE', 'test', 1, 'actor', 1, 'ROLLED_BACK');
    expect(tx.cmsPublicationEvent.create).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'ROLLED_BACK' }) }));
    await cms.schedule('PAGE', 'test', 1, 'actor', new Date(Date.now() + 3600000).toISOString(), 1);
    expect(tx.cmsDocument.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ scheduledVersionId: 'latest' }) }));
    await expect(cms.publish('PAGE', 'test', 0, 'actor', 1)).rejects.toThrow(/Revision mismatch/);
  });
  it('keeps legacy PAGE identity/limits and separately validates canonical versions', () => {
    expect(validateCmsContent('PAGE', legacy())).toEqual(legacy());
    expect(validateCmsContent('PAGE', visual())).toEqual(visual());
    expect(() =>
      validateCmsContent('PAGE', { ...visual(), registryVersion: 99 }),
    ).toThrow();
    expect(() =>
      validateCmsContent('PAGE', { ...legacy(), schemaVersion: 2 }),
    ).toThrow();
    expect(() =>
      validateCmsContent('PAGE', { title: 'x'.repeat(100001), sections: [] }),
    ).toThrow();
    expect(() => validateCmsContent('THEME', visual())).toThrow();
    expect(() => assertCmsDraftFormat(visual(), legacy())).toThrow(
      /format conflict/,
    );
  });
  it('blocks both implicit format conversions before creating a version', async () => {
    for (const [old, incoming] of [
      [visual(), legacy()],
      [legacy(), visual()],
    ]) {
      const { cms, tx } = fixture(old);
      await expect(
        cms.draft('PAGE', 'test', incoming, 1, 'actor'),
      ).rejects.toThrow(/format conflict/);
      expect(tx.cmsVersion.create).not.toHaveBeenCalled();
      expect(tx.cmsDocument.updateMany).not.toHaveBeenCalled();
    }
  });
  it('also protects a visual published pointer when latest is a different format', async () => {
    const { cms, tx } = fixture(legacy(), visual());
    await expect(
      cms.draft('PAGE', 'test', legacy(), 1, 'actor'),
    ).rejects.toThrow(/format conflict/);
    expect(tx.cmsVersion.create).not.toHaveBeenCalled();
  });
  it('preserves same-format snapshot saves and revision conflicts', async () => {
    for (const content of [legacy(), visual()]) {
      const { cms, tx } = fixture(content);
      expect(
        (await cms.draft('PAGE', 'test', content, 1, 'actor')).revision,
      ).toBe(2);
      expect(tx.cmsVersion.create).toHaveBeenCalledOnce();
      expect(tx.cmsPublicationEvent.create).not.toHaveBeenCalled();
      await expect(
        cms.draft('PAGE', 'test', content, 0, 'actor'),
      ).rejects.toThrow(/Revision mismatch/);
    }
  });
  it('blocks manual publish, live rollback and scheduling for canonical drafts', async () => {
    const { cms, tx } = fixture(visual());
    for (const action of ['PUBLISHED', 'ROLLED_BACK'])
      await expect(
        cms.publish('PAGE', 'test', 1, 'actor', 1, action),
      ).rejects.toThrow(/not enabled/);
    await expect(
      cms.schedule(
        'PAGE',
        'test',
        1,
        'actor',
        new Date(Date.now() + 3600000).toISOString(),
        1,
      ),
    ).rejects.toThrow(/not enabled/);
    expect(tx.cmsDocument.update).not.toHaveBeenCalled();
    expect(() => assertCmsPublishable('PAGE', legacy())).not.toThrow();
  });
  it('fails closed on an already-stored due visual schedule without changing pointers', async () => {
    const { cms, tx, doc } = fixture(visual());
    tx.cmsDocument.findUnique.mockResolvedValue({
      ...doc,
      scheduledAt: new Date(0),
      scheduledBy: 'actor',
      scheduledVersion: { id: 'scheduled', content: visual() },
    } as never);
    const result = await cms.publishDue();
    expect(result.results[0].status).toBe('FAILED');
    expect(tx.cmsDocument.update).not.toHaveBeenCalled();
    expect(tx.cmsPublicationEvent.create).not.toHaveBeenCalled();
  });
});
