import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { validateVisualDocument, type VisualNode } from '@commerce/visual-document';
import { validateTemplate } from '@commerce/visual-document/site';

/** Validate required public-data bindings at publication, never use JSON prices. */
export async function validateCommerceBindings(tx: Prisma.TransactionClient, content: unknown) {
  if (!content || typeof content !== 'object') return;
  const input = content as Record<string, unknown>;
  const template = input.format === 'ds-mart-template' ? validateTemplate(content) : null;
  if (!template && input.format !== 'ds-mart-page') return;
  const document = template?.document ?? validateVisualDocument(content);
  if (document.registryVersion === 1) return;
  if (process.env.CMS_VISUAL_COMMERCE_ENABLED !== 'true') throw new BadRequestException('Live commerce bindings are disabled');
  const products = new Set<string>(), categories = new Set<string>(), menus = new Set<string>();
  function visit(tree: VisualNode[]) {
    for (const node of tree) {
      if (node.type.startsWith('commerce.product-') && node.type !== 'commerce.product-grid') {
        if (node.props.source === 'current' && template?.type !== 'product') throw new BadRequestException('Current product requires a Single Product template');
        if (node.props.source === 'selected') products.add(String(node.props.productId));
      }
      if (node.type === 'commerce.product-grid') {
        if (node.props.source === 'context' && !['shop', 'category', 'search'].includes(template?.type ?? '')) throw new BadRequestException('Context query requires an archive or search template');
        if (node.props.source === 'category') categories.add(String(node.props.categoryId));
      }
      if (node.type === 'site.navigation') menus.add(String(node.props.menuKey));
      Object.values(node.slots).forEach(visit);
    }
  }
  visit(document.tree);
  for (const id of products) {
    const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT p.id FROM products p WHERE p.id = ${id} AND p.status = 'ACTIVE' AND p."isActive" AND p."isVisible" AND p."deletedAt" IS NULL AND NOT EXISTS (WITH RECURSIVE parents AS (SELECT id, "parentId", "isActive", "isVisible" FROM categories WHERE id = p."categoryId" UNION SELECT c.id, c."parentId", c."isActive", c."isVisible" FROM categories c JOIN parents a ON c.id = a."parentId") SELECT 1 FROM parents WHERE NOT "isActive" OR NOT "isVisible")`);
    if (!rows.length) throw new BadRequestException('Selected product is not publicly available');
  }
  for (const id of categories) {
    const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`WITH RECURSIVE parents AS (SELECT id, "parentId", "isActive", "isVisible" FROM categories WHERE id = ${id} UNION SELECT c.id, c."parentId", c."isActive", c."isVisible" FROM categories c JOIN parents a ON c.id = a."parentId") SELECT id FROM parents WHERE id = ${id} AND NOT EXISTS (SELECT 1 FROM parents WHERE NOT "isActive" OR NOT "isVisible")`);
    if (!rows.length) throw new BadRequestException('Selected category is not publicly available');
  }
  for (const key of menus) if (!await tx.cmsDocument.findFirst({ where: { kind: 'NAVIGATION', key, state: 'PUBLISHED', publishedVersionId: { not: null } }, select: { id: true } })) throw new BadRequestException('Navigation must reference a published menu');
}
