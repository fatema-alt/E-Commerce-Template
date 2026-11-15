import type { Config } from "@puckeditor/core";
import { labConfig } from "./config";
import { withDesignSystem } from "./design-rendering";
import { safeLabUrl } from "./foundation";
import { base, common, style, type Common } from "./foundation";

export const fixtureContexts = {
  home: {
    label: "Homepage",
    route: "home",
    product: "linen-shirt",
    category: "clothing",
  },
  product: {
    label: "Product example — Linen shirt",
    route: "product",
    product: "linen-shirt",
    category: "clothing",
  },
  productBag: {
    label: "Product example — Canvas bag",
    route: "product",
    product: "canvas-bag",
    category: "accessories",
  },
  shop: {
    label: "Shop example",
    route: "shop",
    product: "linen-shirt",
    category: "clothing",
  },
  category: {
    label: "Category example — Clothing",
    route: "category",
    product: "linen-shirt",
    category: "clothing",
  },
  categoryAccessories: {
    label: "Category example — Accessories",
    route: "category",
    product: "canvas-bag",
    category: "accessories",
  },
  search: {
    label: "Search example",
    route: "search",
    product: "linen-shirt",
    category: "clothing",
  },
  custom: {
    label: "Custom page example",
    route: "custom",
    product: "linen-shirt",
    category: "clothing",
  },
  notFound: {
    label: "404 example",
    route: "404",
    product: "linen-shirt",
    category: "clothing",
  },
} as const;
export type ContextId = keyof typeof fixtureContexts;
export const placeholderLabels = {
  ThemeLogo: "Logo placeholder",
  ThemeNavigation: "Navigation menu placeholder",
  ThemeSearch: "Search placeholder",
  ThemeAccount: "Account placeholder",
  ThemeCart: "Cart placeholder",
  ProductImage: "Product image placeholder",
  ProductTitle: "Product title placeholder",
  ProductPrice: "Price placeholder",
  ProductRating: "Rating placeholder",
  ProductVariant: "Variant placeholder",
  ProductAddToCart: "Add to Cart placeholder",
  ProductStock: "Stock status placeholder",
  ProductDescription: "Product description placeholder",
  ProductRelated: "Related products placeholder",
  ArchiveHeading: "Archive heading",
  ArchiveDescription: "Archive description",
  ArchiveProductCard: "Product card placeholder",
  ArchiveProductGrid: "Product grid placeholder",
  ArchiveSorting: "Sorting placeholder",
  ArchivePagination: "Pagination placeholder",
  ArchiveFilters: "Filter sidebar placeholder",
} as const;
export type PlaceholderProps = Common & {
  text: string;
  logoSrc?: string;
  logoAlt?: string;
};
type Props = Record<keyof typeof placeholderLabels, PlaceholderProps>;
export const themePlaceholderCss = `
.lab-theme-region .lab-document{min-height:0}.lab-theme-context{padding:12px 20px;background:#eef2ff;color:#4338ca;font:12px/1.5 system-ui}
.lab-theme-placeholder{display:grid;gap:10px;min-width:0}.lab-theme-placeholder small{font:10px/1.5 system-ui;letter-spacing:.07em;color:#64748b}.lab-theme-sample{padding:12px;border:1px dashed #cbd5e1;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere}
.lab-theme-product-image{display:grid;place-items:center;aspect-ratio:4/3;background:#f1f5f9;font-size:48px}.lab-theme-product-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.lab-theme-product-grid>*{padding:20px;background:#f8fafc;border:1px solid #e2e8f0;min-width:0}
@media(max-width:640px){.lab-theme-product-grid{grid-template-columns:minmax(0,1fr)}}`;
const components = Object.fromEntries(
  Object.entries(placeholderLabels).map(([type, label]) => [
    type,
    {
      label,
      fields: {
        ...common,
        text: { type: "text", label: "Design label" },
        ...(type === "ThemeLogo"
          ? {
              logoSrc: { type: "text", label: "Logo image URL (optional)" },
              logoAlt: { type: "text", label: "Logo alternative text" },
            }
          : {}),
      },
      defaultProps: {
        ...base,
        text: label,
        ...(type === "ThemeLogo" ? { logoSrc: "", logoAlt: "" } : {}),
      },
      render: (
        p: PlaceholderProps & {
          id: string;
          puck: { metadata: Record<string, unknown> };
        },
      ) => {
        const contextId = p.puck.metadata?.themeContext;
        const ctx =
          fixtureContexts[
            typeof contextId === "string" &&
            Object.hasOwn(fixtureContexts, contextId)
              ? (contextId as ContextId)
              : "home"
          ];
        const bag = ctx.product === "canvas-bag";
        const product = bag ? "Canvas travel bag" : "Classic linen shirt";
        const samples: Record<string, string> = {
          ThemeLogo: "DS · Sample Store",
          ThemeNavigation: "Home  /  Shop  /  About",
          ThemeSearch: "Search sample catalog…",
          ThemeAccount: "Sample account",
          ThemeCart: "Sample cart · 0 items",
          ProductTitle: product,
          ProductPrice: bag
            ? "৳1,890 · fixture price"
            : "৳1,290 · fixture price",
          ProductRating: "★★★★★ · 24 sample reviews",
          ProductVariant: "Sample options: Natural / Small / Medium",
          ProductAddToCart: "Add to cart — design only, no action",
          ProductStock: "In stock · fixture status",
          ProductDescription: `${product}: sample description for layout design.`,
          ProductRelated: "Sample related items: Linen shirt · Canvas bag",
          ArchiveHeading:
            ctx.route === "category"
              ? ctx.category === "clothing"
                ? "Clothing"
                : "Accessories"
              : ctx.route === "search"
                ? "Search results for “linen”"
                : "Sample shop",
          ArchiveDescription:
            "A fixture collection for designing archive pages.",
          ArchiveProductCard: `${product}\n৳1,290 · fixture price`,
          ArchiveSorting: "Sort: sample default order",
          ArchivePagination: "Page 1 / 3 · design only",
          ArchiveFilters:
            "Sample filters\nCategory: Clothing / Accessories\nSize: Small / Medium",
        };
        return (
          <div
            data-lab-id={p.id}
            data-lab-visibility={p.visibility ?? "all"}
            data-theme-placeholder={type}
            className="lab-theme-placeholder"
            style={style(p)}
          >
            <small>Design placeholder · no commerce actions</small>
            <strong>{p.text}</strong>
            {type === "ThemeLogo" && p.logoSrc && safeLabUrl(p.logoSrc) && (
              // eslint-disable-next-line @next/next/no-img-element -- Authenticated development-only media.
              <img
                src={p.logoSrc}
                alt={p.logoAlt || p.text}
                style={{
                  maxWidth: "100%",
                  maxHeight: 100,
                  objectFit: "contain",
                }}
              />
            )}
            {type === "ProductImage" ? (
              <div
                className="lab-theme-product-image"
                role="img"
                aria-label={`Fixture image for ${product}`}
              >
                ◇
              </div>
            ) : type === "ArchiveProductGrid" ? (
              <div className="lab-theme-product-grid">
                {["Linen shirt", "Canvas bag", "Cotton scarf"].map((name) => (
                  <div key={name}>
                    {name}
                    <p>৳1,290 · fixture price</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="lab-theme-sample">{samples[type]}</div>
            )}
          </div>
        );
      },
    },
  ]),
) as unknown as Config<Props>["components"];
// The base registry remains unchanged: old page documents still have 35 widgets.
export const themeConfig = withDesignSystem({
  ...labConfig,
  categories: {
    ...labConfig.categories,
    theme: {
      title: "Theme placeholders",
      components: Object.keys(placeholderLabels),
    },
  },
  components: { ...labConfig.components, ...components },
  root: {
    ...labConfig.root,
    render: (
      props: Parameters<
        NonNullable<NonNullable<typeof labConfig.root>["render"]>
      >[0],
    ) => (
      <>
        <style>{themePlaceholderCss}</style>
        {labConfig.root!.render!(props)}
      </>
    ),
  },
} as unknown as typeof labConfig);
export function placeholderAllowed(templateType: string, component: string) {
  if (!Object.hasOwn(placeholderLabels, component)) return true;
  if (component.startsWith("Theme"))
    return ["header", "footer"].includes(templateType);
  if (component.startsWith("Product")) return templateType === "product";
  return ["shop", "category", "search"].includes(templateType);
}
