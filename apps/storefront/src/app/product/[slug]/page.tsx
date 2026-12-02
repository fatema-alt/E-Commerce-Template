import Link from "next/link";
import { getCmsConfig } from "../../../lib/cms";
import { ProductRichTextRenderer } from "../../../components/product-rich-text";
import { productDescriptionText } from "@commerce/product-content";
import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect, unstable_rethrow } from "next/navigation";
import {
  getProduct,
  getProductPage,
  getProductReviews,
  getStoreCommerceMeta,
  type Product,
} from "../../../lib/storefront";
import { ProductFeedbackProvider } from "../../../components/product-feedback";
import { ProductOverview } from "../../../components/product-overview";
import { ProductCard } from "../../../components/home-sections";
import { ProductSkeleton } from "../../../components/product-skeleton";
import { ProductReviewsSection } from "../../../components/product-reviews";
import { productStructuredData, productUrl } from "../../../lib/product-seo";
import "./product-page.css";
import { getSiteContext } from '../../../lib/cms-site';
import { PublishedVisualRegion } from '../../../components/site-region';

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const product = await getProduct((await params).slug);
    const { siteName } = await getCmsConfig();
    if (!product)
      return { title: "Product not found", robots: { index: false } };
    const canonical = productUrl(product);
    const title = product.metaTitle || product.name;
    const description = (
      product.metaDescription ||
      product.shortDescription ||
      productDescriptionText(product.description) ||
      `Discover ${product.name} at ${siteName}.`
    ).slice(0, 160);
    const image = product.socialImage || product.imageUrl;
    return {
      title,
      description,
      robots: { index: !product.noIndex, follow: true },
      ...(canonical ? { alternates: { canonical } } : {}),
      openGraph: {
        title: product.socialTitle || title,
        description: product.socialDescription || description,
        siteName,
        type: "website",
        ...(canonical ? { url: canonical } : {}),
        ...(image ? { images: [{ url: image, alt: product.name }] } : {}),
      },
      twitter: {
        card: image ? "summary_large_image" : "summary",
        title: product.socialTitle || title,
        description: product.socialDescription || description,
        ...(image ? { images: [image] } : {}),
      },
    };
  } catch (error) {
    unstable_rethrow(error);
    return {
      title: "Product temporarily unavailable",
      robots: { index: false },
    };
  }
}
async function RelatedProducts({ product }: { product: Product }) {
  const categoryResult = product.category
    ? await getProductPage({
        categoryId: product.category.id,
        pageSize: 8,
      })
    : { items: [] as Product[], total: 0, page: 1 };
  const sameCategory = categoryResult.items.filter(
    (item) => item.id !== product.id,
  );
  let related = sameCategory.slice(0, 4);
  if (related.length < 4) {
    const fallbackResult = await getProductPage({ pageSize: 10 });
    const seen = new Set([product.id, ...related.map((i) => i.id)]);
    const extras = fallbackResult.items.filter((item) => !seen.has(item.id));
    related = [...related, ...extras].slice(0, 4);
  }
  if (!related.length) return null;
  const isMixed = sameCategory.length < related.length;
  return (
    <section className="pp-related" aria-labelledby="related-title">
      <div className="pp-related-head">
        <div>
          <h2 id="related-title">
            {isMixed || !product.category
              ? "More from DS Mart — Similar & Popular Picks"
              : `More from ${product.category.name}`}
          </h2>
        </div>
        <Link
          href={
            !isMixed && product.category
              ? `/category/${encodeURIComponent(product.category.slug)}`
              : "/shop"
          }
        >
          {!isMixed && product.category ? "View collection" : "Shop all items"}
        </Link>
      </div>
      <div className="pp-rail" role="list" tabIndex={0} aria-label="Related products">
        {related.map((item) => (
          <div role="listitem" key={item.id}>
            <ProductCard product={item} />
          </div>
        ))}
      </div>
    </section>
  );
}

