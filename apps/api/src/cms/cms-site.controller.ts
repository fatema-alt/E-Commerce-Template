import { Body, Controller, Get, Header, Inject, Param, Post, Put, Query, Req, Res, SetMetadata, UseInterceptors, BadRequestException, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { exact, UUID } from '@commerce/visual-document';
import type { SiteContext } from '@commerce/visual-document/site';
import type { AdminRequest } from '../auth/auth.guard.js';
import { CmsService } from './cms.service.js';
import { CmsSiteService } from './cms-site.service.js';
import { CmsNoStoreInterceptor } from './cms.controller.js';
import { siteContent, siteEnabled, releaseTargets } from './cms-site-policy.js';
import { validateSiteRelease } from '@commerce/visual-document/site';
import { assertVisualAssetCapabilities } from './cms-asset-capabilities.js';
import { safeUrl } from '@commerce/visual-document';
import { validateCmsKey, assetIds } from './cms-validation.js';
import { visualDraftBody, visualRestoreBody, visualInteger, visualQueryInteger, visualRevisionBody } from './cms-visual.dto.js';
import { CmsQueryDto } from './cms.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

const kinds = { templates: 'BUILDER_TEMPLATE', designs: 'DESIGN_SYSTEM', releases: 'SITE_RELEASE' } as const;
function kindFor(name: string, key?: string) {
  if (!siteEnabled()) throw new BadRequestException('Visual site management is disabled');
  if (!Object.hasOwn(kinds, name)) throw new NotFoundException('Site resource not found');
  if (key !== undefined) { validateCmsKey(key); if (name === 'releases' && key !== 'default') throw new BadRequestException('Only the default site release is supported'); }
  return kinds[name as keyof typeof kinds];
}
function publicationBody(body: unknown, schedule = false) {
  try { exact(body, schedule ? ['version', 'expectedRevision', 'dependencies', 'scheduledAt'] : ['version', 'expectedRevision', 'dependencies']); }
  catch { throw new BadRequestException('Expected exact release version, revision and dependency revisions'); }
  const dependencies = body.dependencies;
  if (!dependencies || typeof dependencies !== 'object' || Array.isArray(dependencies) || Object.keys(dependencies).length > 65) throw new BadRequestException('Invalid dependency revisions');
  for (const [id, revision] of Object.entries(dependencies)) { if (!UUID.test(id)) throw new BadRequestException('Invalid dependency document ID'); visualInteger(revision); }
  if (schedule && (typeof body.scheduledAt !== 'string' || body.scheduledAt.length > 40)) throw new BadRequestException('Invalid schedule');
  return { version: visualInteger(body.version, 1), revision: visualInteger(body.expectedRevision), dependencies: dependencies as Record<string, number>, at: body.scheduledAt as string };
}
@Controller('admin/cms/visual/site')
@SetMetadata('roles', ['ADMIN', 'SUPER_ADMIN'])
@UseInterceptors(CmsNoStoreInterceptor)
export class CmsSiteController {
  constructor(@Inject(CmsService) private readonly cms: CmsService, @Inject(CmsSiteService) private readonly site: CmsSiteService, @Inject(PrismaService) private readonly db: PrismaService) {}
  @Get(':kind') list(@Param('kind') name: string, @Query('page') page?: string) {
    return this.cms.list(Object.assign(new CmsQueryDto(), { kind: kindFor(name), page: visualQueryInteger(page, 1, 1000000) }));
  }
  private async assetProjection(content: unknown) {
    const ids = assetIds(content);
    const rows = await this.db.cmsMediaAsset.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true, url: true, thumbnailUrl: true, mimeType: true, altText: true } });
    if (rows.length !== ids.length || rows.some((row) => !row.url || !safeUrl(row.url) || (row.thumbnailUrl && !safeUrl(row.thumbnailUrl)))) throw new BadRequestException('Site media unavailable');
    assertVisualAssetCapabilities(content, rows);
    return rows;
  }
  private dependencyProjection(kind: string, content: unknown) {
    return kind === 'SITE_RELEASE' ? this.db.$transaction(async (tx) => (await releaseTargets(tx, validateSiteRelease(content))).map((target) => ({ documentId: target.documentId, versionId: target.id, revision: target.document.revision, key: target.document.key, kind: target.document.kind, version: target.version })), { isolationLevel: 'RepeatableRead' }) : Promise.resolve([]);
  }
  @Get(':kind/:key') async load(@Param('kind') name: string, @Param('key') key: string) {
    const kind = kindFor(name, key), doc = await this.cms.inspect(kind, key);
    const latest = doc.latestVersion;
    if (!latest) throw new NotFoundException('Site draft not found');
    const content = siteContent(kind, latest.content);
    return { capabilities: { commerce: process.env.CMS_VISUAL_COMMERCE_ENABLED === 'true', previewSessions: process.env.CMS_VISUAL_PREVIEW_SESSIONS_ENABLED === 'true', autosave: name === 'templates' && process.env.CMS_VISUAL_AUTOSAVE_ENABLED === 'true', retrySafe: name === 'templates' && process.env.CMS_VISUAL_AUTOSAVE_ENABLED === 'true' }, documentId: doc.id, key, kind, revision: doc.revision, content, latestVersion: { version: latest.version, versionId: latest.id, contentHash: latest.contentHash }, publishedVersionId: doc.publishedVersionId, publishedVersion: doc.publication?.version ?? null, scheduledAt: doc.scheduledAt, assets: await this.assetProjection(content), dependencies: await this.dependencyProjection(kind, content) };
  }
  @Put(':kind/:key/draft') save(@Param('kind') name: string, @Param('key') key: string, @Body() body: unknown, @Req() req: AdminRequest) {
    const dto = visualDraftBody(body, name === 'templates');
    if (dto.operation && process.env.CMS_VISUAL_AUTOSAVE_ENABLED !== 'true') throw new BadRequestException('Retry-safe saves are disabled');
    return this.cms.draft(kindFor(name, key), key, dto.content, dto.expectedRevision, req.admin!.id, undefined, dto.operation);
  }
  @Get(':kind/:key/versions') async history(@Param('kind') name: string, @Param('key') key: string, @Query('page') page?: string) {
    const result = await this.cms.history(kindFor(name, key), key, Object.assign(new CmsQueryDto(), { page: visualQueryInteger(page, 1, 1000000) }));
    return { ...result, items: result.items.map((item) => ({ ...item, versionId: item.id })) };
  }
  @Get(':kind/:key/versions/:version') async version(@Param('kind') name: string, @Param('key') key: string, @Param('version') number: string) {
    const kind = kindFor(name, key), version = await this.cms.version(kind, key, visualQueryInteger(number, 1, 2147483646));
    const content = siteContent(kind, version.content);
    return { version: version.version, versionId: version.id, contentHash: version.contentHash, content, assets: await this.assetProjection(content), dependencies: await this.dependencyProjection(kind, content) };
  }
  @Post(':kind/:key/restore') restore(@Param('kind') name: string, @Param('key') key: string, @Body() body: unknown, @Req() req: AdminRequest) {
    const dto = visualRestoreBody(body);
    return this.cms.draft(kindFor(name, key), key, undefined, dto.expectedRevision, req.admin!.id, { restoreSiteVersion: dto.sourceVersion });
  }
  @Post('releases/default/publish') @SetMetadata('roles', ['SUPER_ADMIN'])
  publish(@Body() body: unknown, @Req() req: AdminRequest) { const dto = publicationBody(body); return this.site.publish(dto.revision, dto.version, req.admin!.id, dto.dependencies); }
  @Post('releases/default/rollback') @SetMetadata('roles', ['SUPER_ADMIN'])
  rollback(@Body() body: unknown, @Req() req: AdminRequest) { const dto = publicationBody(body); return this.site.publish(dto.revision, dto.version, req.admin!.id, dto.dependencies, true); }
  @Post('releases/default/schedule') @SetMetadata('roles', ['SUPER_ADMIN'])
  schedule(@Body() body: unknown, @Req() req: AdminRequest) { const dto = publicationBody(body, true); return this.site.schedule(dto.revision, dto.version, req.admin!.id, dto.dependencies, dto.at); }
  @Post('releases/default/unpublish') @SetMetadata('roles', ['SUPER_ADMIN'])
  withdraw(@Body() body: unknown, @Req() req: AdminRequest) { kindFor('releases', 'default'); return this.cms.withdraw('SITE_RELEASE', 'default', visualRevisionBody(body), req.admin!.id); }
  @Post('releases/default/cancel-schedule') @SetMetadata('roles', ['SUPER_ADMIN'])
  cancel(@Body() body: unknown, @Req() req: AdminRequest) { kindFor('releases', 'default'); return this.cms.cancelSchedule('SITE_RELEASE', 'default', visualRevisionBody(body), req.admin!.id); }
}
@Controller('storefront/cms/site')
@SetMetadata('public', true)
@UseInterceptors(CmsNoStoreInterceptor)
export class CmsSitePublicController {
  constructor(@Inject(CmsSiteService) private readonly site: CmsSiteService) {}
  @Get('render-context') @Header('Cache-Control', 'no-store')
  async render(@Query() query: unknown, @Res({ passthrough: true }) response: Response) {
    try { exact(query, ['route', 'productId', 'categoryId', 'pageKey'], ['route']); }
    catch { throw new BadRequestException('Invalid site context'); }
    if (!['home', 'product', 'shop', 'category', 'search', 'notFound', 'customPage'].includes(String(query.route))) throw new BadRequestException('Invalid route type');
    for (const field of ['productId', 'categoryId']) if (query[field] !== undefined && (typeof query[field] !== 'string' || !UUID.test(query[field] as string))) throw new BadRequestException('Invalid resource ID');
    if (query.pageKey !== undefined) { if (typeof query.pageKey !== 'string') throw new BadRequestException('Invalid page key'); validateCmsKey(query.pageKey); }
    if ((query.productId !== undefined && query.route !== 'product') || (query.categoryId !== undefined && query.route !== 'category') || (query.pageKey !== undefined && query.route !== 'customPage')) throw new BadRequestException('Context fields do not match route');
    const result = await this.site.render(query as SiteContext);
    // Nest's default null response is an empty body, not the JSON null required
    // by the public contract. A never-configured release must remain distinct
    // from malformed JSON or an outage in the Storefront reader.
    if (result === null) { response.json(null); return; }
    return result;
  }
}
