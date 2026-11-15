import { describe, expect, it, vi } from 'vitest';
import { CmsMediaCleanup } from './cms-media-cleanup.service.js';
describe('durable CMS media cleanup', () => {
  function fixture(asset: unknown = null) {
    const job = { id: 'job', storageKey: 'cms/00000000-0000-4000-8000-000000000001.webp', attempts: 0, nextAttemptAt: new Date(0), completedAt: null };
    const jobs = { findMany: vi.fn().mockResolvedValue([job]), findUnique: vi.fn().mockResolvedValue(job), update: vi.fn(), updateMany: vi.fn() };
    const tx = { $executeRaw: vi.fn(), cmsMediaCleanupJob: jobs, cmsMediaAsset: { findUnique: vi.fn().mockResolvedValue(asset) } };
    const storage = { remove: vi.fn().mockResolvedValue(undefined) };
    const db = { ...tx, $transaction: (work: (tx: unknown) => unknown) => work(tx) };
    return { worker: new CmsMediaCleanup(db as never, storage as never), jobs, job, storage };
  }
  it('cleans an orphan only in the generated CMS key scope and records completion', async () => {
    const f = fixture(); await f.worker.run();
    expect(f.storage.remove).toHaveBeenCalledWith('cms', f.job.storageKey.slice(4));
    expect(f.jobs.update).toHaveBeenCalledWith(expect.objectContaining({ data: { completedAt: expect.any(Date) } }));
  });
  it('preserves live and retained objects even if a malformed cleanup job exists', async () => {
    for (const asset of [{ deletedAt: null, references: [] }, { deletedAt: new Date(), references: [{}] }]) {
      const f = fixture(asset); await f.worker.run();
      expect(f.storage.remove).not.toHaveBeenCalled(); expect(f.jobs.update).not.toHaveBeenCalled(); expect(f.jobs.updateMany).toHaveBeenCalled();
    }
  });
  it('keeps failed work durable with bounded backoff rather than marking it complete', async () => {
    const f = fixture(); f.storage.remove.mockRejectedValue(new Error('storage down')); await f.worker.run();
    expect(f.jobs.update).not.toHaveBeenCalled();
    expect(f.jobs.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { attempts: { increment: 1 }, nextAttemptAt: expect.any(Date) } }));
  });
  it('rechecks completion after locking and rejects path traversal', async () => {
    const f = fixture(); f.job.storageKey = 'cms/../../secret'; await f.worker.run(); expect(f.storage.remove).not.toHaveBeenCalled();
    f.jobs.findUnique.mockResolvedValue({ ...f.job, completedAt: new Date() }); await f.worker.run(); expect(f.storage.remove).not.toHaveBeenCalled();
  });
});