const paths = {
  truck: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 018 0v3",
  chat: "M4 5h16v11H9l-5 4z",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  swap: "M4 8h14l-3-3M20 16H6l3 3",
  chev: "M6 9l6 6 6-6",
};
function Icon({ name, className }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

const APPAREL_MEASUREMENTS = [
  ["S", 'Chest 38" · Length 27"'],
  ["M", 'Chest 40" · Length 28"'],
  ["L", 'Chest 42" · Length 29"'],
  ["XL", 'Chest 44" · Length 30"'],
  ["XXL", 'Chest 46" · Length 31"'],
] as const;

async function Content({ params }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  if (product.slug !== slug)
    permanentRedirect(`/product/${encodeURIComponent(product.slug)}`);
  const [site, reviews, commerceMeta] = await Promise.all([
    getSiteContext({ route: "product", productId: product.id }),
    getProductReviews(product.id),
    getStoreCommerceMeta(),
  ]);
  const jsonLd = productStructuredData(product, reviews);
  if (site?.body)
    return (
      <main id="main" className="cms-page">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <ProductFeedbackProvider key={product.id}>
          <PublishedVisualRegion
            site={site}
            region="body"
            context={{ route: "product", productId: product.id }}
          />
        </ProductFeedbackProvider>
      </main>
    );

  const isApparel =
    /polo|shirt|tee|t-shirt|hoodie|jacket|pant|jean|fashion|apparel|clothing/i.test(
      `${product.name} ${product.category?.name ?? ""}`,
    );
  const plainDesc = productDescriptionText(product.description);
  const colorMatch = plainDesc.match(/Available Color:\s*([^\n\r.]+)/i)?.[1]?.trim();
  const styleMatch = plainDesc.match(/Style:\s*([^\n\r]+)/i)?.[1]?.trim();

  const specifications: [string, string][] = [
    ...(product.brand ? [["Brand", product.brand] as [string, string]] : []),
    ...(product.barcode ? [["Barcode", product.barcode] as [string, string]] : []),
    ...(isApparel
      ? ([
          ...(colorMatch ? [["Color", colorMatch] as [string, string]] : []),
          ...(styleMatch ? [["Style", styleMatch] as [string, string]] : []),
          ["Fit", "Regular fit · Relaxed everyday cut"],
          ["Fabric & Feel", "Breathable cotton knit · Soft hand-feel"],
          ["Care", "Machine wash cold · Do not bleach · Warm iron"],
          ["Model & Fit Note", "True to standard BD/Asia apparel sizing"],
        ] as [string, string][])
      : []),
  ];

  const insideDhaka = commerceMeta.shippingRates.insideDhaka;
  const outsideDhaka = commerceMeta.shippingRates.outsideDhaka;
  const freeAbove = commerceMeta.shippingRates.freeAbove;
  const methodNames = commerceMeta.methods.map((m) => m.name).filter(Boolean);
  const paymentList = [
    ...(commerceMeta.codEnabled ? ["Cash on Delivery"] : []),
    ...(methodNames.length ? methodNames : ["bKash", "Dutch-Bangla Bank Transfer"]),
  ];

  return (
    <main id="main" className="container main-content pdp-page pp">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <nav className="pp-crumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/">Home</Link></li>
          <li><Link href="/shop">Shop</Link></li>
          {product.category && (
            <li>
              <Link href={`/category/${encodeURIComponent(product.category.slug)}`}>
                {product.category.name}
              </Link>
            </li>
          )}
          <li aria-current="page">{product.name}</li>
        </ol>
      </nav>

      <ProductFeedbackProvider key={product.id}>
        <ProductOverview
          key={product.id}
          product={product}
          commerceMeta={commerceMeta}
        />

        <nav className="pp-jump" aria-label="Product sections">
          <a href="#product-details">About</a>
          {specifications.length > 0 && <a href="#product-specs">Specs &amp; sizing</a>}
          <a href="#delivery-title">Delivery &amp; returns</a>
          <a href="#customer-reviews">Reviews</a>
        </nav>

        <div className="pp-layout">
          <div className="pp-main-col">
            <section id="product-details" className="pp-about" aria-labelledby="details-title">
              <h2 id="details-title">About this product</h2>
              <ProductRichTextRenderer
                content={
                  product.description ||
                  product.shortDescription ||
                  "Have a question about this product? Contact our team before ordering."
                }
              />
            </section>

            {isApparel && (
              <section id="product-measurements" className="pp-about pp-care-panel" aria-labelledby="measurements-title">
                <h2 id="measurements-title">Size &amp; garment measurements</h2>
                <p className="pp-subcopy">
                  Regular fit tailored for comfortable everyday wear. Measurements below are garment chest circumference and front length in inches.
                </p>
                <div className="pp-measure-grid">
                  {APPAREL_MEASUREMENTS.map(([sz, dims]) => (
                    <div key={sz} className="pp-measure-cell">
                      <strong>Size {sz}</strong>
                      <span>{dims}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="pp-side">
            {specifications.length > 0 && (
              <section id="product-specs" className="pp-ticket" aria-labelledby="specs-title">
                <div className="pp-ticket-head">
                  <h2 id="specs-title">Specifications</h2>
                </div>
                <dl>
                  {specifications.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <section className="pp-help" aria-labelledby="delivery-title">
              <h2 id="delivery-title">Delivery, payment &amp; returns</h2>
              <details name="pp-help" open>
                <summary>
                  <Icon name="truck" />Delivery time &amp; charges
                  <Icon name="chev" className="pp-chev" />
                </summary>
                <div className="pp-body">
                  <p>
                    <strong>Inside Dhaka:</strong> ৳{insideDhaka} (1–2 business days)
                    <br />
                    <strong>Outside Dhaka:</strong> ৳{outsideDhaka} (3–5 business days)
                    {freeAbove > 0 && (
                      <>
                        <br />
                        <strong>Free Delivery:</strong> Orders of ৳{freeAbove.toLocaleString("en-BD")} or more
                      </>
                    )}
                  </p>
                </div>
              </details>
              <details name="pp-help" open>
                <summary>
                  <Icon name="lock" />Payment methods
                  <Icon name="chev" className="pp-chev" />
                </summary>
                <div className="pp-body">
                  <p>
                    Accepted at checkout: <strong>{paymentList.join(", ")}</strong>.
                    {commerceMeta.fullEnabled && commerceMeta.discountValue > 0 && (
                      <> Save <strong>{commerceMeta.discountValue}%</strong> automatically when paying the full amount online.</>
                    )}
                    {!commerceMeta.codEnabled && commerceMeta.partialEnabled && (
                      <> You can also pay only the delivery charge in advance and settle the remaining balance on delivery.</>
                    )}
                  </p>
                </div>
              </details>
              <details name="pp-help">
                <summary>
                  <Icon name="swap" />Returns &amp; size exchanges
                  <Icon name="chev" className="pp-chev" />
                </summary>
                <div className="pp-body">
                  <p>
                    Eligible for a <strong>7-day return or size exchange</strong> from delivery date for unworn items with original tags and packaging.
                  </p>
                  <Link href="/contact">Request a return or exchange</Link>
                </div>
              </details>
              <details name="pp-help">
                <summary>
                  <Icon name="pin" />Tracking your order
                  <Icon name="chev" className="pp-chev" />
                </summary>
                <div className="pp-body">
                  <p>Track dispatch and courier status anytime using your order ID.</p>
                  <Link href="/track">Track order status</Link>
                </div>
              </details>
              <Link className="pp-help-foot" href="/help">More shopping help &amp; FAQs</Link>
            </section>
          </aside>
        </div>

        <div id="customer-reviews" className="pp-reviews">
          <ProductReviewsSection productId={product.id} productName={product.name} />
        </div>
      </ProductFeedbackProvider>

      <Suspense fallback={null}>
        <RelatedProducts product={product} />
      </Suspense>
    </main>
  );
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
