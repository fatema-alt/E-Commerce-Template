import { notFound, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { validateVisualDocument, type VisualDocument } from "@commerce/visual-document";
import type { ContactSettings, RibbonSettings } from "./engagement";
import type { TrackingSettings } from "./tracking";
import {
  fallbackConfig,
  imageUrl,
  product,
  resolveApiBaseUrl,
  type StorefrontConfig,
  type Product,
} from "./storefront";
export type MenuItem = {
  id: string;
  label: string;
  href: string;
  children?: MenuItem[];
};
export type Asset = { id: string; url: string | null; altText: string | null };
export type Image = { assetId: string; alt: string; href?: string };
export type Section = {
  id: string;
  type: string;
  visible: boolean;
  responsive?: {
    desktop?: boolean;
    tablet?: boolean;
    mobile?: boolean;
    width?: string;
    padding?: number;
  };
  config: Record<string, unknown>;
};
export type LegacyCmsPage = {
  title: string;
  seo?: {
    title?: string;
    description?: string;
    canonicalUrl?: string;
    noIndex?: boolean;
  };
  sections: Section[];
};
export type CmsPage = LegacyCmsPage | VisualDocument;
export type Settings = {
  announcementRibbon?: RibbonSettings;
  contactWidget?: ContactSettings;
  tracking?: TrackingSettings;
  homePageKey?: string;
  storeName?: string;
  tagline?: string;
  description?: string;
  locale?: string;
  currency?: string;
  logoAssetId?: string;
  faviconAssetId?: string;
  announcement?: { enabled: boolean; text: string; href?: string };
  header?: {
    layout: string;
    searchPlacement: string;
    menuKey?: string;
    categoryMenuKey?: string;
  };
  footer?: {
    columns: { title: string; menuKey: string }[];
    copyright?: string;
  };
  contact?: { email?: string; phone?: string; address?: string };
  socialLinks?: { label: string; href: string }[];
  legalLinks?: { label: string; href: string }[];
};
type Published<T> = { content: T; assets: Asset[]; version: number };
const base = resolveApiBaseUrl();
const keyPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export class CmsUnavailableError extends Error {
  constructor(public readonly reason: "http" | "timeout" | "network" | "invalid") {
    super("Store content is temporarily unavailable");
    this.name = "CmsUnavailableError";
  }
}
export const published = cache(
  async <T>(kind: string, key: string): Promise<Published<T> | null> => {
    if (!keyPattern.test(key)) throw new CmsUnavailableError("invalid");
    let response: Response;
    try {
      response = await fetch(`${resolveApiBaseUrl()}/storefront/cms/${kind}/${key}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
    } catch (err) {
      unstable_rethrow(err);
      throw new CmsUnavailableError(err instanceof Error && ["TimeoutError", "AbortError"].includes(err.name) ? "timeout" : "network");
    }
    if (response.status === 404) return null;
    if (response.status === 410 && kind === "PAGE") notFound();
    if (!response.ok) throw new CmsUnavailableError("http");
    try {
      const data = await response.json();
      if (!data || !Number.isInteger(data.version) || data.version < 1 ||
          !data.content || typeof data.content !== "object" || Array.isArray(data.content) ||
          !Array.isArray(data.assets) ||
          (kind === "PAGE" && (typeof data.content.title !== "string" || (!Object.hasOwn(data.content, "format") && !Array.isArray(data.content.sections)))) ||
          (kind === "NAVIGATION" && !Array.isArray(data.content.items))) throw new Error("Invalid published envelope");
      if (kind === "PAGE" && Object.hasOwn(data.content, "format"))
        data.content = validateVisualDocument(data.content);
      return data;
    } catch (err) {
      unstable_rethrow(err);
      throw new CmsUnavailableError("invalid");
    }
  },
);
export type CmsConfig = StorefrontConfig & {
  renderedAt?: number;
  settings: Settings;
  tokens: Record<string, string | number>;
  menus: Record<string, MenuItem[]>;
  assets: Asset[];
};
export const getCmsConfig = cache(async (): Promise<CmsConfig> => {
  const [settingsDoc, themeDoc] = await Promise.all([
    published<Settings>(
      "SITE_SETTINGS",
      process.env.CMS_SETTINGS_KEY || "default",
    ),
    published<Record<string, string | number>>(
      "THEME",
      process.env.CMS_THEME_KEY || "default",
    ),
  ]);
  const settings = settingsDoc?.content ?? {};
  const tokens = {
    primary: fallbackConfig.theme.primary,
    background: fallbackConfig.theme.background,
    heading: fallbackConfig.theme.foreground,
    surface: "#FFFFFF",
    secondarySurface: "#FFFFFF",
    border: fallbackConfig.theme.border,
    accent: "#E8F7FF",
    text: "#243B56",
    muted: "#60738A",
    secondary: "#00AEEF",
    ...themeDoc?.content,
  };
  const menuKeys = [
    ...new Set(
      [
        settings.header?.menuKey || "main",
        settings.header?.categoryMenuKey,
        ...(settings.footer?.columns.map((column) => column.menuKey) ?? []),
      ].filter((key): key is string => Boolean(key)),
    ),
  ];
  const entries = await Promise.all(
    menuKeys.map(
      async (key) =>
        [
          key,
          (await published<{ items: MenuItem[] }>("NAVIGATION", key))?.content
            .items ?? [],
        ] as const,
    ),
  );
  const menus = Object.fromEntries(entries);
  return {
    ...fallbackConfig,
    renderedAt: Date.now(),
    siteName: settings.storeName || fallbackConfig.siteName,
    announcement: settingsDoc
      ? settings.announcement?.enabled
        ? settings.announcement.text
        : undefined
      : fallbackConfig.announcement,
    navigation: menus[settings.header?.menuKey || "main"] ?? [],
    footerNavigation: settings.legalLinks ?? [],
    theme: {
      primary: String(tokens.primary || fallbackConfig.theme.primary),
      background: String(tokens.background || fallbackConfig.theme.background),
      foreground: String(tokens.heading || fallbackConfig.theme.foreground),
      surface: String(tokens.secondarySurface || fallbackConfig.theme.surface),
      border: String(tokens.border || fallbackConfig.theme.border),
    },
    settings,
    tokens,
    menus,
    assets: settingsDoc?.assets ?? [],
  };
});
export const getCmsPage = (key: string) => published<CmsPage>("PAGE", key);
export const getHomePage = cache(async () => {
  const config = await getCmsConfig();
  return getCmsPage(
    config.settings.homePageKey || process.env.CMS_HOME_KEY || "home",
  );
});
export function assetSource(assets: Asset[], id?: string) {
  if (!Array.isArray(assets) || !id) return null;
  const found = assets.find((asset) => asset?.id === id);
  return found?.url ? imageUrl(found.url) : null;
}
export async function sectionProducts(
  config: Record<string, unknown>,
): Promise<Product[]> {
  const curatedIds = Array.isArray(config.productIds) ? (config.productIds as string[]) : [];
  const hasCuratedIds = curatedIds.length > 0;
  const requestedLimit = Number(config.limit);
  const count = hasCuratedIds
    ? Math.max(curatedIds.length, isNaN(requestedLimit) || requestedLimit <= 0 ? curatedIds.length : requestedLimit)
    : (isNaN(requestedLimit) || requestedLimit <= 0 ? 12 : requestedLimit);
  const query = new URLSearchParams({
    pageSize: String(Math.min(100, Math.max(1, count))),
    source: hasCuratedIds ? "selected" : String(config.source || "latest"),
  });
  if (typeof config.categoryId === "string" && config.categoryId)
    query.set("categoryId", config.categoryId);
  if (hasCuratedIds)
    query.set("ids", curatedIds.join(","));
  const response = await fetch(`${base}/storefront/products?${query}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return [];
  const data = await response.json();
  return (data.items as unknown[])
    .map(product)
    .filter((item): item is Product => item !== null);
}
export function safeHref(href?: string) {
  if (!href || /[\u0000-\u0020\u007f\\]/.test(href)) return undefined;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  try {
    const url = new URL(href);
    if (url.protocol === "https:" && !url.username && !url.password)
      return href;
  } catch {}
  return undefined;
}
