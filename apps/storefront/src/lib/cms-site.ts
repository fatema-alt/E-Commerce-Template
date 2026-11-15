import { cache } from "react";
import { unstable_rethrow } from "next/navigation";
import { validateVisualDocument, UUID, safeUrl } from "@commerce/visual-document";
import { validateDesign, type DesignTokens } from "@commerce/visual-document/design";
import type { SiteContext } from "@commerce/visual-document/site";
import { resolveApiBaseUrl } from "./storefront";
import { CmsUnavailableError, type Asset } from "./cms";

export type PublishedSiteContext = { releaseVersion: number; design: DesignTokens | null; header: ReturnType<typeof validateVisualDocument> | null; footer: ReturnType<typeof validateVisualDocument> | null; body: ReturnType<typeof validateVisualDocument> | null; assets: Asset[] };
const read = cache(async (identity: string): Promise<PublishedSiteContext | null> => {
  if (process.env.CMS_VISUAL_SITE_ENABLED !== "true") return null;
  const context = JSON.parse(identity) as SiteContext;
  const query = new URLSearchParams(Object.entries(context));
  let response: Response;
  try { response = await fetch(`${resolveApiBaseUrl()}/storefront/cms/site/render-context?${query}`, { cache: "no-store", signal: AbortSignal.timeout(8000) }); }
  catch (error) { unstable_rethrow(error); throw new CmsUnavailableError("network"); }
  if (!response.ok) throw new CmsUnavailableError("http");
  try {
    const result = await response.json();
    if (result === null) return null;
    if (!Number.isSafeInteger(result.releaseVersion) || result.releaseVersion < 1 || !Array.isArray(result.assets) || result.assets.length > 3000) throw Error("Invalid published site projection");
    const seen = new Set<string>();
    const assets: Asset[] = result.assets.map((asset: { id: unknown; url: unknown; altText: unknown }) => {
      if (!asset || typeof asset.id !== 'string' || !UUID.test(asset.id) || seen.has(asset.id.toLowerCase()) || typeof asset.url !== 'string' || !safeUrl(asset.url) || (asset.altText != null && typeof asset.altText !== 'string')) throw Error('Invalid site media');
      seen.add(asset.id.toLowerCase()); return { id: asset.id, url: asset.url, altText: typeof asset.altText === 'string' ? asset.altText : null };
    });
    return { releaseVersion: result.releaseVersion, design: result.design === null ? null : validateDesign(result.design), header: result.header === null ? null : validateVisualDocument(result.header), footer: result.footer === null ? null : validateVisualDocument(result.footer), body: result.body === null ? null : validateVisualDocument(result.body), assets };
  } catch (error) { unstable_rethrow(error); throw new CmsUnavailableError("invalid"); }
});
export function getSiteContext(context: SiteContext) { return read(JSON.stringify(Object.fromEntries(Object.entries(context).sort(([a], [b]) => a.localeCompare(b))))); }
