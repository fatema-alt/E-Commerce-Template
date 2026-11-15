import type { Data } from "@puckeditor/core";
import {
  registryForVersion,
  commerceRegistry,
  styleRules,
  bindingRules,
  validateVisualDocument,
  exact,
  object,
  richTextFromMarkup,
  richTextToMarkup,
  readLabV1Import,
  UUID,
  safeUrl,
  type Rule,
  type RichText,
  type VisualDocument,
  type VisualNode,
} from "@commerce/visual-document";

export type AdapterContext = {
  title: string;
  registryVersion?: 1 | 2;
  seo?: VisualDocument["seo"];
  /** Explicit boundary supplied by the caller. No network/storage access here. */
  assetIdForUrl?: (url: string) => string;
  /** Only known persistent asset delivery URLs; permits configured HTTP API development hosts. */
  trustedMediaUrl?: (url: string) => boolean;
};
function safeEditorMediaUrl(url: string, trusted?: (url: string) => boolean) {
  if (safeUrl(url)) return true;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "http:" &&
      !parsed.username &&
      !parsed.password &&
      !/[\s\\]|builder-lab/i.test(url) &&
      trusted?.(url) === true
    );
  } catch {
    return false;
  }
}
export const editorTypes: Readonly<Record<string, string>> = Object.freeze({
  LiveProductTitle: 'commerce.product-title', LiveProductImage: 'commerce.product-image', LiveProductPrice: 'commerce.product-price', LiveProductCompareAt: 'commerce.product-compare-at', LiveProductRating: 'commerce.product-rating', LiveProductDescription: 'commerce.product-description', LiveVariantSelector: 'commerce.product-variants', LiveStockStatus: 'commerce.product-stock', LiveAddToCart: 'commerce.product-add-to-cart', LiveRelatedProducts: 'commerce.product-related', LiveProductGrid: 'commerce.product-grid', LiveCategoryGrid: 'commerce.category-grid', ProductSearch: 'commerce.search', CatalogControls: 'commerce.catalog-controls', SiteLogo: 'site.logo', SiteNavigation: 'site.navigation', SiteSearch: 'site.search', SiteAccount: 'site.account', SiteCart: 'site.cart',
  RichText: "text.rich-text",
  HighlightText: "text.highlight",
  Blockquote: "text.blockquote",
  IconList: "text.icon-list",
  NumberedList: "text.numbered-list",
  Video: "media.video",
  YouTubeEmbed: "media.youtube",
  VimeoEmbed: "media.vimeo",
  ImageGallery: "media.gallery",
  ImageCaption: "media.captioned-image",
  Accordion: "interactive.accordion",
  Tabs: "interactive.tabs",
  IconBox: "interactive.icon-box",
  Counter: "interactive.counter",
  Badge: "interactive.badge",
  FeatureCard: "marketing.feature-card",
  Testimonial: "marketing.testimonial",
  TestimonialGrid: "marketing.testimonials",
  CallToAction: "marketing.cta",
  PricingCard: "marketing.pricing-card",
  FAQSection: "marketing.faq",
  TrustBadgeGroup: "marketing.trust-badges",
  AdvancedContainer: "layout.advanced-container",
  ResponsiveGrid: "layout.responsive-grid",
  FlexLayout: "layout.flex",
  Section: "layout.section",
  Container: "layout.container",
  Columns: "layout.columns",
  Grid: "layout.grid",
  Heading: "text.heading",
  Paragraph: "text.paragraph",
  Image: "media.image",
  Button: "basic.button",
  Divider: "basic.divider",
  Spacer: "basic.spacer",
  ThemeLogo: "design.theme-logo",
  ThemeNavigation: "design.theme-navigation",
  ThemeSearch: "design.theme-search",
  ThemeAccount: "design.theme-account",
  ThemeCart: "design.theme-cart",
  ProductImage: "design.product-image",
  ProductTitle: "design.product-title",
  ProductPrice: "design.product-price",
  ProductRating: "design.product-rating",
  ProductVariant: "design.product-variant",
  ProductAddToCart: "design.product-add-to-cart",
  ProductStock: "design.product-stock",
  ProductDescription: "design.product-description",
  ProductRelated: "design.product-related",
  ArchiveHeading: "design.archive-heading",
  ArchiveDescription: "design.archive-description",
  ArchiveProductCard: "design.archive-product-card",
  ArchiveProductGrid: "design.archive-product-grid",
  ArchiveSorting: "design.archive-sorting",
  ArchivePagination: "design.archive-pagination",
  ArchiveFilters: "design.archive-filters",
});
const canonicalTypes = Object.fromEntries(
  Object.entries(editorTypes).map(([editor, type]) => [type, editor]),
);
const editorBinding = (key: string) =>
  `design${key[0].toUpperCase()}${key.slice(1)}`;
