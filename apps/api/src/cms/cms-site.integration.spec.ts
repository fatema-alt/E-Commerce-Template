import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import { defaultDesign } from '@commerce/visual-document/design';
import { CmsService } from './cms.service.js';
import { CmsSiteService } from './cms-site.service.js';
import { CmsQueryDto } from './cms.dto.js';
import { Test } from '@nestjs/testing';
import { APP_GUARD } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { CmsSiteController, CmsSitePublicController } from './cms-site.controller.js';
import { CmsAdminController, CmsPublicController } from './cms.controller.js';
import { AuthService } from '../auth/auth.service.js';
import { AdminGuard } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { installVisualBodyParser } from './cms-visual-body.js';

describe.skipIf(!process.env.CMS_TEST_DATABASE_URL)('Atomic site release PostgreSQL integration', () => {
  let db: PrismaClient, cms: CmsService, site: CmsSiteService, actor: string;
  beforeAll(async () => {
    const url = new URL(process.env.CMS_TEST_DATABASE_URL!);
    if (!url.pathname.startsWith('/commerce_cms_validation_')) throw Error('Isolated CMS database required');
    db = new PrismaClient({ datasourceUrl: url.toString() });
    await db.$connect();
    actor = (await db.adminUser.create({ data: { email: randomUUID() + '@site.test', passwordHash: 'fixture-only', role: 'SUPER_ADMIN' } })).id;
    cms = new CmsService(db as never); site = new CmsSiteService(db as never, cms); site.onModuleInit();
  });
  beforeEach(() => vi.stubEnv('CMS_VISUAL_SITE_ENABLED', 'true'));
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => { await db?.$disconnect(); });
  const page = (title: string) => ({ format: 'ds-mart-page', schemaVersion: 2, registryVersion: 1, title, design: { source: 'site' }, tree: [] });
  async function fixture() {
    const key = 'header-' + randomUUID();
    const header = await cms.draft('BUILDER_TEMPLATE', key, { format: 'ds-mart-template', schemaVersion: 1, type: 'header', name: 'Header', document: page('First header') }, 0, actor);
    const design = await cms.draft('DESIGN_SYSTEM', 'design-' + randomUUID(), { format: 'ds-mart-site-design', schemaVersion: 1, tokens: { ...defaultDesign, colors: { ...defaultDesign.colors, primary: '#123456' } } }, 0, actor);
    const current = await db.cmsDocument.findUnique({ where: { kind_key: { kind: 'SITE_RELEASE', key: 'default' } } });
    const manifest = { format: 'ds-mart-site-release', schemaVersion: 1, designVersionId: design.versionId, assignments: [{ type: 'header', versionId: header.versionId, condition: { scope: 'global' } }] };
    const release = await cms.draft('SITE_RELEASE', 'default', manifest, current?.revision ?? 0, actor);
    return { header, design, release, manifest, key, dependencies: { [header.documentId]: header.revision, [design.documentId]: design.revision } };
  }
  async function dependencies(ids: string[]) {
    const rows = await db.cmsDocument.findMany({ where: { id: { in: ids } } });
    return Object.fromEntries(rows.map((doc) => [doc.id, doc.revision]));
  }
  it('atomically publishes pinned design/templates and rejects standalone lifecycle and mutable dependencies', async () => {
    const f = await fixture();
    expect(await db.cmsVersionDependency.count({ where: { ownerVersionId: f.release.versionId } })).toBe(2);
    await expect(db.cmsVersionDependency.deleteMany({ where: { ownerVersionId: f.release.versionId } })).rejects.toThrow();
    await expect(site.publish(f.release.revision, f.release.version, actor, {})).rejects.toThrow('Dependency revisions');
    await expect(cms.publish('BUILDER_TEMPLATE', f.key, 1, actor, 1)).rejects.toThrow('atomic site release');
    await site.publish(f.release.revision, f.release.version, actor, f.dependencies);
    const output = await site.render({ route: 'customPage', pageKey: 'about' });
    expect(output?.header?.title).toBe('First header');
    expect(output?.design?.colors.primary).toBe('#123456');
    expect(output?.body).toBeNull();
    const header = await db.cmsDocument.findUniqueOrThrow({ where: { id: f.header.documentId } });
    expect(header.publishedVersionId).toBe(f.header.versionId);
    await expect(cms.withdraw('BUILDER_TEMPLATE', f.key, header.revision, actor)).rejects.toThrow('Retained site releases');
    const listed = await cms.list(Object.assign(new CmsQueryDto(), { limit: 100 }));
    expect(listed.items.every((doc) => !['SITE_RELEASE', 'DESIGN_SYSTEM', 'BUILDER_TEMPLATE'].includes(doc.kind))).toBe(true);
  });
  it('coherently rolls back all managed publication pointers without mutating historical snapshots', async () => {
    const f = await fixture();
    await site.publish(f.release.revision, f.release.version, actor, f.dependencies);
    const nextHeader = await cms.draft('BUILDER_TEMPLATE', f.key, { format: 'ds-mart-template', schemaVersion: 1, type: 'header', name: 'Header', document: page('Second header') }, 2, actor);
    const next = await cms.draft('SITE_RELEASE', 'default', { ...f.manifest, assignments: [{ ...f.manifest.assignments[0], versionId: nextHeader.versionId }] }, f.release.revision + 1, actor);
    await site.publish(next.revision, next.version, actor, await dependencies([f.header.documentId, f.design.documentId]));
    expect((await site.render({ route: 'home' }))?.header?.title).toBe('Second header');
    await site.publish(next.revision + 1, f.release.version, actor, await dependencies([f.header.documentId, f.design.documentId]), true);
    expect((await site.render({ route: 'home' }))?.header?.title).toBe('First header');
    expect((await db.cmsVersion.findUniqueOrThrow({ where: { id: nextHeader.versionId } })).content).toMatchObject({ document: { title: 'Second header' } });
    expect((await db.cmsDocument.findUniqueOrThrow({ where: { id: f.design.documentId } })).publishedVersionId).toBe(f.design.versionId);
  });
  it('rejects a duplicate concurrent release publication with the same revision', async () => {
    const f = await fixture();
    const results = await Promise.allSettled([site.publish(f.release.revision, f.release.version, actor, f.dependencies), site.publish(f.release.revision, f.release.version, actor, f.dependencies)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect((await db.cmsDocument.findUniqueOrThrow({ where: { id: f.release.documentId } })).revision).toBe(f.release.revision + 1);
  });
  it('schedules exact dependency versions and dispatches through the atomic coordinator', async () => {
    const f = await fixture();
    await site.schedule(f.release.revision, f.release.version, actor, f.dependencies, new Date(Date.now() + 3600000).toISOString());
    await cms.draft('BUILDER_TEMPLATE', f.key, { format: 'ds-mart-template', schemaVersion: 1, type: 'header', name: 'Newer private header', document: page('Never scheduled') }, 1, actor);
    await db.cmsDocument.update({ where: { id: f.release.documentId }, data: { scheduledAt: new Date(0) } });
    const result = await cms.publishDue();
    expect(result.results.find((row) => row.id === f.release.documentId)?.status).toBe('PUBLISHED');
    expect((await site.render({ route: 'home' }))?.header?.title).toBe('First header');
    expect((await db.cmsDocument.findUniqueOrThrow({ where: { id: f.header.documentId } })).publishedVersionId).toBe(f.header.versionId);
  });
  it('enforces real HTTP RBAC, CSRF, bounds, private draft isolation and restore-as-draft on site endpoints', async () => {
    const module = await Test.createTestingModule({ controllers: [CmsSiteController, CmsSitePublicController, CmsAdminController, CmsPublicController], providers: [
      { provide: CmsService, useValue: cms }, { provide: CmsSiteService, useValue: site }, { provide: PrismaService, useValue: db },
      { provide: AuthService, useValue: { session: async (role: string) => ['ADMIN', 'SUPER_ADMIN', 'STAFF'].includes(role) ? { id: actor, role } : null } },
      { provide: APP_GUARD, useClass: AdminGuard },
    ] }).compile();
    const app = module.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix('api/v1'); installVisualBodyParser(app);
    await app.listen(0, '127.0.0.1');
    const http = request(app.getHttpServer()), base = '/api/v1/admin/cms/visual/site';
    const headers = { Cookie: 'commerce_admin_session=ADMIN', 'X-Commerce-Admin': '1', Origin: 'http://localhost:3001' };
    try {
      vi.stubEnv('CMS_VISUAL_SITE_ENABLED', 'false');
      const absent = await http.get('/api/v1/storefront/cms/site/render-context?route=home').expect(200).expect('Content-Type', /json/);
      expect(absent.text).toBe('null');
      vi.stubEnv('CMS_VISUAL_SITE_ENABLED', 'true');
      await http.get(base + '/templates').expect(401);
      await http.get(base + '/templates').set('Cookie', 'commerce_admin_session=STAFF').expect(403);
      const name = 'private-' + randomUUID(), title = 'Never public ' + randomUUID();
      const body = { content: { format: 'ds-mart-template', schemaVersion: 1, type: 'header', name: 'Private', document: page(title) }, expectedRevision: 0 };
      await http.put(`${base}/templates/${name}/draft`).set('Cookie', headers.Cookie).send(body).expect(403);
      await http.put(`${base}/templates/${name}/draft`).set(headers).set('Origin', 'https://evil.test').send(body).expect(403);
      const saved = await http.put(`${base}/templates/${name}/draft`).set(headers).send(body).expect(200);
      await http.get(`${base}/templates/${name}`).set(headers).expect(200).expect('Cache-Control', 'no-store');
      await http.get(`/api/v1/admin/cms/BUILDER_TEMPLATE/${name}`).set('Cookie', 'commerce_admin_session=STAFF').expect(403);
      await http.get(`/api/v1/storefront/cms/BUILDER_TEMPLATE/${name}`).expect(404);
      await http.post(base + '/releases/default/publish').set(headers).send({}).expect(403);
      const publicSite = await http.get('/api/v1/storefront/cms/site/render-context?route=home').expect(200);
      expect(JSON.stringify(publicSite.body)).not.toContain(title);
      await http.get('/api/v1/storefront/cms/site/render-context?route=home&script=evil').expect(400);
      await http.put(`${base}/templates/${name}/draft`).set(headers).send({ ...body, tenantId: 'evil' }).expect(400);
      await http.put(`${base}/templates/${name}/draft`).set(headers).set('Content-Type', 'application/json').send('{"padding":"' + 'x'.repeat(220001) + '"}').expect(413);
      const restored = await http.post(`${base}/templates/${name}/restore`).set(headers).send({ sourceVersion: 1, expectedRevision: saved.body.revision }).expect(201);
      expect(restored.body.version).toBe(2);
      expect((await db.cmsDocument.findUniqueOrThrow({ where: { id: saved.body.documentId } })).publishedVersionId).toBeNull();
    } finally { await app.close(); }
  });
});
