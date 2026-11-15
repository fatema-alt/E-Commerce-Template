import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';

export function cacheWorkerConfig() {
  const secret = process.env.CMS_REVALIDATION_SECRET ?? '', address = process.env.CMS_REVALIDATION_URL ?? '';
  const url = new URL(address);
  if (secret.length < 32 || url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) throw Error('Configure a trusted revalidation URL and a secret of at least 32 characters');
  return { secret, address: url.toString() };
}
@Injectable()
export class CmsCacheWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CmsCacheWorker.name);
  private pending?: Promise<void>;
  private timer?: ReturnType<typeof setInterval>;
  private closing = false;
  constructor(private readonly db: PrismaService) {}
  onModuleInit() {
    if (process.env.CMS_CACHE_WORKER_ENABLED !== 'true') return;
    cacheWorkerConfig();
    this.timer = setInterval(() => { if (!this.pending) this.pending = this.run().catch(() => { this.logger.error('CMS cache invalidation failed; durable checkpoint retained for retry.'); }).finally(() => { this.pending = undefined; }); }, 15000);
    this.timer.unref();
  }
  async run() {
    if (this.closing) return;
    const { secret, address } = cacheWorkerConfig();
    // One transaction/event: the checkpoint advances only after every path purge.
    // The global publication feed is immutable and allocated in commit order.
    for (let count = 0; count < 20 && !this.closing; count++) {
      const progressed = await this.db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(71421006)`;
        const checkpoint = await tx.cmsConsumerCheckpoint.upsert({ where: { consumer: 'storefront-revalidation-v1' }, create: { consumer: 'storefront-revalidation-v1' }, update: {} });
        const event = await tx.cmsPublicationEvent.findFirst({ where: { sequence: { gt: checkpoint.sequence } }, orderBy: { sequence: 'asc' }, include: { document: { select: { kind: true, key: true } } } });
        if (!event) return false;
        const body = JSON.stringify({ sequence: event.sequence.toString(), kind: event.document.kind, key: event.document.key, action: event.action });
        const timestamp = String(Date.now());
        const signature = createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');
        const response = await fetch(address, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json', 'X-CMS-Timestamp': timestamp, 'X-CMS-Signature': signature }, body, signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw Error('Revalidation endpoint unavailable');
        await tx.cmsConsumerCheckpoint.update({ where: { consumer: checkpoint.consumer }, data: { sequence: event.sequence } });
        return true;
      }, { timeout: 15000 });
      if (!progressed) break;
    }
  }
  async onModuleDestroy() { this.closing = true; clearInterval(this.timer); await this.pending; }
}
