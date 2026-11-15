/* eslint-disable @next/next/no-img-element -- Validated CMS assets support local/S3 public URLs. */
import Link from "next/link";
import type { CSSProperties } from "react";
import {
  assetSource,
  safeHref,
  sectionProducts,
  type Asset,
  type Image,
  type Section,
} from "../lib/cms";
import { getCategories, imageUrl } from "../lib/storefront";
import { ProductCard } from "./home-sections";
import { BannerSlider, SaleCountdown } from "./cms-interactive";
import { Newsletter } from './newsletter';
import { BrandArtwork } from "./brand-artwork";
import { HeroBanner } from "./hero-banner";
import { DepartmentBento } from "./department-bento";
import { RecentlyViewedSection } from "./recently-viewed";
import { CustomerReviewsSection } from "./customer-reviews-section";
import { BrandShowcaseSlider } from "./brand-showcase-slider";
function Picture({ image, assets }: { image?: Image; assets: Asset[] }) {
  const imgWithUrl = image as (Image & { url?: string }) | undefined;
  const src = (imgWithUrl?.url ? imageUrl(imgWithUrl.url) : null) || assetSource(assets, image?.assetId);
  if (!src) return null;
  const picture = (
    <img
      className="cms-image"
      src={src}
      alt={image?.alt || ""}
      loading="lazy"
    />
  );
  const href = safeHref(image?.href);
  return href ? <Link href={href}>{picture}</Link> : picture;
}
function Button({ button }: { button?: { label: string; href: string } }) {
  const href = safeHref(button?.href);
  return href && button ? (
    <Link className="primary-button" href={href}>
      {button.label}
    </Link>
  ) : null;
}
function Hero({
  config,
  assets,
}: {
  config: Record<string, unknown>;
  assets: Asset[];
}) {
  return (
    <div
      className="hero cms-hero"
      style={{
        textAlign: (config.align || "left") as CSSProperties["textAlign"],
      }}
    >
      <div className="hero-content">
        <h2>{String(config.title || "")}</h2>
        {typeof config.subtitle === "string" && <p>{config.subtitle}</p>}
        <Button button={config.button as { label: string; href: string }} />
      </div>
      {assetSource(assets, (config.image as Image | undefined)?.assetId)
        ? <Picture image={config.image as Image} assets={assets} />
        : <BrandArtwork />}
    </div>
  );
}
type Tile = { name: string; image?: Image; href?: string };
async function Block({
  section,
  assets,
}: {
  section: Section;
  assets: Asset[];
}) {
  const c = section.config;
  const title = typeof c.title === "string" ? <h2>{c.title}</h2> : null;
  if (section.type === "hero") return <HeroBanner config={c} assets={assets} />;
  if (section.type === "bannerSlider")
    return (
      <BannerSlider
        seconds={Number(c.intervalSeconds || 6)}
        slides={(c.slides as Record<string, unknown>[]).map((slide, i) => (
          <Hero key={i} config={slide} assets={assets} />
        ))}
      />
    );
  if (["productGrid", "productCarousel", "flashSale"].includes(section.type)) {
    // Server rendering intentionally evaluates expiry once for this request.
    const endsAtStr = typeof c.endsAt === "string" ? c.endsAt.trim() : "";
    const endsAtTime = endsAtStr ? new Date(endsAtStr).getTime() : NaN;
    const hasValidDeadline = !isNaN(endsAtTime);
    const expired =
      section.type === "flashSale" &&
      (hasValidDeadline ? endsAtTime <= Date.now() : true);
    // When a flash sale has no valid deadline or has expired, completely hide the entire section on the storefront.
    if (section.type === "flashSale" && (!hasValidDeadline || expired)) {
      return null;
    }
    const products = await sectionProducts(c);
    const cols = Number(c.columns || 4);
    return (
      <>
        <div className="section-head">
          {title}
          {section.type === "flashSale" && hasValidDeadline && !expired && (
            <SaleCountdown endsAt={endsAtStr} />
          )}
        </div>
        {products.length ? (
          <div
            className={
              section.type === "productCarousel"
                ? "cms-carousel"
                : "products-grid cms-grid"
            }
            data-columns={cols}
            style={{ "--columns": cols } as CSSProperties}
          >
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <p className="empty-content">
            {expired
              ? "This sale event has ended."
              : "No products are available in this collection yet."}
          </p>
        )}
      </>
    );
  }
  if (section.type === "categoryGrid") {
    const rawCategoryIds = Array.isArray(c.categoryIds) ? (c.categoryIds as string[]) : [];
    const selectionMode = (c.selectionMode as string) || (rawCategoryIds.length > 0 ? "manual" : "auto");
    const layoutType = (c.layoutType as "adaptive" | "equal" | "featured") || "adaptive";
    const columns = Number(c.columns || 4);
    const limit = c.limit === "all" ? Infinity : Number(c.limit || 6);
    const showViewAll = c.showViewAll !== false;
    const featuredCategoryId = typeof c.featuredCategoryId === "string" && c.featuredCategoryId.trim() ? c.featuredCategoryId : undefined;

    const [all, configured] = await Promise.all([
      getCategories(undefined, { includeCounts: true }),
      rawCategoryIds.length ? getCategories(rawCategoryIds, { includeCounts: true }) : Promise.resolve([]),
    ]);

    let selected: typeof all;
    if (selectionMode === "manual" && rawCategoryIds.length > 0) {
      selected = rawCategoryIds
        .map((id) => configured.find((category) => category.id === id))
        .filter((category): category is (typeof all)[number] => category !== undefined);
    } else {
      // Auto selection: top categories sorted by product count
      selected = [...all].sort((a, b) => (b.productCount ?? 0) - (a.productCount ?? 0));
    }

    const hasMore = all.length > selected.length || (limit !== Infinity && selected.length > limit);
    const displayedCategories = limit === Infinity ? selected : selected.slice(0, limit);

    return (
      <DepartmentBento
        categories={displayedCategories}
        hasMore={hasMore}
        showViewAll={showViewAll}
        title={typeof c.title === "string" && c.title.trim() ? c.title : undefined}
        subtitle={typeof c.subtitle === "string" && c.subtitle.trim() ? c.subtitle : undefined}
        layoutType={layoutType}
        columns={columns}
        featuredCategoryId={featuredCategoryId}
      />
    );
  }
  if (section.type === "brandShowcase") {
    const brands = (Array.isArray(c.brands) ? c.brands : []) as Tile[];
    return (
      <BrandShowcaseSlider
        title={title}
        brands={brands}
        assets={assets}
      />
    );
  }
  if (section.type === "featuredCollections") {
    const tiles = (Array.isArray(c.collections) ? c.collections : []) as Tile[];
    return (
      <>
        {title}
        <div className="cms-tiles">
          {tiles.map((tile, i) => (
            <article key={i} className="cms-tile">
              <Picture image={tile.image} assets={assets} />
              {safeHref(tile.href) ? (
                <Link href={safeHref(tile.href)!}>{tile.name}</Link>
              ) : (
                <p>{tile.name}</p>
              )}
            </article>
          ))}
        </div>
      </>
    );
  }
  if (section.type === "promoBanner")
    return (
      <div className="cms-promo">
        {title}
        {typeof c.description === "string" && <p>{c.description}</p>}
        <Picture image={c.image as Image} assets={assets} />
        <Button button={c.button as { label: string; href: string }} />
      </div>
    );
  if (section.type === "imageText")
    return (
      <div
        className={`cms-image-text ${c.imagePosition === "right" ? "image-right" : ""}`}
      >
        <Picture image={c.image as Image} assets={assets} />
        <div>
          {title}
          {(Array.isArray(c.paragraphs) ? (c.paragraphs as string[]) : []).map((text, i) => (
            <p key={i}>{text}</p>
          ))}
          <Button button={c.button as { label: string; href: string }} />
        </div>
      </div>
    );
  if (section.type === "richText")
    return (
      <div className="cms-prose">
        {title}
        {(Array.isArray(c.paragraphs) ? (c.paragraphs as string[]) : []).map((text, i) => (
          <p key={i}>{text}</p>
        ))}
      </div>
    );
  if (section.type === "faq")
    return (
      <div className="cms-faq">
        {title}
        {(Array.isArray(c.items) ? (c.items as { question: string; answer: string }[]) : []).map((item, i) => (
          <details key={i}>
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </div>
    );
  if (section.type === "newsletter")
    return (
      <Newsletter title={typeof c.title === "string" ? c.title : undefined} description={String(c.description || "")} buttonLabel={String(c.buttonLabel || "Subscribe")} consentText={String(c.consentText || "")} privacyHref={String(c.privacyHref || "/help")} />
    );
  if (section.type === "trustFeatures") {
    const icons: Record<string, string> = {
      shield: "◇",
      truck: "↗",
      return: "↶",
      support: "☏",
      payment: "▣",
      quality: "★",
    };
    return (
      <>
        {title}
        <div className="cms-tiles">
          {(
            c.items as { title: string; description: string; icon: string }[]
          ).map((item, i) => (
            <article key={i} className="cms-tile">
              <span aria-hidden="true" className="trust-icon">
                {icons[item.icon]}
              </span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </>
    );
  }
  if (section.type === "recentlyViewed") {
    return (
      <RecentlyViewedSection
        title={typeof c.title === "string" ? c.title : undefined}
        limit={Number(c.limit) || 8}
      />
    );
  }
  if (section.type === "customerReviews") {
    return (
      <CustomerReviewsSection
        title={typeof c.title === "string" ? c.title : undefined}
        subtitle={typeof c.subtitle === "string" ? c.subtitle : undefined}
        limit={Number(c.limit) || 6}
      />
    );
  }
  return null;
}

async function SafeBlock({
  section,
  assets,
}: {
  section: Section;
  assets: Asset[];
}) {
  try {
    return await Block({ section, assets });
  } catch (error) {
    console.error(`Failed to render CMS section ${section.type} (${section.id}):`, error);
    return null;
  }
}

export function CmsSections({
  sections,
  assets,
}: {
  sections: Section[];
  assets: Asset[];
}) {
  const supported = new Set([
    "hero",
    "bannerSlider",
    "categoryGrid",
    "productGrid",
    "productCarousel",
    "featuredCollections",
    "brandShowcase",
    "flashSale",
    "promoBanner",
    "imageText",
    "richText",
    "faq",
    "newsletter",
    "trustFeatures",
    "recentlyViewed",
    "customerReviews",
  ]);
  return (
    <>
      {sections
        .filter((section) => section.visible && supported.has(section.type))
        .map((section) => (
          <section
            key={section.id}
            className={`cms-section ${section.type === "categoryGrid" ? "department-home-section" : ""} ${section.responsive?.width === "full" ? "cms-full" : "container"} ${section.responsive?.mobile === false ? "cms-hide-mobile" : ""} ${section.responsive?.tablet === false ? "cms-hide-tablet" : ""} ${section.responsive?.desktop === false ? "cms-hide-desktop" : ""}`}
            style={
              {
                "--section-padding": `${section.responsive?.padding ?? 4}rem`,
              } as CSSProperties
            }
          >
            <SafeBlock section={section} assets={assets} />
          </section>
        ))}
    </>
  );
}
