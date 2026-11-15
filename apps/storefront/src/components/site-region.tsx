import { cache } from "react";
import { PublishedVisualDocument } from "./visual-commerce/document";
import type { SiteContext } from "@commerce/visual-document/site";
import { getCmsConfig, getCmsPage } from "../lib/cms";
import { getSiteContext, type PublishedSiteContext } from "../lib/cms-site";
import { getProduct, getCategory } from "../lib/storefront";
import { Header, Footer } from "./store-shell";

const category = cache(getCategory);
const reserved = new Set(['api', 'admin', 'cms', 'account', 'cart', 'categories', 'category', 'checkout', 'contact', 'help', 'order-success', 'orders', 'product', 'search', 'shop', 'track', 'wishlist', 'uploads', '_next', 'robots', 'sitemap']);
export type SiteRoute = { type: "home" | "shop" | "search" | "notFound" } | { type: "customPage"; key: string } | { type: "product" | "category"; slug: string };
async function context(route?: SiteRoute): Promise<SiteContext | null> {
  if (!route || process.env.CMS_VISUAL_SITE_ENABLED !== 'true') return null;
  if (route.type === 'customPage') {
    if (reserved.has(route.key)) return null;
    return await getCmsPage(route.key) ? { route: 'customPage', pageKey: route.key } : { route: 'notFound' };
  }
  if (route.type === 'product') { const product = await getProduct(route.slug); return product ? { route: 'product', productId: product.id } : { route: 'notFound' }; }
  if (route.type === 'category') { const item = await category(route.slug); return item ? { route: 'category', categoryId: item.id } : { route: 'notFound' }; }
  return { route: route.type };
}
export function PublishedVisualRegion({ site, region, context, query }: { site: PublishedSiteContext; region: 'header' | 'body' | 'footer'; context?: SiteContext; query?: Record<string, string | undefined> }) {
  const document = site[region];
  if (!document) return null;
  return <PublishedVisualDocument document={document} assets={site.assets} scope={`site-${site.releaseVersion}-${region}-`} region={region === 'body' ? 'page' : 'section'} design={site.design ?? undefined} context={context} query={query} />;
}
export async function SiteRegion({ region, route }: { region: 'header' | 'footer'; route?: SiteRoute }) {
  const config = await getCmsConfig(), normalized = await context(route);
  const site = normalized ? await getSiteContext(normalized) : null;
  if (site?.[region]) return <PublishedVisualRegion site={site} region={region} context={normalized ?? undefined} />;
  return region === 'header' ? <Header config={config} /> : <Footer config={config} />;
}
