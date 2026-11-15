"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { Product } from "../../lib/storefront";
import { ProductPurchase } from "../product-purchase";
import { ProductGallery } from "../product-gallery";
import { useLanguage } from "../../lib/i18n";
import { useCart } from "../../lib/cart";
import Link from "next/link";

const Selection = createContext<{ values: Record<string, string>; select: (product: string, variant: string) => void } | null>(null);
export function VisualProductState({ products, children }: { products: Product[]; children: ReactNode }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(products.map((product) => {
    const variants = product.variants ?? [];
    return [product.id, variants.find((variant) => variant.isDefault && variant.availableStock > 0)?.id ?? (variants.length === 1 && variants[0].availableStock > 0 ? variants[0].id : "")];
  })));
  return <Selection.Provider value={{ values, select: (id, variant) => setValues((previous) => ({ ...previous, [id]: variant })) }}>{children}</Selection.Provider>;
}
export function VisualProductControl({ product, part, id }: { product: Product; part: "price" | "compare-at" | "image" | "stock" | "variants" | "cart"; id: string }) {
  const selection = useContext(Selection);
  const { formatPrice } = useLanguage();
  if (!selection) throw Error("Visual product selection context missing");
  const variantId = selection.values[product.id] ?? "";
  if (part === "image") {
    const images = product.images ?? [], matching = images.filter((image) => image.variantId === variantId);
    return <ProductGallery key={variantId} name={product.name} images={matching.length ? [...matching, ...images.filter((image) => !image.variantId)] : images} />;
  }
  if (part === "compare-at") {
    const variant = product.variants?.find((item) => item.id === variantId);
    const price = variant?.price ?? product.price;
    const compare = variant ? variant.compareAtPrice : product.variants?.length ? null : product.compareAtPrice;
    return compare && compare > price ? <del>{formatPrice(compare)}</del> : null;
  }
  return <ProductPurchase product={product} variantId={variantId} onVariantChange={(variant) => selection.select(product.id, variant)} view={part} instanceId={id} />;
}
export function VisualCartLink({ label }: { label: string }) {
  const cart = useCart();
  return <Link href="/cart">{label} <span aria-label="Cart quantity">{cart.count}</span></Link>;
}
