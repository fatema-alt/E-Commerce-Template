import { VisualDocumentRenderer } from '@commerce/visual-renderer';
import { commerceRegistry, UUID, type VisualDocument, type VisualNode } from '@commerce/visual-document';
import type { DesignTokens } from '@commerce/visual-document/design';
import { CommercePresentation } from '@/components/visual-builder/commerce-preview';
import { loadBindingSnapshot } from '@/components/visual-builder/commerce-preview-data';
import { AssetCatalog, type VisualAsset } from '@/components/visual-builder/editor-document';
import { visualApiBase } from '@/components/visual-builder/visual-api';

export async function NativeVisualPreview({ document, design, assets, productId }: { document: VisualDocument; design: DesignTokens | null; assets: VisualAsset[]; productId?: string }) {
  if (productId && !UUID.test(productId)) throw Error('Invalid preview context');
  const nodes: VisualNode[] = [];
  function visit(tree: VisualNode[]) { for (const node of tree) { if (Object.hasOwn(commerceRegistry, node.type)) nodes.push(node); Object.values(node.slots).forEach(visit); } }
  visit(document.tree);
  const previews = new Map(await Promise.all(nodes.map(async (node) => {
    try { return [node.id, <CommercePresentation key={node.id} type={node.type} values={node.props} snapshot={await loadBindingSnapshot(node.type, node.props, productId)} />] as const; }
    catch { return [node.id, <p key={node.id} role="status">Public data unavailable or preview binding requires a real resource. Publication validates required bindings separately.</p>] as const; }
  })));
  const catalog = new AssetCatalog(visualApiBase, assets);
  return <VisualDocumentRenderer document={document} design={design ?? undefined} assetUrlForId={(id) => catalog.url(id)} trustedMediaUrl={(url) => process.env.NODE_ENV !== 'production' && catalog.accepts(url)} renderDynamic={(node) => previews.get(node.id)} />;
}
