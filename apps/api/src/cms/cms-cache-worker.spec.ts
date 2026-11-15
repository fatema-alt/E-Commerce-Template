import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { CmsCacheWorker, cacheWorkerConfig } from './cms-cache-worker.service.js';
describe('durable publication invalidation', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  function fixture() {
    vi.stubEnv('CMS_REVALIDATION_SECRET', 'test-only-signing-secret-at-least-32-characters');
    vi.stubEnv('CMS_REVALIDATION_URL', 'https://store.test/api/cms-revalidate');
    const events = [{ sequence: 1n, action: 'UNPUBLISHED', document: { kind: 'PAGE', key: 'about' } }];
    const state = { consumer: 'storefront-revalidation-v1', sequence: 0n };
    const checkpoint = { upsert: vi.fn().mockImplementation(() => ({ ...state })), update: vi.fn().mockImplementation(({ data }) => { state.sequence = data.sequence; }) };
    const tx = { $executeRaw: vi.fn(), cmsConsumerCheckpoint: checkpoint, cmsPublicationEvent: { findFirst: vi.fn().mockImplementation(() => events.find((event) => event.sequence > state.sequence)) } };
    const worker = new CmsCacheWorker({ $transaction: (work: (tx: unknown) => unknown) => work(tx) } as never);
    return { state, checkpoint, worker };
  }
  it('signs committed events and advances a durable checkpoint only after success', async () => {
    const f = fixture();
    const fetcher = vi.fn().mockImplementation((_url, options) => {
      const signature = createHmac('sha256', process.env.CMS_REVALIDATION_SECRET!).update(options.headers['X-CMS-Timestamp'] + '.' + options.body).digest('hex');
      expect(options.headers['X-CMS-Signature']).toBe(signature);
      expect(JSON.parse(options.body)).toEqual({ sequence: '1', kind: 'PAGE', key: 'about', action: 'UNPUBLISHED' });
      expect(f.state.sequence).toBe(0n);
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher); await f.worker.run();
    expect(f.state.sequence).toBe(1n); expect(fetcher).toHaveBeenCalledOnce();
    await f.worker.run(); expect(fetcher).toHaveBeenCalledOnce();
  });
  it('retries failures without losing events or advancing the checkpoint', async () => {
    const f = fixture(), fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetcher); await expect(f.worker.run()).rejects.toThrow('unavailable');
    expect(f.checkpoint.update).not.toHaveBeenCalled(); expect(f.state.sequence).toBe(0n);
    fetcher.mockResolvedValue(new Response(null, { status: 200 })); await f.worker.run(); expect(f.state.sequence).toBe(1n);
  });
  it('rejects insecure production destinations and short secrets', () => {
    fixture(); vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('CMS_REVALIDATION_URL', 'http://localhost/api/cms-revalidate'); expect(cacheWorkerConfig).toThrow();
    vi.stubEnv('CMS_REVALIDATION_URL', 'https://user:password@store.test/api'); expect(cacheWorkerConfig).toThrow();
    vi.stubEnv('CMS_REVALIDATION_URL', 'https://store.test/api'); vi.stubEnv('CMS_REVALIDATION_SECRET', 'short'); expect(cacheWorkerConfig).toThrow();
  });
});
