import { productDescriptionText } from "@commerce/product-content";
import type { Product, PublicReviewData } from "./storefront";
export function publicUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
export function productUrl(product: Product) {
  const explicit = publicUrl(product.canonicalUrl);
  if (explicit) return explicit;
  const origin = publicUrl(process.env.STOREFRONT_ORIGIN);
  return origin
    ? new URL(`/product/${encodeURIComponent(product.slug)}`, origin).href
    : undefined;
}
export function productStructuredData(
  product: Product,
  reviews?: PublicReviewData | null,
) {
  const url = productUrl(product);
  const choices = product.variants?.length
    ? product.variants
    : [
        {
          price: product.price,
          availableStock: product.availableStock,
          sku: product.sku,
        },
      ];
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(url ? { url } : {}),
    sku: product.sku,
    description:
      product.shortDescription ||
      productDescriptionText(product.description) ||
      undefined,
    image: product.images?.map((image) => image.url),
    ...(product.brand
      ? { brand: { "@type": "Brand", name: product.brand } }
      : {}),
    ...(product.category ? { category: product.category.name } : {}),
    offers: choices.map((choice) => ({
      "@type": "Offer",
      priceCurrency: "BDT",
      price: choice.price.toFixed(2),
      itemCondition: "https://schema.org/NewCondition",
      availability: `https://schema.org/${choice.availableStock > 0 ? "InStock" : "OutOfStock"}`,
      ...(choice.sku ? { sku: choice.sku } : {}),
      seller: { "@type": "Organization", name: "DS Mart" },
      ...(url ? { url } : {}),
    })),
    ...(reviews && reviews.summary.total > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(reviews.summary.averageRating.toFixed(1)),
            reviewCount: reviews.summary.total,
            bestRating: 5,
            worstRating: 1,
          },
          ...(reviews.items.length
            ? {
                review: reviews.items.map((item) => ({
                  "@type": "Review",
                  author: { "@type": "Person", name: item.authorName },
                  datePublished: item.createdAt,
                  reviewBody: item.content,
                  ...(item.title ? { name: item.title } : {}),
                  reviewRating: {
                    "@type": "Rating",
                    ratingValue: item.rating,
                    bestRating: 5,
                    worstRating: 1,
                  },
                })),
              }
            : {}),
        }
      : {}),
  };
}
