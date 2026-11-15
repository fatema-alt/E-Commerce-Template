import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  isVisualContent,
  safeUrl,
  validateVisualDocument,
} from '@commerce/visual-document';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CmsService } from './cms.service.js';
import { assetIds, visualPagesEnabled } from './cms-validation.js';
import { visualInteger, validateVisualPageKey } from './cms-visual.dto.js';
import { assertVisualAssetCapabilities } from './cms-asset-capabilities.js';
import { siteEnabled } from './cms-site-policy.js';

export function canonicalDraft(content: unknown) {
  if (!isVisualContent(content))
    throw new ConflictException(
      'Document format conflict: visual PAGE required',
    );
  try {
    return validateVisualDocument(content);
  } catch {
    throw new BadRequestException(
      'Invalid or unsupported canonical visual document',
    );
  }
}
@Injectable()
export class CmsVisualService {
  constructor(
    private readonly db: PrismaService,
    private readonly cms: CmsService,
  ) {}
  async pages(page: number, limit: number) {
    visualInteger(page, 1, 1000000); visualInteger(limit, 1, 100);
    return this.db.$transaction(async (tx) => {
      const items = await tx.$queryRaw<{ id: string; key: string; state: string; revision: number; version: number; publishedVersionId: string | null }[]>`SELECT d.id, d.key, d.state::text AS state, d.revision, d."publishedVersionId", v.version FROM cms_documents d CROSS JOIN LATERAL (SELECT content, version FROM cms_versions WHERE "documentId" = d.id ORDER BY version DESC LIMIT 1) v WHERE d.kind = 'PAGE' AND v.content->>'format' = 'ds-mart-page' ORDER BY d."updatedAt" DESC, d.id LIMIT ${limit} OFFSET ${(page - 1) * limit}`;
      const [count] = await tx.$queryRaw<{ total: bigint }[]>`SELECT COUNT(*) AS total FROM cms_documents d CROSS JOIN LATERAL (SELECT content FROM cms_versions WHERE "documentId" = d.id ORDER BY version DESC LIMIT 1) v WHERE d.kind = 'PAGE' AND v.content->>'format' = 'ds-mart-page'`;
      return { items, total: Number(count.total), page, limit };
    }, { isolationLevel: 'RepeatableRead' });
  }
  private async document(tx: Prisma.TransactionClient, key: string) {
    const doc = await tx.cmsDocument.findUnique({
      where: { kind_key: { kind: 'PAGE', key } },
    });
    if (!doc) throw new NotFoundException('Visual document not found');
    const latest = await tx.cmsVersion.findFirst({
      where: { documentId: doc.id },
      orderBy: { version: 'desc' },
    });
    if (!latest) throw new NotFoundException('Visual draft not found');
    canonicalDraft(latest.content);
    return { doc, latest };
  }
  private async assets(tx: Prisma.TransactionClient, content: unknown) {
    const ids = assetIds(content);
    const rows = ids.length
      ? await tx.cmsMediaAsset.findMany({
          where: { id: { in: ids }, deletedAt: null },
          select: {
            id: true,
            url: true,
            thumbnailUrl: true,
            altText: true,
            mimeType: true,
            width: true,
            height: true,
          },
        })
      : [];
    if (
      rows.length !== ids.length ||
      rows.some(
        (row) =>
          !row.url ||
          !safeUrl(row.url) ||
          (row.thumbnailUrl && !safeUrl(row.thumbnailUrl)),
      )
    )
      throw new BadRequestException(
        'Visual document references unavailable media',
      );
    assertVisualAssetCapabilities(content, rows);
    return rows.map((row) => ({
      id: row.id,
      url: row.url,
      thumbnailUrl: row.thumbnailUrl,
      altText: row.altText,
      mimeType: row.mimeType,
      width: row.width,
      height: row.height,
    }));
  }
  async load(key: string) {
    validateVisualPageKey(key);
    return this.db.$transaction(
      async (tx) => {
        const { doc, latest } = await this.document(tx, key);
        const publication = doc.publishedVersionId
          ? await tx.cmsVersion.findFirst({
              where: { documentId: doc.id, id: doc.publishedVersionId },
            })
          : null;
        if (publication) canonicalDraft(publication.content);
        return {
          documentId: doc.id,
          key,
          revision: doc.revision,
          state: doc.state,
          latestVersion: {
            versionId: latest.id,
            version: latest.version,
            contentHash: latest.contentHash,
            createdAt: latest.createdAt,
          },
          publication: publication
            ? {
                versionId: publication.id,
                version: publication.version,
                contentHash: publication.contentHash,
              }
            : null,
          content: canonicalDraft(latest.content),
          assets: await this.assets(tx, latest.content),
          capabilities: {
            commerce: process.env.CMS_VISUAL_COMMERCE_ENABLED === 'true',
            save: true,
            restoreToDraft: true,
            publish: visualPagesEnabled(),
            schedule: visualPagesEnabled(),
            autosave: process.env.CMS_VISUAL_AUTOSAVE_ENABLED === 'true',
            retrySafe: process.env.CMS_VISUAL_AUTOSAVE_ENABLED === 'true',
            previewSessions: process.env.CMS_VISUAL_PREVIEW_SESSIONS_ENABLED === 'true',
            siteDesign: siteEnabled(),
          },
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async save(key: string, content: unknown, revision: number, actor: string, operation?: { id: string; reason: 'manual' | 'autosave' }) {
    if (operation && process.env.CMS_VISUAL_AUTOSAVE_ENABLED !== 'true') throw new BadRequestException('Durable visual saves are disabled');
    validateVisualPageKey(key);
    visualInteger(revision);
    return this.cms.draft(
      'PAGE',
      key,
      canonicalDraft(content),
      revision,
      actor,
      undefined,
      operation,
    );
  }
  async publish(key: string, revision: number, actor: string, version: number, rollback = false) {
    await this.load(key);
    return this.cms.publish('PAGE', key, revision, actor, version, rollback ? 'ROLLED_BACK' : 'PUBLISHED');
  }
  async schedule(key: string, revision: number, actor: string, version: number, at: string) {
    await this.load(key);
    return this.cms.schedule('PAGE', key, revision, actor, at, version);
  }
  async withdraw(key: string, revision: number, actor: string, cancelSchedule = false) {
    await this.load(key);
    return cancelSchedule ? this.cms.cancelSchedule('PAGE', key, revision, actor) : this.cms.withdraw('PAGE', key, revision, actor);
  }
  async history(key: string, page: number, limit: number) {
    validateVisualPageKey(key);
    visualInteger(page, 1, 1000000);
    visualInteger(limit, 1, 100);
    return this.db.$transaction(
      async (tx) => {
        const { doc } = await this.document(tx, key);
        const where = { documentId: doc.id };
        const items = await tx.cmsVersion.findMany({
          where,
          orderBy: { version: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            version: true,
            contentHash: true,
            createdBy: true,
            createdAt: true,
          },
        });
        return {
          items: items.map((v) => ({
            versionId: v.id,
            version: v.version,
            contentHash: v.contentHash,
            createdBy: v.createdBy,
            createdAt: v.createdAt,
          })),
          total: await tx.cmsVersion.count({ where }),
          page,
          limit,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async version(key: string, version: number) {
    validateVisualPageKey(key);
    visualInteger(version, 1);
    return this.db.$transaction(
      async (tx) => {
        const { doc } = await this.document(tx, key);
        const row = await tx.cmsVersion.findFirst({
          where: { documentId: doc.id, version },
        });
        if (!row) throw new NotFoundException('Visual version not found');
        return {
          documentId: doc.id,
          key,
          versionId: row.id,
          version: row.version,
          contentHash: row.contentHash,
          siteDesignEnabled: siteEnabled(),
          createdAt: row.createdAt,
          content: canonicalDraft(row.content),
          assets: await this.assets(tx, row.content),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async restore(
    key: string,
    sourceVersion: number,
    revision: number,
    actor: string,
  ) {
    validateVisualPageKey(key);
    visualInteger(sourceVersion, 1);
    visualInteger(revision);
    // Source lookup and validation happen under the same document lock/CAS as save.
    return this.cms.draft('PAGE', key, undefined, revision, actor, {
      restoreVisualVersion: sourceVersion,
    });
  }
}
