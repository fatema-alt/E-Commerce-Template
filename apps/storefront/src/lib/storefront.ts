/** Public catalog contracts and first-run storefront defaults. */
import { cache } from "react";
export type NavItem = { label: string; href: string };
export type Category = {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  parentId?: string | null;
  productCount?: number;
};
export type Product = {
  type?: "SIMPLE" | "VARIABLE";
  id: string;
  slug: string;
  name: string;
  imageUrl?: string | null;
  price: number;
  compareAtPrice?: number | null;
  currency: "BDT";
  inStock: boolean;
  brand?: string | null;
  availableStock: number;
  description?: string | null;
  shortDescription?: string | null;
  sku?: string;
  barcode?: string;
  category?: Category;
  metaTitle?: string;
  metaDescription?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  socialTitle?: string;
  socialDescription?: string;
  socialImage?: string | null;
  images?: {
    url: string;
    altText?: string | null;
    variantId?: string | null;
    isPrimary?: boolean;
  }[];
  variants?: {
    id: string;
    name: string;
    availableStock: number;
    price: number;
    compareAtPrice?: number | null;
    sku?: string;
    isDefault?: boolean;
    attributes?: Record<string, string>;
  }[];
};
export type HeroBlock = {
  type: "hero";
  showTrustStrip?: boolean;
  id: string;
  eyebrow?: string;
  title: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
};
export type CategoriesBlock = { type: "categories"; id: string; title: string };
export type ProductsBlock = {
  type: "products";
  id: string;
  title: string;
  subtitle?: string;
  source?: string;
};
export type PromoBannerBlock = {
  type: "promoBanner";
  id: string;
  title: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
};
export type TrustBadgesBlock = {
  type: "trustBadges";
  visible?: boolean;
  id: string;
  title?: string;
  items?: { title: string; description: string; icon: string }[];
};
export type FaqBlock = {
  type: "faq";
  id: string;
  title: string;
  items: { question: string; answer: string }[];
};
export type NewsletterBlock = {
  type: "newsletter";
  id: string;
  title: string;
  description?: string;
  buttonLabel?: string;
  consentText?: string;
};

export type ContentBlock =
  | HeroBlock
  | CategoriesBlock
  | ProductsBlock
  | PromoBannerBlock
  | TrustBadgesBlock
  | FaqBlock
  | NewsletterBlock;