function provider(value: string, expected: string) {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    throw new Error("Invalid provider URL");
  }
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    /[\s\\]/.test(value)
  )
    throw new Error("Unsafe provider URL");
  let id: string | null = null;
  if (expected === "youtube") {
    if (["youtu.be", "www.youtu.be"].includes(u.hostname))
      id = u.pathname.slice(1);
    if (
      [
        "youtube.com",
        "www.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
      ].includes(u.hostname)
    )
      id =
        u.pathname === "/watch"
          ? u.searchParams.get("v")
          : /^\/(embed|shorts)\//.test(u.pathname)
            ? u.pathname.split("/")[2]
            : null;
  } else if (
    ["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(u.hostname)
  )
    id = u.pathname.replace(/^\/video\//, "").replace(/^\//, "");
  if (!id || !(expected === "youtube" ? /^[\w-]{11}$/ : /^\d{1,12}$/).test(id))
    throw new Error("Unsupported provider URL");
  return { provider: expected, videoId: id };
}
export function puckToCanonical(
  data: unknown,
  context: AdapterContext,
): VisualDocument {
  return fromEditor(data, context);
}
function fromEditor(
  data: unknown,
  context: AdapterContext,
  importId?: () => string,
): VisualDocument {
  const registry = registryForVersion(importId ? 1 : 2);
  let commerce = false;
  exact(data, ["root", "content", "zones"], ["root", "content"]);
  exact(data.root, ["props"]);
  exact(data.root.props, ["id"], []);
  if (data.root.props.id !== undefined && data.root.props.id !== "root")
    throw new Error("Unsupported root state");
  if (data.zones !== undefined) exact(data.zones, []);
  const ids = new Set<string>();
  let count = 0,
    records = 0;
  function convert(rule: Rule, value: unknown): unknown {
    if (rule.type === 'uuid' && rule.optional && (value === '' || value === undefined)) return undefined;
    if (rule.type === "asset") {
      if (value === "" && rule.nullable) return null;
      if (typeof value !== "string" || !value || !context.assetIdForUrl)
        throw new Error("Explicit persistent media mapping required");
      if (
        !safeEditorMediaUrl(value, context.trustedMediaUrl) &&
        !(
          importId &&
          /^\/api\/v1\/builder-lab\/media\/[a-f\d-]{36}\.(webp|mp4)$/i.test(
            value,
          )
        )
      )
        throw new Error("Unsafe or temporary media URL");
      const assetId = context.assetIdForUrl(value);
      if (!UUID.test(assetId))
        throw new Error("Media mapping must return a persistent UUID");
      return { assetId };
    }
    if (rule.type === "embed") {
      if (typeof value !== "string") throw new Error("Invalid provider URL");
      return provider(value, rule.provider!);
    }
    if (rule.type === "richtext") {
      if (typeof value !== "string") throw new Error("Invalid rich text");
      return richTextFromMarkup(value);
    }
    if (rule.type === "array") {
      if (!Array.isArray(value) || value.length > 20)
        throw new Error("Invalid collection");
      return value.map((record) => {
        if (++records > 400) throw new Error("Collection limit");
        exact(
          record,
          Object.keys(rule.fields!),
          Object.keys(rule.fields!).filter((k) => !rule.fields![k].optional),
        );
        return Object.fromEntries(
          Object.entries(record).map(([k, v]) => [
            k,
            convert(rule.fields![k], v),
          ]),
        );
      });
    }
    return value;
  }
  function visit(nodes: unknown, depth: number): VisualNode[] {
    if (!Array.isArray(nodes) || depth > 12) throw new Error("Invalid nesting");
    return nodes.map((n) => {
      exact(n, ["type", "props"]);
      if (
        ++count > 200 ||
        typeof n.type !== "string" ||
        !Object.hasOwn(editorTypes, n.type)
      )
        throw new Error("Unsupported editor component or node limit");
      const type = editorTypes[n.type],
        def = registry[type];
      if (!def) throw new Error('Unsupported editor component for this import');
      if (Object.hasOwn(commerceRegistry, type)) commerce = true;
      const keys = [
        "id",
        ...Object.keys(def.props),
        ...Object.keys(def.slots),
        ...Object.keys(styleRules),
        "designMode",
        ...Object.keys(bindingRules).map(editorBinding),
      ];
      exact(n.props, keys, ["id"]);
      const p = n.props;
      if (
        typeof p.id !== "string" ||
        ids.has(p.id) ||
        p.id === "root" ||
        !(importId ? /^[\w-]{1,100}$/.test(p.id) : UUID.test(p.id))
      )
        throw new Error("Invalid/duplicate editor ID");
      ids.add(p.id);
      const props: Record<string, unknown> = {},
        values: Record<string, unknown> = {},
        bindings: Record<string, unknown> = {};
      for (const [key, rule] of Object.entries(def.props))
        if (Object.hasOwn(p, key)) { const value = convert(rule, p[key]); if (value !== undefined) props[key] = value; }
      for (const key of Object.keys(styleRules))
        if (Object.hasOwn(p, key)) values[key] = p[key];
      for (const key of Object.keys(bindingRules))
        if (Object.hasOwn(p, editorBinding(key)))
          bindings[key] = p[editorBinding(key)];
      return {
        id: importId ? importId() : p.id,
        type,
        props,
        styles: {
          source: (p.designMode ?? "local") as VisualNode["styles"]["source"],
          values,
          bindings,
        },
        slots: Object.fromEntries(
          Object.keys(def.slots).map((k) => [k, visit(p[k], depth + 1)]),
        ),
      };
    });
  }
  const tree = visit(data.content, 0);
  return validateVisualDocument({
    format: "ds-mart-page",
    schemaVersion: 2,
    registryVersion: !importId && (commerce || context.registryVersion === 2) ? 2 : 1,
    title: context.title,
    ...(context.seo === undefined ? {} : { seo: context.seo }),
    design: { source: "site" },
    tree,
  });
}
export function canonicalToPuck(
  document: unknown,
  assetUrlForId?: (id: string) => string,
  trustedMediaUrl?: (url: string) => boolean,
): Data {
  const page = validateVisualDocument(document);
  const registry = registryForVersion(page.registryVersion);
  function convert(s: Rule, v: unknown): unknown {
    if (s.type === "asset") {
      if (v === null && s.nullable) return "";
      if (!object(v) || !assetUrlForId)
        throw new Error("Explicit media URL resolver required");
      const url = assetUrlForId(v.assetId as string);
      if (typeof url !== "string" || !safeEditorMediaUrl(url, trustedMediaUrl))
        throw new Error("Temporary/invalid media URL");
      return url;
    }
    if (s.type === "embed") {
      const e = v as { provider: string; videoId: string };
      return e.provider === "youtube"
        ? `https://www.youtube.com/watch?v=${e.videoId}`
        : `https://vimeo.com/${e.videoId}`;
    }
    if (s.type === "richtext") return richTextToMarkup(v as RichText);
    if (s.type === "array")
      return (v as Record<string, unknown>[]).map((item) =>
        Object.fromEntries(
          Object.entries(item).map(([k, v]) => [k, convert(s.fields![k], v)]),
        ),
      );
    return v;
  }
  function visit(nodes: VisualNode[]): Data["content"] {
    return nodes.map((n) => {
      const c = registry[n.type];
      return {
        type: canonicalTypes[n.type],
        props: {
          id: n.id,
          ...Object.fromEntries(
            Object.entries(n.props).map(([k, v]) => [
              k,
              convert(c.props[k], v),
            ]),
          ),
          ...n.styles.values,
          designMode: n.styles.source,
          ...Object.fromEntries(
            Object.entries(n.styles.bindings).map(([k, v]) => [
              editorBinding(k),
              v,
            ]),
          ),
          ...Object.fromEntries(
            Object.entries(n.slots).map(([k, list]) => [k, visit(list)]),
          ),
        },
      };
    });
  }
  return { root: { props: {} }, content: visit(page.tree) };
}
/** Explicit import only; this module never reads localStorage or fetches files. */
export function importLabV1(
  value: unknown,
  context: AdapterContext,
  nextUuid: () => string,
): VisualDocument {
  return fromEditor(readLabV1Import(value), context, nextUuid);
}
