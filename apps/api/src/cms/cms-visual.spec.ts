import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { APP_GUARD } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { request as httpRequest } from 'node:http';
import { Body, Controller, Post } from '@nestjs/common';
import { CmsService } from './cms.service.js';
import { CmsVisualService } from './cms-visual.service.js';
import { CmsVisualController } from './cms-visual.controller.js';
import { CmsAdminController } from './cms.controller.js';
import { installVisualBodyParser } from './cms-visual-body.js';
import { AdminGuard } from '../auth/auth.guard.js';
import { AuthService } from '../auth/auth.service.js';

const visual = (title = 'Visual') => ({
  format: 'ds-mart-page',
  schemaVersion: 2,
  registryVersion: 1,
  title,
  design: { source: 'site' },
  tree: [],
});
@Controller('legacy-body-probe')
class LegacyBodyProbe {
  @Post() body(@Body() value: unknown) {
    return value;
  }
}
// Transactional in-memory fixture: verifies service writes/projections, not PostgreSQL locks.
function fixture() {
  let state: any = { doc: null, versions: [], audits: [], assets: [] };
  let queue = Promise.resolve();
  function txFor(s: any) {
    return {
      $executeRaw: vi.fn().mockResolvedValue(0),
      cmsDocument: {
        findUnique: async ({ where, include }: any) =>
          s.doc &&
          where.kind_key.kind === s.doc.kind &&
          where.kind_key.key === s.doc.key
            ? include
              ? {
                  ...s.doc,
                  versions: [s.versions.at(-1)].filter(Boolean),
                  publication:
                    s.versions.find(
                      (v: any) => v.id === s.doc.publishedVersionId,
                    ) ?? null,
                }
              : s.doc
            : null,
        create: async ({ data }: any) =>
          (s.doc = {
            ...data,
            revision: 0,
            state: 'DRAFT',
            publishedVersionId: null,
            scheduledVersionId: null,
            scheduledAt: null,
          }),
        updateMany: async ({ where }: any) => {
          if (s.doc.revision !== where.revision) return { count: 0 };
          s.doc.revision++;
          return { count: 1 };
        },
      },
      cmsVersion: {
        findFirst: async ({ where }: any) =>
          [...s.versions]
            .reverse()
            .find(
              (v: any) =>
                v.documentId === where.documentId &&
                (!where.id || where.id === v.id) &&
                (!where.version || where.version === v.version),
            ) ?? null,
        findMany: async ({ where, skip = 0, take = 25 }: any) =>
          s.versions
            .filter((v: any) => v.documentId === where.documentId)
            .reverse()
            .slice(skip, skip + take),
        count: async () => s.versions.length,
        create: async ({ data }: any) => {
          const v = {
            ...data,
            id: `v${s.versions.length + 1}`,
            createdAt: new Date(),
          };
          s.versions.push(v);
          return v;
        },
      },
      cmsMediaAsset: {
        findMany: async ({ where }: any) =>
          s.assets.filter(
            (a: any) => where.id.in.includes(a.id) && !a.deletedAt,
          ),
      },
      cmsAssetReference: { createMany: vi.fn() },
      cmsAuditEvent: {
        create: async ({ data }: any) => {
          s.audits.push(data);
        },
      },
      cmsPublicationEvent: {
        create: vi.fn(() => {
          throw Error('Must not publish');
        }),
      },
    };
  }
  const db = {
    get cmsDocument() {
      return txFor(state).cmsDocument;
    },
    get cmsVersion() {
      return txFor(state).cmsVersion;
    },
    $transaction: (work: any) => {
      const result = queue.then(async () => {
        const draft = structuredClone(state);
        const out = await work(txFor(draft));
        state = draft;
        return out;
      });
      queue = result.catch(() => {});
      return result;
    },
  };
  const cms = new CmsService(db as never);
  const service = new CmsVisualService(db as never, cms);
  return { service, cms, state: () => state };
}