export type StorefrontConfig = {
  siteName: string;
  announcement?: string;
  navigation: NavItem[];
  footerNavigation: NavItem[];
  theme: {
    primary: string;
    background: string;
    foreground: string;
    surface: string;
    border: string;
  };
  home: ContentBlock[];
};
export const fallbackConfig: StorefrontConfig = {
  siteName: "DS Mart",
  announcement: "Shop smart. Live smart. Welcome to DS Mart.",
  navigation: [
    { label: "Shop all", href: "/categories" },
    { label: "Electronics", href: "/category/electronics" },
    { label: "Fashion", href: "/category/fashion" },
    { label: "Home & Living", href: "/category/home-living" },
    { label: "Beauty", href: "/category/beauty" },
    { label: "Groceries", href: "/category/groceries" },
  ],
  footerNavigation: [
    { label: "About", href: "/about" },
    { label: "Help", href: "/help" },
    { label: "Delivery information", href: "/policies/delivery" },
    { label: "Returns", href: "/policies/returns" },
  ],
  theme: {
    primary: "#0076AB",
    background: "#F5F8FC",
    foreground: "#0B2344",
    surface: "#FFFFFF",
    border: "#DFE8F2",
  },
  home: [
    {
      type: "hero",
      id: "hero",
      showTrustStrip: false,
      eyebrow: "YOUR EVERYDAY, UPGRADED",
      title: "Shop smart. Live smart.",
      description:
        "Explore the catalogue and check available payment and delivery options at checkout.",
      ctaHref: "/shop",
      ctaLabel: "Start shopping",
    },
    { type: "categories", id: "departments", title: "Shop by Department" },
    {
      type: "products",
      id: "featured",
      source: "featured",
      title: "Explore products",
      subtitle: "Browse the current catalogue.",
    },
    {
      type: "promoBanner",
      id: "promo",
      title: "Explore the catalogue",
      description:
        "Review product details, prices and available options before ordering.",
      ctaLabel: "Browse products",
      ctaHref: "/shop",
    },
    {
      type: "trustBadges",
      id: "trust",
      visible: false,
      title: "Why Choose DS Mart?",
      items: [
        {
          title: "Payment options",
          description:
            "Check available payment methods at checkout.",
          icon: "truck",
        },
        {
          title: "Product information",
          description:
            "Review product details before ordering.",
          icon: "shield",
        },
        {
          title: "Returns questions",
          description:
            "Questions about returns? Contact our team.",
          icon: "return",
        },
        {
          title: "Contact our team",
          description:
            "Ask about products or an existing order.",
          icon: "support",
        },
      ],
    },
    {
      type: "faq",
      id: "faq",
      title: "Frequently Asked Questions",
      items: [
        {
          question: "Which payment methods are available?",
          answer:
            "Check available payment methods at checkout.",
        },
        {
          question: "What are the shipping charges and delivery timelines?",
          answer:
            "Review delivery charges at checkout. Contact our team with your location for delivery questions.",
        },
        {
          question: "How can I apply a discount coupon?",
          answer:
            "If you have a coupon, enter it in your cart or at checkout. Any eligible discount is shown in your order total.",
        },
        {
          question: "Who do I contact about a return?",
          answer: "Questions about returns? Contact our team.",
        },
      ],
    },
    {
      type: "newsletter",
      id: "newsletter",
      title: "Stay in the loop with DS Mart",
      description:
        "Subscribe to receive news and product updates from DS Mart.",
      buttonLabel: "Subscribe Now",
      consentText:
        "I agree to receive news and product updates from DS Mart.",
    },
  ],
};
function record(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
/**
 * Resolves the backend API base URL with production-first fallback.
 * Includes /api/v1. Browser callers use only the explicit build-time public URL.
 */
export function resolveApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return (process.env.NEXT_PUBLIC_STOREFRONT_API_URL || 'https://api.dsmart.digislashagency.com/api/v1').replace(/\/$/, '');
  }
  if (process.env.STOREFRONT_API_BASE_URL?.trim()) {
    return process.env.STOREFRONT_API_BASE_URL.trim().replace(/\/$/, "");
  }
  if (
    process.env.NODE_ENV === "production" ||
    process.env.STOREFRONT_ORIGIN?.includes("digislashagency.com") ||
    process.env.STOREFRONT_ORIGIN?.includes("dsmart") ||
    process.env.NEXT_PUBLIC_SITE_URL?.includes("digislashagency.com")
  ) {
    return "https://api.dsmart.digislashagency.com/api/v1";
  }
  return "http://localhost:4000/api/v1";
}

/**
 * Resolves the media/asset origin for images and uploads.
 * Works both on server and in browser.
 */
export function resolveMediaOrigin(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host.includes("digislashagency.com") || host.includes("dsmart")) {
      return "https://api.dsmart.digislashagency.com";
    }
    if (host !== "localhost" && host !== "127.0.0.1") {
      return `${window.location.protocol}//api.${window.location.host}`;
    }
  }

  const base = resolveApiBaseUrl();
  try {
    const parsed = new URL(base);
    const isLocalHost =
      parsed.hostname.includes("localhost") || parsed.hostname === "127.0.0.1";
    const isProductionSiteOrigin =
      process.env.STOREFRONT_ORIGIN?.includes("digislashagency.com") ||
      process.env.STOREFRONT_ORIGIN?.includes("dsmart");
    if (!isLocalHost) {
      return parsed.origin;
    }
    if (process.env.STOREFRONT_API_BASE_URL?.trim() && !isProductionSiteOrigin) {
      return parsed.origin;
    }
  } catch {}

  if (
    process.env.NODE_ENV === "production" ||
    process.env.STOREFRONT_ORIGIN?.includes("digislashagency.com") ||
    process.env.STOREFRONT_ORIGIN?.includes("dsmart")
  ) {
    return "https://api.dsmart.digislashagency.com";
  }

  return "http://localhost:4000";
}

