import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { MEDIA_STORAGE, type MediaStorage } from '../media/media-storage.service.js';

@Injectable()
export class CmsMediaCleanup implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CmsMediaCleanup.name);
  private timer?: ReturnType<typeof setInterval>;
  private pending?: Promise<void>;
  private closing = false;
  constructor(private readonly db: PrismaService, @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage) {}
  onModuleInit() {
    if (process.env.CMS_MEDIA_CLEANUP_ENABLED !== 'true') return;
    this.timer = setInterval(() => { if (!this.pending) this.pending = this.run().catch(() => { this.logger.error('CMS cleanup batch unavailable; retrying later.'); }).finally(() => { this.pending = undefined; }); }, 60000);
    this.timer.unref();
  }
  async run() {
    if (this.closing) return;
    const jobs = await this.db.cmsMediaCleanupJob.findMany({ where: { completedAt: null, nextAttemptAt: { lte: new Date() } }, orderBy: { nextAttemptAt: 'asc' }, take: 10 });
    for (const job of jobs) {
      if (this.closing) break;
      try {
        await this.db.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cms-cleanup:' + job.id}))`;
          const current = await tx.cmsMediaCleanupJob.findUnique({ where: { id: job.id } });
          if (!current || current.completedAt || current.nextAttemptAt > new Date()) return;
          if (!/^cms\/[a-f0-9-]{36}\.(webp|jpg|jpeg|png)$/.test(current.storageKey)) throw Error('Invalid cleanup scope');
          const asset = await tx.cmsMediaAsset.findUnique({ where: { storageKey: current.storageKey }, include: { references: { take: 1 } } });
          if (asset && (!asset.deletedAt || asset.references.length)) throw Error('Retained asset cannot be cleaned');
          await this.storage.remove('cms', current.storageKey.slice(4));
          await tx.cmsMediaCleanupJob.update({ where: { id: job.id }, data: { completedAt: new Date() } });
        }, { timeout: 15000 });
      } catch {
        await this.db.cmsMediaCleanupJob.updateMany({ where: { id: job.id, completedAt: null }, data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + Math.min(86400000, 60000 * 2 ** Math.min(job.attempts, 10))) } });
        this.logger.error('CMS media cleanup deferred; inspect pending cleanup jobs.');
      }
    }
  }
  async onModuleDestroy() { this.closing = true; clearInterval(this.timer); await this.pending; }
}