describe('Visual CMS dedicated draft lifecycle', () => {
  it('creates snapshots, validates load/history/exact versions and restores without touching publication/schedule', async () => {
    const f = fixture();
    const first = await f.service.save('about-us', visual('First'), 0, 'admin');
    await f.service.save('about-us', visual('Second'), first.revision, 'admin');
    const s = f.state();
    s.doc.state = 'PUBLISHED';
    s.doc.publishedVersionId = 'v1';
    s.doc.scheduledVersionId = 'v2';
    s.doc.scheduledAt = new Date('2030-01-01');
    const pointers = structuredClone(s.doc);
    const restored = await f.service.restore('about-us', 1, 2, 'other-admin');
    expect(restored.revision).toBe(3);
    expect(f.state().versions.map((v: any) => v.content.title)).toEqual([
      'First',
      'Second',
      'First',
    ]);
    expect(f.state().doc).toEqual({ ...pointers, revision: 3 });
    expect(f.state().audits.at(-1).metadata).toEqual({
      reason: 'restore',
      sourceVersion: 1,
    });
    expect((await f.service.load('about-us')).content.title).toBe('First');
    expect((await f.service.version('about-us', 2)).content.title).toBe(
      'Second',
    );
    expect((await f.service.history('about-us', 1, 1)).items).toHaveLength(1);
    expect(
      (await f.service.history('about-us', 1, 1)).items[0],
    ).not.toHaveProperty('content');
    await expect(f.service.version('another-page', 1)).rejects.toThrow(
      /not found/i,
    );
    await expect(
      f.service.restore('another-page', 1, 0, 'admin'),
    ).rejects.toThrow(/not found/i);
    await expect(f.service.version('about-us', 99)).rejects.toThrow(
      /not found/i,
    );
  });
  it('rejects missing/legacy/corrupt content, reserved keys, unsafe properties and invalid versions', async () => {
    const f = fixture();
    await expect(f.service.load('about-us')).rejects.toThrow(/not found/i);
    for (const key of [
      'cart',
      'checkout',
      'api',
      'product',
      'shop',
      'orders',
      'search',
      '../home',
      'UPPER',
    ])
      await expect(f.service.save(key, visual(), 0, 'admin')).rejects.toThrow();
    await expect(
      f.service.save('about-us', { title: 'Legacy', sections: [] }, 0, 'admin'),
    ).rejects.toThrow();
    await expect(
      f.service.save(
        'about-us',
        { ...visual(), unsafe: '<script>' },
        0,
        'admin',
      ),
    ).rejects.toThrow();
    await f.service.save('about-us', visual(), 0, 'admin');
    await expect(f.service.version('about-us', 0)).rejects.toThrow();
    f.state().versions[0].content = { title: 'Legacy', sections: [] };
    await expect(f.service.load('about-us')).rejects.toThrow(/format/i);
    await expect(
      f.service.save('about-us', visual(), 1, 'admin'),
    ).rejects.toThrow(/format/i);
    await expect(f.service.restore('about-us', 1, 1, 'admin')).rejects.toThrow(
      /format/i,
    );
    f.state().versions[0].content = { ...visual(), registryVersion: 99 };
    await expect(f.service.load('about-us')).rejects.toThrow();
    await expect(f.service.version('about-us', 1)).rejects.toThrow();
  });
  it('rolls back stale/concurrent saves and restores and oversized documents', async () => {
    const f = fixture();
    await f.service.save('about-us', visual(), 0, 'admin');
    const race = await Promise.allSettled([
      f.service.save('about-us', visual('A'), 1, 'admin'),
      f.service.restore('about-us', 1, 1, 'admin'),
    ]);
    expect(race.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(f.state().versions).toHaveLength(2);
    await expect(
      f.service.restore('about-us', 99, 2, 'admin'),
    ).rejects.toThrow();
    await expect(
      f.service.save(
        'about-us',
        { ...visual(), title: 'x'.repeat(200001) },
        2,
        'admin',
      ),
    ).rejects.toThrow();
    expect(f.state().versions).toHaveLength(2);
  });
  it('validates persistent asset projections on save, load, exact version and restore', async () => {
    const f = fixture();
    const assetId = '69c7efc5-0898-4545-8546-63951233d183';
    const image = {
      ...visual(),
      tree: [
        {
          id: '486453da-1a17-4b46-81fe-1a08273787a5',
          type: 'media.image',
          props: { src: { assetId }, alt: 'Image', width: 100 },
          styles: {
            source: 'local',
            values: {
              background: '#ffffff',
              color: '#000000',
              padding: 0,
              margin: 0,
              radius: 0,
            },
            bindings: {},
          },
          slots: {},
        },
      ],
    };
    await expect(f.service.save('about-us', image, 0, 'admin')).rejects.toThrow(
      /media/i,
    );
    expect(f.state().doc).toBeNull();
    f.state().assets.push({
      id: assetId,
      url: '/uploads/cms/image.webp',
      thumbnailUrl: null,
      mimeType: 'image/webp',
      storageKey: 'private',
      uploadedBy: 'another-admin',
    });
    await f.service.save('about-us', image, 0, 'admin');
    expect((await f.service.load('about-us')).assets[0]).not.toHaveProperty(
      'storageKey',
    );
    expect((await f.service.version('about-us', 1)).assets[0].id).toBe(assetId);
    f.state().assets[0].mimeType = 'video/mp4';
    await expect(f.service.load('about-us')).rejects.toThrow(/incompatible/i);
    await expect(f.service.save('about-us', image, 1, 'admin')).rejects.toThrow(/incompatible/i);
    await expect(f.service.restore('about-us', 1, 1, 'admin')).rejects.toThrow(/incompatible/i);
    f.state().assets[0].mimeType = 'image/webp';
    f.state().assets[0].url = '/api/v1/builder-lab/media/temp.webp';
    await expect(f.service.load('about-us')).rejects.toThrow(/media/i);
    await expect(f.service.save('about-us', image, 1, 'admin')).rejects.toThrow(
      /media/i,
    );
    await expect(f.service.restore('about-us', 1, 1, 'admin')).rejects.toThrow(
      /media/i,
    );
    expect(f.state().versions).toHaveLength(1);
  });
  it('protects an incompatible publication and keeps generic legacy saves working', async () => {
    const f = fixture();
    const legacy = { title: 'Legacy', sections: [] };
    await f.cms.draft('PAGE', 'about-us', legacy, 0, 'admin');
    await f.cms.draft('PAGE', 'about-us', legacy, 1, 'admin');
    expect(f.state().versions).toHaveLength(2);
    await expect(
      f.cms.draft('PAGE', 'cart', visual(), 0, 'admin'),
    ).rejects.toThrow(/reserved/i);
    f.state().doc.publishedVersionId = 'v1';
    f.state().versions[1].content = visual();
    await expect(f.service.load('about-us')).rejects.toThrow(/format/i);
    await expect(
      f.service.save('about-us', visual(), 2, 'admin'),
    ).rejects.toThrow(/format/i);
    await expect(f.service.restore('about-us', 2, 2, 'admin')).rejects.toThrow(
      /format/i,
    );
    expect(f.state().versions).toHaveLength(2);
  });
});

describe('Visual CMS HTTP guards and request bounds', () => {
  let app: NestExpressApplication | undefined;
  afterEach(async () => {
    await app?.close();
  });
  async function start() {
    const f = fixture();
    const module = await Test.createTestingModule({
      controllers: [CmsVisualController, CmsAdminController, LegacyBodyProbe],
      providers: [
        { provide: CmsVisualService, useValue: f.service },
        { provide: CmsService, useValue: f.cms },
        {
          provide: AuthService,
          useValue: {
            session: async (token: string) =>
              ['ADMIN', 'SUPER_ADMIN', 'STAFF', 'MANAGER'].includes(token)
                ? { id: token, role: token }
                : null,
          },
        },
        { provide: APP_GUARD, useClass: AdminGuard },
      ],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix('api/v1');
    installVisualBodyParser(app);
    await app.listen(0, '127.0.0.1');
    return request(app.getHttpServer());
  }
  const path = '/api/v1/admin/cms/visual/pages/about-us';
  const headers = {
    Cookie: 'commerce_admin_session=ADMIN',
    'X-Commerce-Admin': '1',
    Origin: 'http://localhost:3001',
  };
  it('enforces sessions, explicit read/write roles and CSRF; lifecycle is SUPER_ADMIN-only and opt-in', async () => {
    const http = await start();
    await http.get(path).expect(401);
    for (const role of ['STAFF', 'MANAGER', 'expired']) {
      const status = role === 'expired' ? 401 : 403;
      const h = { ...headers, Cookie: `commerce_admin_session=${role}` };
      await http.get(path).set(h).expect(status);
      await http
        .get(path + '/versions')
        .set(h)
        .expect(status);
      await http
        .get(path + '/versions/1')
        .set(h)
        .expect(status);
      await http
        .put(path + '/draft')
        .set(h)
        .send({ content: visual(), expectedRevision: 0 })
        .expect(status);
      await http
        .post(path + '/restore')
        .set(h)
        .send({ sourceVersion: 1, expectedRevision: 0 })
        .expect(status);
    }
    await http
      .put(path + '/draft')
      .set('Cookie', headers.Cookie)
      .send({ content: visual(), expectedRevision: 0 })
      .expect(403);
    await http
      .put(path + '/draft')
      .set(headers)
      .set('Origin', 'https://evil.example')
      .send({ content: visual(), expectedRevision: 0 })
      .expect(403);
    await http
      .put(path + '/draft')
      .set(headers)
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ content: visual(), expectedRevision: 0 })
      .expect(403);
    await http
      .put(path + '/draft')
      .set(headers)
      .send({ content: visual(), expectedRevision: 0 })
      .expect(200);
    await http
      .get(path)
      .set('Cookie', 'commerce_admin_session=SUPER_ADMIN')
      .expect(200)
      .expect('Cache-Control', 'no-store');
    for (const suffix of ['', '/versions', '/events', '/versions/1'])
      await http
        .get('/api/v1/admin/cms/PAGE/about-us' + suffix)
        .set('Cookie', 'commerce_admin_session=STAFF')
        .expect(403);
    await http.get('/api/v1/admin/cms/PAGE/about-us').set(headers).expect(200);
    await http
      .post(path + '/publish')
      .set(headers)
      .send({})
      .expect(403);
    await http
      .post(path + '/schedule')
      .set(headers)
      .send({})
      .expect(403);
    await http
      .post(path + '/rollback')
      .set(headers)
      .send({})
      .expect(403);
    await http.post(path + '/publish')
      .set({ ...headers, Cookie: 'commerce_admin_session=SUPER_ADMIN' })
      .send({ expectedRevision: 1, version: 1 }).expect(400);
  });
  it('preserves generic legacy content reads for existing staff sessions', async () => {
    const http = await start();
    const legacy = { title: 'Legacy', sections: [] };
    await http
      .patch('/api/v1/admin/cms/PAGE/legacy-page/draft')
      .set(headers)
      .send({ content: legacy, expectedRevision: 0 })
      .expect(200);
    await http
      .get('/api/v1/admin/cms/PAGE/legacy-page')
      .set('Cookie', 'commerce_admin_session=STAFF')
      .expect(200);
  });
  it('validates request DTOs, history/version/restore and returns HTTP 413 for bounded body overflow', async () => {
    const http = await start();
    await http
      .put(path + '/draft')
      .set(headers)
      .send({
        content: visual(),
        expectedRevision: 0,
        operationId: 'unsupported',
      })
      .expect(400);
    await http
      .put(path + '/draft')
      .set(headers)
      .send({ content: visual(), expectedRevision: -1 })
      .expect(400);
    await http
      .put(path + '/draft')
      .set(headers)
      .send({ content: visual(), expectedRevision: 0 })
      .expect(200);
    await http
      .put(path + '/draft')
      .set(headers)
      .send({ content: visual(), expectedRevision: 0 })
      .expect(409);
    await http
      .get(path + '/versions?page=0')
      .set(headers)
      .expect(400);
    await http
      .get(path + '/versions/1')
      .set(headers)
      .expect(200);
    await http
      .get(path + '/versions/999')
      .set(headers)
      .expect(404);
    await http
      .post(path + '/restore')
      .set(headers)
      .send({ sourceVersion: 1, expectedRevision: 1 })
      .expect(201);
    await http
      .post(path + '/restore')
      .set(headers)
      .send({ sourceVersion: 0, expectedRevision: 2 })
      .expect(400);
    await http
      .post(path + '/restore')
      .set(headers)
      .send({ sourceVersion: 1, expectedRevision: 1 })
      .expect(409);
    await http
      .put('/api/v1/admin/cms/visual/pages/cart/draft')
      .set(headers)
      .send({ content: visual(), expectedRevision: 0 })
      .expect(400);
    await http
      .get(path + '/versions/1e1')
      .set(headers)
      .expect(400);
    // Valid >100KB canonical tree must pass this route's parser, not default 100KB.
    const large = visual() as any;
    for (let i = 0; i < 25; i++)
      large.tree.push({
        id: `${i.toString(16).padStart(8, '0')}-0898-4545-8546-63951233d183`,
        type: 'text.paragraph',
        props: { text: 'x'.repeat(4500), size: 16 },
        styles: {
          source: 'local',
          values: {
            background: '#ffffff',
            color: '#000000',
            padding: 0,
            margin: 0,
            radius: 0,
          },
          bindings: {},
        },
        slots: {},
      });
    await http
      .put(path + '/draft')
      .set(headers)
      .send({ content: large, expectedRevision: 2 })
      .expect(200);
    await http
      .post('/api/v1/legacy-body-probe')
      .set(headers)
      .send({ content: large })
      .expect(413);
    const invalid = { ...large, title: 'x'.repeat(5000) };
    await http
      .put(path + '/draft')
      .set(headers)
      .send({ content: invalid, expectedRevision: 3 })
      .expect(400);
    const overContract = structuredClone(large);
    for (let i = 25; i < 43; i++) {
      const node = structuredClone(large.tree[0]);
      node.id = `${i.toString(16).padStart(8, '0')}-0898-4545-8546-63951233d183`;
      overContract.tree.push(node);
    }
    expect(Buffer.byteLength(JSON.stringify(overContract))).toBeGreaterThan(
      200000,
    );
    expect(Buffer.byteLength(JSON.stringify(overContract))).toBeLessThan(
      220000,
    );
    await http
      .put(path + '/draft')
      .set(headers)
      .send({ content: overContract, expectedRevision: 3 })
      .expect(400);
    await http
      .put(path + '/draft')
      .set(headers)
      .send({ content: visual('x'.repeat(220001)), expectedRevision: 2 })
      .expect(413)
      .expect('Cache-Control', 'no-store');
    // Chunked transfer cannot bypass the streamed byte bound via Content-Length.
    const address = app!.getHttpServer().address();
    if (!address || typeof address === 'string')
      throw new Error('Expected a TCP test server address');
    const port = address.port;
    const status = await new Promise<number | undefined>((resolve, reject) => {
      const req = httpRequest(
        {
          hostname: '127.0.0.1',
          port,
          path: path + '/draft',
          method: 'PUT',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            'Transfer-Encoding': 'chunked',
          },
        },
        (res) => {
          res.resume();
          res.on('end', () => resolve(res.statusCode));
        },
      );
      req.on('error', reject);
      req.write(
        JSON.stringify({
          content: visual('x'.repeat(220001)),
          expectedRevision: 3,
        }),
      );
      req.end();
    });
    expect(status).toBe(413);
    await http
      .put(path + '/draft')
      .set(headers)
      .set('Content-Type', 'application/json')
      .send('{bad')
      .expect(400);
  });
});
