import { UUID, safeUrl } from '@commerce/visual-document';
import { visualApiBase } from './visual-api';

export type PreviewProduct = { id: string; name: string; price: string; compare: string | null; stock: number; image: string | null; description: string; variants: { id: string; name: string; price: string }[]; categoryId?: string };
export type BindingSnapshot = { product?: PreviewProduct; items?: { id: string; name: string }[]; rating?: { total: number; average: number }; name?: string; logo?: string | null; links?: { id: string; label: string; href: string }[] };
const inFlight = new Map<string, Promise<unknown>>();
async function read(path: string, missing = false): Promise<unknown> {
  const key = `${missing}:${path}`, existing = inFlight.get(key);
  if (existing) return existing;
  if (inFlight.size >= 64) throw Error('Preview request budget exceeded');
  const pending = (async () => {
    const response = await fetch(`${visualApiBase}${path}`, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (missing && response.status === 404) return null;
    if (!response.ok) throw Error('Published data is temporarily unavailable');
    return response.json();
  })();
  inFlight.set(key, pending);
  try { return await pending; } finally { inFlight.delete(key); }
}
function object(value: unknown): Record<string, unknown> { if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid public data'); return value as Record<string, unknown>; }
function text(value: unknown) { if (typeof value !== 'string') throw Error('Invalid public text'); return value; }
function decimal(value: unknown) { if (typeof value !== 'string' || !/^\d+(\.\d+)?$/.test(value)) throw Error('Invalid public price'); return value; }
function media(value: unknown) {
  if (value == null) return null;
  const url = text(value); if (!safeUrl(url)) throw Error('Invalid public image');
  return url.startsWith('/') ? new URL(visualApiBase).origin + url : url;
}
function product(value: unknown): PreviewProduct {
  const p = object(value);
  if (typeof p.id !== 'string' || !UUID.test(p.id) || !Number.isSafeInteger(p.availableStock) || Number(p.availableStock) < 0 || !Array.isArray(p.images) || !Array.isArray(p.variants)) throw Error('Invalid public product');
  return { id: p.id, name: text(p.name), price: decimal(p.effectivePrice), compare: p.compareAtPrice == null ? null : decimal(p.compareAtPrice), stock: Number(p.availableStock), image: media(p.images[0] && object(p.images[0]).url), description: typeof p.description === 'string' ? p.description : '', categoryId: p.category ? text(object(p.category).id) : undefined, variants: p.variants.map((entry) => { const v = object(entry); return { id: text(v.id), name: text(v.name), price: decimal(v.salePrice ?? v.price) }; }) };
}
export async function loadBindingSnapshot(type: string, props: Record<string, unknown>, currentProductId?: string, currentCategoryId?: string): Promise<BindingSnapshot> {
  if (type.startsWith('commerce.product-') && type !== 'commerce.product-grid') {
    const id = props.source === 'selected' ? props.productId : currentProductId;
    if (typeof id !== 'string' || !UUID.test(id)) throw Error('Choose a real product UUID for this preview context');
    const response = object(await read(`/storefront/products?source=selected&ids=${encodeURIComponent(id)}&pageSize=1`));
    if (!Array.isArray(response.items) || response.items.length !== 1) throw Error('Selected product is not publicly available');
    const item = product(response.items[0]); if (item.id !== id) throw Error('Invalid selected product response');
    const result: BindingSnapshot = { product: item };
    if (type === 'commerce.product-rating') {
      const summary = object(await read(`/shop/products/${id}/reviews/summary`));
      if (!Number.isSafeInteger(summary.total) || !Number.isFinite(summary.averageRating)) throw Error('Invalid approved review summary');
      result.rating = { total: Number(summary.total), average: Number(summary.averageRating) };
    }
    if (type === 'commerce.product-related' && item.categoryId) {
      const related = object(await read(`/storefront/products?categoryId=${encodeURIComponent(item.categoryId)}&pageSize=${Number(props.limit) + 1}`));
      if (!Array.isArray(related.items)) throw Error('Invalid related product response');
      result.items = related.items.map(product).filter((entry) => entry.id !== item.id).slice(0, Number(props.limit));
    }
    return result;
  }
  if (type === 'commerce.product-grid') {
    const query = new URLSearchParams({ pageSize: String(props.limit) });
    if (props.source === 'featured') query.set('source', 'featured');
    if (props.source === 'category') query.set('categoryId', String(props.categoryId));
    if (props.source === 'context' && currentCategoryId) { if (!UUID.test(currentCategoryId)) throw Error('Invalid category preview context'); query.set('categoryId', currentCategoryId); }
    const response = object(await read(`/storefront/products?${query}`)); if (!Array.isArray(response.items)) throw Error('Invalid public product list');
    return { items: response.items.map(product) };
  }
  if (type === 'commerce.category-grid') {
    const response = await read('/storefront/categories'); if (!Array.isArray(response)) throw Error('Invalid public categories');
    return { items: response.slice(0, Number(props.limit)).map((entry) => { const item = object(entry); return { id: text(item.id), name: text(item.name) }; }) };
  }
  if (type === 'site.navigation') {
    const response = await read(`/storefront/cms/NAVIGATION/${encodeURIComponent(String(props.menuKey))}`, true);
    if (!response) return { links: [] };
    const items = object(object(response).content).items; if (!Array.isArray(items)) throw Error('Invalid published menu');
    return { links: items.map((entry) => { const item = object(entry), href = text(item.href); if (!safeUrl(href)) throw Error('Invalid menu URL'); return { id: text(item.id), label: text(item.label), href }; }) };
  }
  if (type === 'site.logo') {
    const response = await read('/storefront/cms/SITE_SETTINGS/default', true);
    if (!response) return { name: 'DS Mart' };
    const row = object(response), settings = object(row.content); if (!Array.isArray(row.assets)) throw Error('Invalid settings assets');
    const asset = row.assets.map(object).find((item) => item.id === settings.logoAssetId);
    return { name: typeof settings.storeName === 'string' && settings.storeName ? settings.storeName : 'DS Mart', logo: media(asset?.url) };
  }
  return {};
}