/** API base includes /api/v1; safe for shared native cart/media helpers. */
const apiBase = resolveApiBaseUrl();
async function getJson(path: string): Promise<unknown> {
  try {
    const response = await fetch(`${resolveApiBaseUrl()}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}
function asDecimal(v: unknown): number | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(String(v))) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
export function imageUrl(v: unknown): string | null {
  if (typeof v !== "string" || !v) return null;
  let str = v.trim();
  if (!str) return null;
  if (str.startsWith("data:")) return str;

  // Determine active target origin via shared resolver
  const targetOrigin = resolveMediaOrigin();

  // Rewrite any legacy localhost/127.0.0.1 image URLs to the active API origin
  if (str.includes("localhost:4000") || str.includes("127.0.0.1:4000") || str.includes("localhost:3000")) {
    try {
      const parsed = new URL(str);
      str = `${targetOrigin}${parsed.pathname}${parsed.search}`;
    } catch {
      // fallback
    }
  }

  // Prevent mixed content on HTTPS deployments
  if (
    !str.includes("localhost") &&
    !str.includes("127.0.0.1") &&
    str.startsWith("http://")
  ) {
    str = str.replace(/^http:\/\//, "https://");
  }

  if (/^https?:\/\//.test(str)) return str;

  if (str.startsWith("/uploads/") || str.startsWith("/")) {
    try {
      return new URL(str, targetOrigin).toString();
    } catch {
      return str;
    }
  }
  return null;
}
function normalizeCategoryName(name: string): string {
  return name.replace(/\bFashoin\b/gi, "Fashion");
}

function category(v: unknown): Category | null {
  if (
    !record(v) ||
    typeof v.id !== "string" ||
    typeof v.name !== "string" ||
    typeof v.slug !== "string"
  )
    return null;
  return {
    id: v.id,
    name: normalizeCategoryName(v.name),
    slug: v.slug,
    imageUrl: imageUrl(v.imageUrl),
    parentId: typeof v.parentId === "string" ? v.parentId : null,
    productCount: typeof v.productCount === "number" ? v.productCount : undefined,
  };
}
export function product(v: unknown): Product | null {
  if (
    !record(v) ||
    typeof v.id !== "string" ||
    typeof v.name !== "string" ||
    typeof v.slug !== "string" ||
    v.currency !== "BDT"
  )
    return null;
  const price = asDecimal(v.effectivePrice);
  if (price === null) return null;
  const normal = asDecimal(v.price);
  const compareAt = asDecimal(v.compareAtPrice);
  const availableStock =
    typeof v.availableStock === "number" &&
    Number.isSafeInteger(v.availableStock)
      ? Math.max(0, v.availableStock)
      : 0;
  const images = Array.isArray(v.images)
    ? v.images
        .filter(record)
        .map((i) => ({
          url: imageUrl(i.url),
          altText: typeof i.altText === "string" ? i.altText : null,
          variantId: typeof i.variantId === "string" ? i.variantId : null,
          isPrimary: i.isPrimary === true,
        }))
        .filter((i): i is typeof i & { url: string } => i.url !== null)
    : [];
  const variants =
    v.type !== "SIMPLE" && Array.isArray(v.variants)
      ? v.variants
          .filter(record)
          .filter((i) => typeof i.id === "string" && typeof i.name === "string")
          .map((i) => ({
            id: i.id as string,
            name: i.name as string,
            availableStock:
              typeof i.availableStock === "number" &&
              Number.isSafeInteger(i.availableStock)
                ? Math.max(0, i.availableStock)
                : 0,
            price: asDecimal(i.salePrice) ?? asDecimal(i.price) ?? price,
            compareAtPrice:
              asDecimal(i.salePrice) !== null &&
              (asDecimal(i.price) ?? 0) > (asDecimal(i.salePrice) ?? 0)
                ? asDecimal(i.price)
                : null,
            sku: typeof i.sku === "string" ? i.sku : undefined,
            isDefault: i.isDefault === true,
            attributes: record(i.attributes)
              ? Object.fromEntries(
                  Object.entries(i.attributes).filter(
                    (entry): entry is [string, string] =>
                      typeof entry[1] === "string",
                  ),
                )
              : {},
          }))
      : [];
  return {
    type:
      v.type === "VARIABLE" || (v.type !== "SIMPLE" && variants.length > 0)
        ? "VARIABLE"
        : "SIMPLE",
    id: v.id,
    name: v.name,
    slug: v.slug,
    imageUrl:
      (images.find((image) => image.isPrimary) ?? images[0])?.url ?? null,
    images: [...images].sort(
      (a, b) => Number(b.isPrimary) - Number(a.isPrimary),
    ),
    price,
    compareAtPrice: compareAt !== null && compareAt > price ? compareAt : normal !== null && normal > price ? normal : null,
    currency: "BDT",
    inStock: availableStock > 0,
    availableStock,
    brand: typeof v.brand === "string" ? v.brand : null,
    description: typeof v.description === "string" ? v.description : null,
    shortDescription:
      typeof v.shortDescription === "string" ? v.shortDescription : null,
    sku: typeof v.sku === "string" ? v.sku : undefined,
    barcode: typeof v.barcode === "string" ? v.barcode : undefined,
    category: category(v.category) ?? undefined,
    metaTitle: typeof v.metaTitle === "string" ? v.metaTitle : undefined,
    metaDescription:
      typeof v.metaDescription === "string" ? v.metaDescription : undefined,
    canonicalUrl:
      typeof v.canonicalUrl === "string" ? v.canonicalUrl : undefined,
    noIndex: v.noIndex === true,
    socialTitle: typeof v.socialTitle === "string" ? v.socialTitle : undefined,
    socialDescription:
      typeof v.socialDescription === "string" ? v.socialDescription : undefined,
    socialImage: imageUrl(v.socialImage),
    variants,
  };
}
export { getCmsConfig as getConfig } from "./cms";
export async function getCategories(
  ids?: string[],
  options?: { includeCounts?: boolean },
): Promise<Category[]> {
  const x = await getJson(
    "/storefront/categories?pageSize=100" +
      (ids?.length ? "&ids=" + encodeURIComponent(ids.join(",")) : "") +
      (options?.includeCounts ? "&includeCounts=true" : ""),
  );
  return Array.isArray(x)
    ? x.map(category).filter((v): v is Category => v !== null)
    : [];
}
export async function getProductPage(
  opts: {
    page?: number;
    pageSize?: number;
    search?: string;
    source?: "featured" | "latest";
    categoryId?: string;
    sort?: string;
    min?: string;
    max?: string;
  } = {},
): Promise<{ items: Product[]; total: number; page: number }> {
  const qs = new URLSearchParams({
    page: String(opts.page ?? 1),
    pageSize: String(opts.pageSize ?? 24),
  });
  if (opts.search) qs.set("search", opts.search);
  if (opts.source) qs.set("source", opts.source);
  if (opts.categoryId) qs.set("categoryId", opts.categoryId);
  if (opts.sort === "price-asc" || opts.sort === "price-desc") {
    qs.set("sortBy", "price");
    qs.set("sortDirection", opts.sort === "price-asc" ? "asc" : "desc");
  }
  if (opts.sort === "name") {
    qs.set("sortBy", "name");
    qs.set("sortDirection", "asc");
  }
  if (opts.min) qs.set("minPrice", opts.min);
  if (opts.max) qs.set("maxPrice", opts.max);
  const x = await getJson(`/storefront/products?${qs}`);
  if (!record(x) || !Array.isArray(x.items))
    return { items: [], total: 0, page: opts.page ?? 1 };
  return {
    items: x.items.map(product).filter((v): v is Product => v !== null),
    total: typeof x.total === "number" ? x.total : 0,
    page: opts.page ?? 1,
  };
}
export async function getFeaturedProducts(): Promise<Product[]> {
  return (await getProductPage({ pageSize: 20, source: "featured" })).items;
}
export const getProduct = cache(
  async (slug: string): Promise<Product | null> => {
    if (!slug || slug.length > 180) return null;
    const response = await fetch(
      `${apiBase}/storefront/products/${encodeURIComponent(slug)}`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) },
    );
    if (response.status === 404) return null;
    if (!response.ok)
      throw new Error("Product details are temporarily unavailable.");
    const result = product(await response.json());
    if (!result)
      throw new Error("Product details are temporarily unavailable.");
    return result;
  },
);
export async function getCategory(slug: string): Promise<Category | null> {
  if (!slug || slug.length > 180) return null;
  return category(
    await getJson(`/storefront/categories/${encodeURIComponent(slug)}`),
  );
}

export type PublicReviewData = {
  items: {
    id: string;
    authorName: string;
    rating: number;
    title?: string;
    content: string;
    createdAt: string;
  }[];
  summary: {
    total: number;
    averageRating: number;
    verifiedTotal?: number;
  };
};

export const getProductReviews = cache(
  async (productId: string): Promise<PublicReviewData | null> => {
    const data = await getJson(
      `/shop/products/${encodeURIComponent(productId)}/reviews?page=1&limit=5`,
    );
    if (!record(data) || !record(data.summary)) return null;
    const total = Number(data.summary.total ?? 0);
    const averageRating = Number(data.summary.averageRating ?? 0);
    const items = Array.isArray(data.items)
      ? data.items
          .filter(record)
          .filter(
            (r) =>
              typeof r.id === "string" &&
              typeof r.authorName === "string" &&
              typeof r.rating === "number" &&
              typeof r.content === "string" &&
              typeof r.createdAt === "string",
          )
          .map((r) => ({
            id: r.id as string,
            authorName: r.authorName as string,
            rating: r.rating as number,
            title: typeof r.title === "string" ? r.title : undefined,
            content: r.content as string,
            createdAt: r.createdAt as string,
          }))
      : [];
    return {
      items,
      summary: {
        total: Number.isFinite(total) ? total : 0,
        averageRating: Number.isFinite(averageRating) ? averageRating : 0,
        verifiedTotal:
          typeof data.summary.verifiedTotal === "number"
            ? data.summary.verifiedTotal
            : undefined,
      },
    };
  },
);

export type StoreCommerceMeta = {
  codEnabled: boolean;
  fullEnabled: boolean;
  partialEnabled: boolean;
  discountValue: number;
  methods: { name: string; type: string }[];
  shippingRates: {
    insideDhaka: number;
    outsideDhaka: number;
    freeAbove: number;
  };
};

export const getStoreCommerceMeta = cache(
  async (): Promise<StoreCommerceMeta> => {
    const data = await getJson("/shop/payment-methods");
    const settings = record(data) && record(data.settings) ? data.settings : null;
    const rates =
      record(data) && record(data.shippingRates) ? data.shippingRates : null;
    const rawMethods =
      record(data) && Array.isArray(data.methods) ? data.methods : [];
    const inside = Number(rates?.insideDhaka);
    const outside = Number(rates?.outsideDhaka);
    const freeAbove = Number(rates?.freeAbove);
    return {
      codEnabled: settings?.codEnabled === true,
      fullEnabled: settings?.fullEnabled !== false,
      partialEnabled: settings?.partialEnabled !== false,
      discountValue: Number(settings?.discountValue ?? 0) || 0,
      methods: rawMethods
        .filter(record)
        .filter((m) => typeof m.name === "string" && typeof m.type === "string")
        .map((m) => ({ name: m.name as string, type: m.type as string })),
      shippingRates: {
        insideDhaka: Number.isFinite(inside) && inside >= 0 ? inside : 80,
        outsideDhaka: Number.isFinite(outside) && outside >= 0 ? outside : 150,
        freeAbove: Number.isFinite(freeAbove) && freeAbove >= 0 ? freeAbove : 0,
      },
    };
  },
);
