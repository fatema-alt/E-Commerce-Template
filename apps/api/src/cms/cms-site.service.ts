import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException, type OnModuleInit } from '@nestjs/common';
import { Prisma, type CmsDocument, type CmsVersion } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CmsService } from './cms.service.js';
import { assetIds, safeLink } from './cms-validation.js';
import { releaseTargets, siteContent, siteEnabled } from './cms-site-policy.js';
import { validateSiteRelease, validateTemplate, validateSiteDesign, resolveAssignments, type SiteContext } from '@commerce/visual-document/site';
import { safeUrl } from '@commerce/visual-document';
import { assertVisualAssetCapabilities } from './cms-asset-capabilities.js';
import { validateVisualPageKey } from './cms-visual.dto.js';

type Tx = Prisma.TransactionClient;
@Injectable()
export class CmsSiteService implements OnModuleInit {
  constructor(private readonly db: PrismaService, private readonly cms: CmsService) {}
  onModuleInit() { this.cms.registerSiteScheduledPublisher((key) => this.publishDue(key)); }
  private enabled() { if (!siteEnabled()) throw new BadRequestException('Visual site management is disabled'); }
  private async transaction<T>(work: (tx: Tx) => Promise<T>) {
    this.enabled();
    try { return await this.db.$transaction(work, { isolationLevel: 'Serializable', timeout: 15000 }); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) throw new ConflictException('Site release changed concurrently. Reload before retrying.');
      throw error;
    }
  }
  private async lock(tx: Tx, kind: string, key: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cms:' + kind + ':' + key}))`;
    await tx.$executeRaw`SELECT id FROM cms_documents WHERE kind::text = ${kind} AND key = ${key} FOR UPDATE`;
  }
  private async release(tx: Tx, revision?: number, version?: number) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(71421005)`;
    await this.lock(tx, 'SITE_RELEASE', 'default');
    const doc = await tx.cmsDocument.findUnique({ where: { kind_key: { kind: 'SITE_RELEASE', key: 'default' } }, include: { scheduledVersion: true, publication: true } });
    if (!doc) throw new NotFoundException('Site release not found');
    if (revision !== undefined && doc.revision !== revision) throw new ConflictException('Site release revision mismatch');
    const snapshot = version === undefined ? doc.scheduledVersion : await tx.cmsVersion.findFirst({ where: { documentId: doc.id, version } });
    if (version !== undefined && !snapshot) throw new NotFoundException('Exact release version not found');
    return { doc, snapshot };
  }
  private async audit(tx: Tx, doc: CmsDocument, actor: string, action: string, versionId: string | null, metadata?: Prisma.InputJsonValue) {
    await tx.cmsAuditEvent.create({ data: { documentId: doc.id, actorId: actor, action, versionId, metadata } });
    if (['PUBLISHED', 'ROLLED_BACK', 'UNPUBLISHED'].includes(action)) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(71421004)`;
      await tx.cmsPublicationEvent.create({ data: { documentId: doc.id, revision: doc.revision + 1, actorId: actor, action, versionId } });
    }
  }
  private async visibleCategory(tx: Tx, id: string) {
    const seen = new Set<string>();
    let current: string | null = id;
    while (current) {
      if (seen.has(current) || seen.size >= 50) return false;
      seen.add(current);
      const category: { parentId: string | null; isActive: boolean; isVisible: boolean } | null = await tx.category.findUnique({ where: { id: current }, select: { parentId: true, isActive: true, isVisible: true } });
      if (!category?.isActive || !category.isVisible) return false;
      current = category.parentId;
    }
    return true;
  }
  private async resource(tx: Tx, context: SiteContext) {
    if (context.route === 'product') {
      const product = context.productId && await tx.product.findFirst({ where: { id: context.productId, deletedAt: null, status: 'ACTIVE', isActive: true, isVisible: true }, select: { categoryId: true } });
      if (!product || !await this.visibleCategory(tx, product.categoryId)) throw new NotFoundException('Visible product not found');
    }
    if (context.route === 'category' && (!context.categoryId || !await this.visibleCategory(tx, context.categoryId))) throw new NotFoundException('Visible category not found');
  }
  private async prepare(tx: Tx, doc: CmsDocument, snapshot: CmsVersion, expected?: Record<string, number>) {
    const release = validateSiteRelease(snapshot.content);
    const targets = await releaseTargets(tx, release);
    const previous = doc.publishedVersionId ? await tx.cmsVersion.findUnique({ where: { id: doc.publishedVersionId } }) : null;
    const old = previous ? await releaseTargets(tx, validateSiteRelease(previous.content)) : [];
    const union = new Map([...old, ...targets].map((target) => [target.documentId, target]));
    for (const target of [...union.values()].sort((a, b) => `${a.document.kind}:${a.document.key}`.localeCompare(`${b.document.kind}:${b.document.key}`))) await this.lock(tx, target.document.kind, target.document.key);
    if (expected) {
      const keys = targets.map((target) => target.documentId).sort();
      if (JSON.stringify(Object.keys(expected).sort()) !== JSON.stringify(keys) || targets.some((target) => target.document.revision !== expected[target.documentId])) throw new ConflictException('Dependency revisions changed. Reload the complete release.');
    }
    for (const target of targets) {
      if (target.document.kind === 'BUILDER_TEMPLATE' && validateTemplate(target.content).document.registryVersion === 2 && process.env.CMS_VISUAL_COMMERCE_ENABLED !== 'true') throw new BadRequestException('Live commerce bindings are disabled');
      await this.cms.validateVersionAssets(tx, target.content);
    }
    for (const assignment of release.assignments) {
      if (assignment.condition.scope === 'product') await this.resource(tx, { route: 'product', productId: assignment.condition.id });
      if (assignment.condition.scope === 'category') await this.resource(tx, { route: 'category', categoryId: assignment.condition.id });
      if (assignment.condition.scope === 'page') {
        validateVisualPageKey(assignment.condition.key);
        if (!await tx.cmsDocument.findFirst({ where: { kind: 'PAGE', key: assignment.condition.key, state: 'PUBLISHED', publishedVersionId: { not: null } }, select: { id: true } })) throw new BadRequestException('Assigned page must be published');
      }
    }
    return { targets, old };
  }
  private async apply(tx: Tx, doc: CmsDocument, snapshot: CmsVersion, actor: string, rollback: boolean, expected?: Record<string, number>) {
    const { targets, old } = await this.prepare(tx, doc, snapshot, expected);
    const retained = new Set(targets.map((target) => target.documentId));
    for (const target of old) if (!retained.has(target.documentId) && target.document.publishedVersionId) {
      await tx.cmsDocument.update({ where: { id: target.documentId }, data: { state: 'DRAFT', publishedVersionId: null, publishedAt: null, scheduledAt: null, scheduledVersionId: null, scheduledBy: null, revision: { increment: 1 } } });
      await this.audit(tx, target.document, actor, 'UNPUBLISHED', target.document.publishedVersionId);
    }
    for (const target of targets) {
      await tx.cmsDocument.update({ where: { id: target.documentId }, data: { state: 'PUBLISHED', publishedVersionId: target.id, publishedAt: new Date(), scheduledAt: null, scheduledVersionId: null, scheduledBy: null, revision: { increment: 1 } } });
      await this.audit(tx, target.document, actor, rollback ? 'ROLLED_BACK' : 'PUBLISHED', target.id, { siteReleaseVersionId: snapshot.id });
    }
    await tx.cmsDocument.update({ where: { id: doc.id }, data: { state: 'PUBLISHED', publishedVersionId: snapshot.id, publishedAt: new Date(), scheduledAt: null, scheduledVersionId: null, scheduledBy: null, revision: { increment: 1 } } });
    await this.audit(tx, doc, actor, rollback ? 'ROLLED_BACK' : 'PUBLISHED', snapshot.id);
    return { revision: doc.revision + 1, publishedVersion: snapshot.version };
  }
  publish(revision: number, version: number, actor: string, expected: Record<string, number>, rollback = false) {
    return this.transaction(async (tx) => { const { doc, snapshot } = await this.release(tx, revision, version); if (!snapshot) throw new NotFoundException('Exact release version not found'); return this.apply(tx, doc, snapshot, actor, rollback, expected); });
  }
  schedule(revision: number, version: number, actor: string, expected: Record<string, number>, at: string) {
    const date = new Date(at);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now() || date.getTime() > Date.now() + 366 * 86400000) throw new BadRequestException('Schedule must be in the next 366 days');
    return this.transaction(async (tx) => {
      const { doc, snapshot } = await this.release(tx, revision, version);
      if (!snapshot) throw new NotFoundException('Exact release version not found');
      if (doc.state === 'ARCHIVED') throw new ConflictException('Archived release cannot be scheduled');
      await this.prepare(tx, doc, snapshot, expected);
      await tx.cmsDocument.update({ where: { id: doc.id }, data: { scheduledAt: date, scheduledVersionId: snapshot.id, scheduledBy: actor, revision: { increment: 1 } } });
      await this.audit(tx, doc, actor, 'SCHEDULED', snapshot.id, { scheduledAt: date.toISOString() });
      return { revision: revision + 1, version: snapshot.version, scheduledAt: date };
    });
  }
  publishDue(key: string) {
    if (key !== 'default') throw new BadRequestException('Unsupported site release key');
    return this.transaction(async (tx) => {
      const { doc, snapshot } = await this.release(tx);
      if (!snapshot || !doc.scheduledAt || doc.scheduledAt > new Date()) return 'SKIPPED';
      const actor = doc.scheduledBy ? await tx.adminUser.findUnique({ where: { id: doc.scheduledBy } }) : null;
      if (!actor?.isActive || actor.role !== 'SUPER_ADMIN') {
        await tx.cmsDocument.update({ where: { id: doc.id }, data: { scheduledAt: null, scheduledVersionId: null, scheduledBy: null, revision: { increment: 1 } } });
        await this.audit(tx, doc, doc.scheduledBy ?? 'system', 'SCHEDULE_REVOKED', null);
        return 'REVOKED';
      }
      await this.apply(tx, doc, snapshot, actor.id, false);
      return 'PUBLISHED';
    });
  }
  async render(context: SiteContext) {
    if (!siteEnabled()) return null;
    return this.db.$transaction(async (tx) => {
      await this.resource(tx, context);
      const doc = await tx.cmsDocument.findUnique({ where: { kind_key: { kind: 'SITE_RELEASE', key: 'default' } }, include: { publication: true } });
      if (!doc || doc.state !== 'PUBLISHED' || !doc.publication) return null;
      const release = validateSiteRelease(doc.publication.content);
      const choices = resolveAssignments(release, context);
      const ids = [...new Set([...Object.values(choices), ...(release.designVersionId ? [release.designVersionId] : [])])];
      const targets = await tx.cmsVersion.findMany({ where: { id: { in: ids } }, include: { document: true } });
      if (targets.length !== ids.length || targets.some((target) => target.document.state !== 'PUBLISHED' || target.document.publishedVersionId !== target.id)) throw new ServiceUnavailableException('Published site is temporarily unavailable');
      const byId = new Map(targets.map((target) => [target.id, target]));
      const template = (id?: string) => id ? validateTemplate(byId.get(id)!.content).document : null;
      const bodyType = context.route === 'home' ? undefined : context.route;
      const documents = { header: template(choices.header), footer: template(choices.footer), body: template(bodyType ? choices[bodyType] : undefined) };
      const assetKeys = [...new Set(Object.values(documents).flatMap((document) => document ? assetIds(document) : []))];
      const assets = await tx.cmsMediaAsset.findMany({ where: { id: { in: assetKeys }, deletedAt: null }, select: { id: true, url: true, thumbnailUrl: true, altText: true, mimeType: true } });
      if (assets.length !== assetKeys.length || assets.some((asset) => !asset.url || !safeLink(asset.url) || !safeUrl(asset.url))) throw new ServiceUnavailableException('Published media is temporarily unavailable');
      for (const document of Object.values(documents)) if (document) assertVisualAssetCapabilities(document, assets);
      return { releaseVersion: doc.publication.version, design: release.designVersionId ? validateSiteDesign(byId.get(release.designVersionId)!.content).tokens : null, ...documents, assets };
    }, { isolationLevel: 'RepeatableRead' });
  }
  validate(kind: string, content: unknown) { return siteContent(kind, content); }
}
