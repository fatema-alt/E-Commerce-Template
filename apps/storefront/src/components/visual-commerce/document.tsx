import Link from "next/link";
import { VisualDocumentRenderer } from "@commerce/visual-renderer";
import { commerceRegistry, UUID, type VisualDocument, type VisualNode } from "@commerce/visual-document";
import type { DesignTokens } from "@commerce/visual-document/design";
import type { SiteContext } from "@commerce/visual-document/site";
import { getCmsConfig, published, type Asset, type MenuItem } from "../../lib/cms";
import { imageUrl } from "../../lib/storefront";
import { visualMediaDelivery, trustedDevelopmentMedia } from "../../lib/visual-media";
import { visualCatalogRead, visualCategories, visualProducts, visualSelectedProducts } from "../../lib/visual-catalog";
import { ProductRichTextRenderer } from "../product-rich-text";
import { ProductCard } from "../product-card";
import { BrandLogo } from "../brand-logo";
import { VisualCartLink, VisualProductControl, VisualProductState } from "./product-state";

export async function PublishedVisualDocument({ document, assets, design, context, region = 'page', query = {}, scope = '' }: {
  document: VisualDocument; assets: Asset[]; design?: DesignTokens; context?: SiteContext;
  region?: 'page' | 'section'; query?: Record<string, string | undefined>; scope?: string;
}) {
  query = Object.fromEntries(Object.entries(query).filter(([, value]) => typeof value === 'string'));
  const nodes: VisualNode[] = [];
  function collect(tree: VisualNode[]) { for (const node of tree) { if (Object.hasOwn(commerceRegistry, node.type)) nodes.push(node); Object.values(node.slots).forEach(collect); } }
  collect(document.tree);
  if (nodes.length && process.env.CMS_VISUAL_COMMERCE_ENABLED !== 'true') throw Error('Visual commerce rendering is disabled');
  const ids = [...new Set(nodes.filter((node) => node.type.startsWith('commerce.product-') && node.type !== 'commerce.product-grid').map((node) => node.props.source === 'selected' ? String(node.props.productId) : context?.productId).filter((id): id is string => Boolean(id)))];
  const products = await visualSelectedProducts(ids), byId = new Map(products.map((item) => [item.id, item]));
  const rendered = new Map<string, React.ReactNode>();
  const config = nodes.some((node) => node.type.startsWith('site.')) ? await getCmsConfig() : null;
  const grid = (items: typeof products, columns: number) => <div className="visual-product-grid" style={{ '--visual-columns': columns } as React.CSSProperties}>{items.map((item) => <ProductCard key={item.id} product={item} />)}</div>;
  for (const node of nodes) {
    const p = node.props;
    const item = byId.get(p.source === 'selected' ? String(p.productId) : context?.productId ?? '');
    let result: React.ReactNode;
    if (node.type.startsWith('commerce.product-') && node.type !== 'commerce.product-grid') {
      if (!item) throw Error('A required published product is unavailable');
      const part = node.type.slice('commerce.product-'.length);
      if (part === 'title') { const Tag = p.level as 'h1' | 'h2' | 'h3'; result = <Tag>{item.name}</Tag>; }
      else if (part === 'description') result = <ProductRichTextRenderer content={item.description ?? ''} />;
      else if (part === 'rating') {
        const summary = await visualCatalogRead(`/shop/products/${item.id}/reviews/summary`) as { total?: number; averageRating?: number };
        if (!Number.isSafeInteger(summary.total) || !Number.isFinite(summary.averageRating)) throw Error('Invalid review summary');
        result = <span aria-label="Approved customer rating">{summary.total ? `${summary.averageRating} / 5 (${summary.total})` : 'No reviews yet'}</span>;
      } else if (part === 'related') {
        result = item.category ? grid((await visualProducts(new URLSearchParams({ categoryId: item.category.id, pageSize: String(Number(p.limit) + 1) }))).filter((entry) => entry.id !== item.id).slice(0, Number(p.limit)), Number(p.columns)) : null;
      } else result = <VisualProductControl product={item} id={scope + node.id} part={(part === 'add-to-cart' ? 'cart' : part) as 'price' | 'compare-at' | 'image' | 'stock' | 'variants' | 'cart'} />;
    } else if (node.type === 'commerce.product-grid') {
      const params = new URLSearchParams({ pageSize: String(p.limit) });
      if (p.source === 'featured') params.set('source', 'featured');
      if (p.source === 'category') params.set('categoryId', String(p.categoryId));
      if (p.source === 'context') {
        if (context?.categoryId) params.set('categoryId', context.categoryId);
        else if (query.category && UUID.test(query.category)) params.set('categoryId', query.category);
        if (query.q) params.set('search', query.q.slice(0, 200));
        if (['price-asc', 'price-desc', 'name'].includes(query.sort ?? '')) { params.set('sortBy', query.sort === 'name' ? 'name' : 'price'); params.set('sortDirection', query.sort === 'price-desc' ? 'desc' : 'asc'); }
        for (const key of ['min', 'max'] as const) if (/^\d{1,10}(\.\d{1,2})?$/.test(query[key] ?? '')) params.set(key === 'min' ? 'minPrice' : 'maxPrice', query[key]!);
      }
      const items = await visualProducts(params); result = items.length ? grid(items, Number(p.columns)) : <p>No matching products.</p>;
    } else if (node.type === 'commerce.category-grid') result = <div className="visual-product-grid" style={{ '--visual-columns': p.columns } as React.CSSProperties}>{(await visualCategories()).slice(0, Number(p.limit)).map((category) => <Link key={category.id} href={`/category/${encodeURIComponent(category.slug)}`}>{category.name}</Link>)}</div>;
    else if (node.type === 'commerce.search' || node.type === 'site.search') result = <form action="/search" method="get"><label htmlFor={`${scope}${node.id}`}>{String(p.label)}</label><input id={`${scope}${node.id}`} name="q" maxLength={200} placeholder={String(p.placeholder)} /><button type="submit">Search</button></form>;
    else if (node.type === 'commerce.catalog-controls') result = <form method="get">{query.q && <input type="hidden" name="q" value={query.q.slice(0, 200)} />}{p.sorting === 'yes' && <label>Sort<select name="sort" defaultValue={query.sort ?? 'latest'}><option value="latest">Latest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name</option></select></label>}{p.filtering === 'yes' && <>{context?.route === 'shop' && <label>Category<select name="category" defaultValue={query.category ?? ''}><option value="">All categories</option>{(await visualCategories()).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>}<label>Minimum price<input name="min" type="number" min={0} step="0.01" defaultValue={query.min} /></label><label>Maximum price<input name="max" type="number" min={0} step="0.01" defaultValue={query.max} /></label></>}<button type="submit">Apply</button></form>;
    else if (node.type === 'site.logo') { const asset = config!.assets.find((asset) => asset.id === config!.settings.logoAssetId); result = <Link href="/" style={{ display: 'inline-block', maxWidth: Number(p.width) }}><BrandLogo name={config!.siteName} src={imageUrl(asset?.url) ?? undefined} /></Link>; }
    else if (node.type === 'site.navigation') {
      const menu = await published<{ items: MenuItem[] }>('NAVIGATION', String(p.menuKey));
      const links = (items: MenuItem[]): React.ReactNode => items.map((entry) => <li key={entry.id}><Link href={entry.href}>{entry.label}</Link>{entry.children?.length ? <ul>{links(entry.children)}</ul> : null}</li>);
      result = <nav aria-label={String(p.menuKey)}><ul style={{ display: 'flex', flexDirection: p.direction === 'vertical' ? 'column' : 'row', flexWrap: 'wrap', gap: 16 }}>{links(menu?.content.items ?? [])}</ul></nav>;
    } else if (node.type === 'site.account') result = <Link href="/account">{String(p.label)}</Link>;
    else if (node.type === 'site.cart') result = <VisualCartLink label={String(p.label)} />;
    else throw Error('Unsupported live visual component');
    rendered.set(node.id, result);
  }
  const urls = new Map(assets.map((asset) => [asset.id, asset.url]));
  return <VisualProductState key={products.map((item) => item.id).join(':')} products={products}><style>{'.visual-product-grid{display:grid;grid-template-columns:repeat(var(--visual-columns),minmax(0,1fr));gap:24px}@media(max-width:1024px){.visual-product-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.visual-product-grid{grid-template-columns:1fr}}'}</style><VisualDocumentRenderer document={document} design={design} region={region} idPrefix={scope} renderDynamic={(node) => rendered.get(node.id)} trustedMediaUrl={trustedDevelopmentMedia} assetUrlForId={(id) => visualMediaDelivery(id, urls.get(id))} /></VisualProductState>;
}
