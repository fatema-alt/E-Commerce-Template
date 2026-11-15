import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { validateSiteDesign, validateSiteRelease, validateTemplate, type SiteRelease } from '@commerce/visual-document/site';

export const legacyCmsKinds = ['PAGE', 'THEME', 'SITE_SETTINGS', 'NAVIGATION'] as const;
export const siteCmsKinds = ['BUILDER_TEMPLATE', 'DESIGN_SYSTEM', 'BUILDER_LIBRARY', 'SITE_RELEASE'] as const;
export const isSiteKind = (kind: string) => (siteCmsKinds as readonly string[]).includes(kind);
export const siteEnabled = () => process.env.CMS_VISUAL_SITE_ENABLED === 'true';
export function siteContent(kind: string, content: unknown): Record<string, unknown> {
  if (!siteEnabled()) throw new BadRequestException('Visual site management is disabled');
  try {
    if (kind === 'BUILDER_TEMPLATE') return validateTemplate(content) as unknown as Record<string, unknown>;
    if (kind === 'DESIGN_SYSTEM') return validateSiteDesign(content) as unknown as Record<string, unknown>;
    if (kind === 'SITE_RELEASE') return validateSiteRelease(content) as unknown as Record<string, unknown>;
  } catch { throw new BadRequestException('Invalid site document'); }
  throw new BadRequestException('Unsupported site document kind');
}
export async function releaseTargets(tx: Prisma.TransactionClient, release: SiteRelease) {
  if (release.designVersionId && release.assignments.some((entry) => entry.versionId === release.designVersionId)) throw new BadRequestException('Design and template dependencies must be distinct');
  const ids = [...new Set([...release.assignments.map((entry) => entry.versionId), ...(release.designVersionId ? [release.designVersionId] : [])])];
  const versions = await tx.cmsVersion.findMany({ where: { id: { in: ids } }, include: { document: true } });
  if (versions.length !== ids.length) throw new BadRequestException('Release dependency unavailable');
  const documents = new Map<string, string>();
  for (const version of versions) {
    if (documents.has(version.documentId) && documents.get(version.documentId) !== version.id)
      throw new ConflictException('A release cannot pin two versions of one document');
    documents.set(version.documentId, version.id);
    if (version.id === release.designVersionId) {
      if (version.document.kind !== 'DESIGN_SYSTEM') throw new BadRequestException('Invalid design dependency');
      validateSiteDesign(version.content);
    } else {
      if (version.document.kind !== 'BUILDER_TEMPLATE') throw new BadRequestException('Invalid template dependency');
      const template = validateTemplate(version.content);
      if (release.assignments.some((entry) => entry.versionId === version.id && entry.type !== template.type))
        throw new BadRequestException('Template type does not match assignment');
    }
  }
  return versions;
}
