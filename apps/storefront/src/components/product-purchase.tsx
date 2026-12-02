"use client";

import Link from "next/link";
import { Children, cloneElement, isValidElement, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "../lib/cart";
import type { Product, StoreCommerceMeta } from "../lib/storefront";
import { money } from "../lib/shop-client";
import { getTrackingItemId, trackAddToCart } from "../lib/gtm";
import { WishlistButton } from "./shopping-actions";
import { useLanguage } from "../lib/i18n";

const SIZE_ORDER: Record<string, number> = {
  xxs: 1,
  "2xs": 1,
  xs: 2,
  s: 3,
  small: 3,
  m: 4,
  medium: 4,
  l: 5,
  large: 5,
  xl: 6,
  xxl: 7,
  "2xl": 7,
  "3xl": 8,
  xxxl: 8,
  "4xl": 9,
};

function variantSortRank(name: string, attributes?: Record<string, string>): number | null {
  const candidate = (attributes?.size || attributes?.Size || name).trim().toLowerCase();
  if (candidate in SIZE_ORDER) return SIZE_ORDER[candidate];
  const trailing = candidate.split(/[/\s-]+/).pop() || candidate;
  if (trailing in SIZE_ORDER) return SIZE_ORDER[trailing];
  const numeric = Number(candidate);
  if (Number.isFinite(numeric) && numeric > 0) return 100 + numeric;
  return null;
}

function sortVariants<T extends NonNullable<Product["variants"]>[number]>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const rankA = variantSortRank(a.name, a.attributes);
    const rankB = variantSortRank(b.name, b.attributes);
    if (rankA !== null && rankB !== null && rankA !== rankB) return rankA - rankB;
    if (rankA !== null && rankB === null) return -1;
    if (rankA === null && rankB !== null) return 1;
    return 0;
  });
}

const APPAREL_SIZE_CHART = [
  { size: "S", chestIn: "38", lengthIn: "27", shoulderIn: "16.5", chestCm: "96.5" },
  { size: "M", chestIn: "40", lengthIn: "28", shoulderIn: "17.5", chestCm: "101.5" },
  { size: "L", chestIn: "42", lengthIn: "29", shoulderIn: "18.5", chestCm: "106.5" },
  { size: "XL", chestIn: "44", lengthIn: "30", shoulderIn: "19.5", chestCm: "112" },
  { size: "XXL", chestIn: "46", lengthIn: "31", shoulderIn: "20.5", chestCm: "117" },
];

export function ProductPurchase({
  product,
  variantId,
  onVariantChange,
  view = "full",
  instanceId,
  commerceMeta,
}: {
  product: Product;
  variantId: string;
  onVariantChange: (id: string) => void;
  view?: "full" | "price" | "stock" | "variants" | "cart";
  instanceId?: string;
  commerceMeta?: StoreCommerceMeta;
}) {
  const cart = useCart();
  const router = useRouter();
  const { t, formatPrice, formatNumber, isBn } = useLanguage();
  const variants = sortVariants(product.variants || []);
  const hasVaryingPrices = new Set(variants.map((v) => v.price)).size > 1;
  const hasApparelSizes = variants.some((v) => variantSortRank(v.name, v.attributes) !== null) ||
    /polo|shirt|tee|t-shirt|hoodie|jacket|pant|jean|fashion/i.test(`${product.name} ${product.category?.name ?? ""}`);
  const sizeGuideRef = useRef<HTMLDialogElement>(null);
  const [quantity, setQuantity] = useState("1");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const quantityId = instanceId ? `${instanceId}-quantity` : "product-quantity";
  const quantityHelpId = instanceId ? `${instanceId}-quantity-help` : "quantity-help";

  const variant = variants.find((v) => v.id === variantId);
  const needsVariant = variants.length > 0 && !variant;
  const available = variants.length
    ? (variant?.availableStock ?? 0)
    : product.availableStock;
  const inCart =
    cart.lines.find(
      (line) => line.productId === product.id && line.variantId === variant?.id,
    )?.quantity ?? 0;
  const limit = Math.max(0, Math.min(10000, available) - inCart);
  const count = Number(quantity);
  const valid =
    /^\d+$/.test(quantity) &&
    Number.isSafeInteger(count) &&
    count >= 1 &&
    count <= limit;

  const price = variant?.price ?? product.price;
  const compare = needsVariant
    ? null
    : variant
      ? variant.compareAtPrice
      : product.compareAtPrice;
  const saving = compare && compare > price ? compare - price : 0;
  const discountPercent =
    compare && compare > price ? Math.round(((compare - price) / compare) * 100) : 0;

  const totalStock = variants.length
    ? variants.reduce((sum, v) => sum + v.availableStock, 0)
    : available;

  const quantityError =
    !needsVariant && limit > 0 && !valid
      ? `Enter a whole quantity from 1 to ${limit}.`
      : "";

  function changeQuantity(value: string) {
    setQuantity(value);
    setMessage("");
    setError("");
  }

  function chooseVariant(id: string) {
    onVariantChange(id);
    setQuantity("1");
    setMessage("");
    setError("");
  }

  // Fly-to-Cart Animation Implementation
  function triggerFlyToCart(onComplete?: () => void) {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      onComplete?.();
      return;
    }

    const sourceEl = document.querySelector<HTMLImageElement>(
      ".gallery-main .product-image",
    );
    const targetEl =
      document.querySelector<HTMLElement>("[data-cart-target]") ||
      document.querySelector<HTMLElement>("#header-cart-link") ||
      document.querySelector<HTMLElement>('.shopping-links a[href="/cart"]');

    if (!sourceEl || !targetEl) {
      onComplete?.();
      return;
    }

    const sRect = sourceEl.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();

    if (sRect.width === 0 || sRect.height === 0 || tRect.width === 0) {
      onComplete?.();
      return;
    }

    const clone = document.createElement("img");
    clone.src = sourceEl.src;
    clone.alt = "";
    clone.className = "fly-to-cart-clone";
    clone.style.position = "fixed";
    clone.style.zIndex = "99999";
    clone.style.pointerEvents = "none";
    clone.style.borderRadius = "14px";
    clone.style.boxShadow = "0 14px 28px rgba(0, 0, 0, 0.25)";
    clone.style.top = `${sRect.top}px`;
    clone.style.left = `${sRect.left}px`;
    clone.style.width = `${sRect.width}px`;
    clone.style.height = `${sRect.height}px`;
    clone.style.objectFit = "contain";
    clone.style.background = "white";
    document.body.appendChild(clone);

    const deltaX = tRect.left + tRect.width / 2 - (sRect.left + sRect.width / 2);
    const deltaY = tRect.top + tRect.height / 2 - (sRect.top + sRect.height / 2);

    const animation = clone.animate(
      [
        {
          transform: "translate(0px, 0px) scale(1) rotate(0deg)",
          opacity: 1,
        },
        {
          transform: `translate(${deltaX * 0.45}px, ${deltaY * 0.15 - 50}px) scale(0.65) rotate(-8deg)`,
          opacity: 0.9,
          offset: 0.45,
        },
        {
          transform: `translate(${deltaX * 0.82}px, ${deltaY * 0.65 - 20}px) scale(0.3) rotate(5deg)`,
          opacity: 0.75,
          offset: 0.8,
        },
        {
          transform: `translate(${deltaX}px, ${deltaY}px) scale(0.12) rotate(0deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 620,
        easing: "cubic-bezier(0.2, 0.8, 0.25, 1)",
        fill: "forwards",
      },
    );

    const finalize = () => {
      clone.remove();
      targetEl.classList.remove("cart-icon-bounce");
      void targetEl.offsetWidth; // re-trigger reflow
      targetEl.classList.add("cart-icon-bounce");
      setTimeout(() => {
        targetEl.classList.remove("cart-icon-bounce");
      }, 600);

      onComplete?.();
    };

    animation.onfinish = finalize;
    animation.oncancel = finalize;
  }

  function add(checkout: boolean) {
    if (lock.current || !valid || needsVariant || available < 1) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    setError("");
    let navigating = false;

    try {
      cart.add(
        {
          productId: product.id,
          variantId: variant?.id,
          variantName: variant?.name,
          slug: product.slug,
          name: product.name,
          imageUrl:
            product.images?.find(
              (image) => variant && image.variantId === variant.id,
            )?.url || product.imageUrl,
          quantity: count,
          price,
          compareAtPrice: compare && compare > price ? compare : null,
          sku: variant?.sku || product.sku,
        },
        available,
      );

      setMessage(
        `${count} ${count === 1 ? "item" : "items"} added to your cart.`,
      );
      setQuantity("1");

      try {
        const itemId = getTrackingItemId({
          sku: variant?.sku || product.sku,
          productId: product.id,
          id: variant?.id,
        });
        trackAddToCart({
          items: [
            {
              item_id: itemId,
              item_name: product.name,
              price,
              quantity: count,
              item_brand: product.brand || "DS Mart",
              item_category: product.category?.name || "General",
              item_variant: variant?.name || undefined,
              currency: "BDT",
            },
          ],
        });
      } catch {
        // Safe push wrapper: tracking must never break shopping
      }

      if (checkout) {
        router.push("/checkout");
        navigating = true;
      } else {
        // Trigger smooth Fly-to-Cart animation to header cart target
        triggerFlyToCart();
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update your cart. Please try again.",
      );
    } finally {
      if (!navigating) {
        lock.current = false;
        setBusy(false);
      }
    }
  }

  const insideDhaka = commerceMeta?.shippingRates.insideDhaka ?? 80;
  const outsideDhaka = commerceMeta?.shippingRates.outsideDhaka ?? 150;
  const freeAbove = commerceMeta?.shippingRates.freeAbove ?? 0;
  const codAvailable = commerceMeta?.codEnabled ?? false;
  const prepaidDiscount =
    commerceMeta?.fullEnabled && (commerceMeta?.discountValue ?? 0) > 0
      ? commerceMeta.discountValue
      : 0;
  const methodNames = commerceMeta?.methods.map((m) => m.name).filter(Boolean) ?? [];
  const paymentSummary = codAvailable
    ? `Cash on Delivery, ${methodNames.length ? methodNames.join(", ") : "bKash & Bank Transfer"}${prepaidDiscount ? ` (${prepaidDiscount}% off prepaid)` : ""}.`
    : `${methodNames.length ? methodNames.join(" & ") : "bKash & Bank Transfer"}${prepaidDiscount ? ` (${prepaidDiscount}% off full online pay)` : ""}${commerceMeta?.partialEnabled !== false ? ", or pay delivery fee upfront & rest on delivery" : ""}.`;
  const deliverySummary =
    freeAbove > 0
      ? `Inside Dhaka ৳${insideDhaka} (1–2 days) · Outside Dhaka ৳${outsideDhaka} (3–5 days) · Free over ৳${freeAbove.toLocaleString("en-BD")}.`
      : `Inside Dhaka ৳${insideDhaka} (1–2 days) · Outside Dhaka ৳${outsideDhaka} (3–5 days).`;

  const nonRedundantAttributes = variant?.attributes
    ? Object.entries(variant.attributes).filter(
        ([, val]) => val.trim().toLowerCase() !== variant.name.trim().toLowerCase(),
      )
    : [];

  const content = (
    <div className="purchase-actions flex flex-col gap-5">
      {/* 1. Price Section with Clear Discount Hierarchy */}
      <div data-purchase-part="price" className="pdp-price-block flex flex-col gap-1.5 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/40 border border-[var(--c-line)]">
        <div className="pdp-price-line flex flex-wrap items-baseline gap-3">
          <span className="purchase-price text-2xl sm:text-3xl font-extrabold text-[var(--c-ink)] tracking-tight">
            {needsVariant && variants.length > 1 ? "From " : ""}
            {formatPrice(needsVariant ? Math.min(...variants.map((v) => v.price)) : price)}
          </span>

          {compare && compare > price && (
            <del className="text-base text-[var(--c-muted)] font-medium line-through">
              {formatPrice(compare)}
            </del>
          )}

          {discountPercent > 0 && (
            <span className="pdp-discount inline-flex items-center px-2.5 py-0.5 rounded-full bg-lime-400/25 border border-lime-400/40 text-[var(--c-ink)] text-xs font-black uppercase tracking-wider">
              {formatNumber(discountPercent)}% {isBn ? "ছাড়" : "OFF"}
            </span>
          )}
        </div>

        {saving > 0 && (
          <p className="pdp-savings text-sm font-semibold text-emerald-700 dark:text-emerald-400 m-0">
            {isBn ? `${t("pdp_save")} ${formatPrice(saving)} (${t("pdp_per_item")})` : `You save ${formatPrice(saving)} per item`}
          </p>
        )}

        <p className="pdp-price-note text-sm text-[var(--c-ink-2)] m-0">
          {deliverySummary}
        </p>
      </div>

      {/* 2. Stock Availability Indicator */}
      <div
        className={`pdp-availability inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-sm font-semibold tracking-wide w-fit ${
          totalStock < 1 || (!needsVariant && available < 1)
            ? "unavailable bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25"
            : available <= 5 && !needsVariant
              ? "bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25"
              : "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25"
        }`}
        role="status"
        data-purchase-part="stock"
      >
        <span
          className={`w-2 h-2 rounded-full animate-pulse ${
            totalStock < 1 || (!needsVariant && available < 1)
              ? "bg-rose-500"
              : available <= 5 && !needsVariant
                ? "bg-amber-500"
                : "bg-emerald-500"
          }`}
          aria-hidden="true"
        />
        {totalStock < 1
          ? t("pdp_out_of_stock")
          : needsVariant
            ? (isBn ? "উপলব্ধতা যাচাই করতে ভ্যারিয়েন্ট নির্বাচন করুন" : "Choose a size or option")
            : available < 1
              ? (isBn ? "এই ভ্যারিয়েন্টটির স্টক শেষ" : "This option is out of stock")
              : available <= 5
                ? (isBn ? `মাত্র ${formatNumber(available)}টি অবশিষ্ট আছে — দ্রুত অর্ডার করুন` : `Only ${available} left in stock — order soon`)
                : t("pdp_in_stock")}
      </div>

      {/* 3. Product Variants Selection Chips */}
      {variants.length > 0 && (
        <fieldset data-purchase-part="variants" className="pdp-variants pdp-variants-clean border-0 p-0 m-0 space-y-2.5">
          <div className="pdp-variants-header flex items-center justify-between gap-3 w-full">
            <legend className="pdp-variants-legend border-0 p-0 m-0 text-sm font-bold text-[var(--c-ink)] tracking-wide">
              {hasApparelSizes ? "Select size" : "Choose an option"}
              {variant ? `: ${variant.name}` : ""}
            </legend>
            {hasApparelSizes && (
              <button
                type="button"
                className="text-sm font-semibold text-[var(--c-ink)] underline underline-offset-4 hover:opacity-80 cursor-pointer bg-transparent border-0 p-0"
                onClick={() => sizeGuideRef.current?.showModal()}
              >
                Size guide
              </button>
            )}
          </div>

          <div className="pdp-option-grid flex flex-wrap gap-2.5">
            {variants.map((v) => {
              const isSelected = v.id === variantId;
              const isOut = v.availableStock < 1;

              return (
                <button
                  key={v.id}
                  type="button"
                  aria-label={isOut ? `${v.name} — Out of stock` : v.name}
                  className={`pdp-option group min-w-[56px] px-4 py-2.5 rounded-xl border text-center flex flex-col items-center justify-center transition-all ${
                    isSelected
                      ? "border-[var(--c-ink)] bg-[var(--c-ink)] text-[var(--bg-c)] font-bold shadow-xs ring-2 ring-[var(--lime)]"
                      : isOut
                        ? "border-[var(--c-line)] opacity-45 bg-slate-200/70 dark:bg-white/5 text-[var(--c-muted)] cursor-not-allowed line-through"
                        : "border-[var(--c-line)] bg-[var(--glass-solid)] text-[var(--c-ink)] hover:border-[var(--c-ink)]"
                  }`}
                  aria-pressed={isSelected}
                  disabled={isOut}
                  onClick={() => chooseVariant(v.id)}
                >
                  <strong className="text-sm block leading-tight">{v.name}</strong>
                  {hasVaryingPrices && !isOut && (
                    <small className={`text-xs block mt-0.5 whitespace-nowrap ${isSelected ? "opacity-90" : "text-[var(--c-muted)]"}`}>
                      {formatPrice(v.price)}
                    </small>
                  )}
                </button>
              );
            })}
          </div>

          {needsVariant && (
            <p className="muted small text-amber-700 dark:text-amber-300 text-sm mt-1">
              Please select an available option before adding to your cart.
            </p>
          )}
        </fieldset>
      )}

      {/* Non-redundant secondary variant attributes (e.g. Color when combined with Size) */}
      {nonRedundantAttributes.length > 0 && (
        <dl data-purchase-part="variants" className="pdp-variant-facts grid grid-cols-2 gap-2 text-sm py-2 border-y border-[var(--c-line)]">
          {nonRedundantAttributes.map(([label, value]) => (
            <div key={label} className="flex gap-1.5">
              <dt className="text-[var(--c-muted)] font-medium capitalize">{label}:</dt>
              <dd className="font-semibold text-[var(--c-ink)] m-0">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(variant?.sku || product.sku) && (
        <p className="pdp-sku text-sm font-mono text-[var(--c-ink-2)] m-0">
          SKU: {variant?.sku || product.sku}
        </p>
      )}

      {/* 4. Quantity Stepper & Add to Cart / Buy Now CTAs */}
      <div data-purchase-part="cart" className="pdp-buy-controls flex flex-col gap-3 pt-1">
        <div className="flex items-center gap-3">
          <label htmlFor={quantityId} className="text-xs font-bold uppercase tracking-wider text-[var(--c-ink)]">
            Quantity
          </label>

          <div className="pdp-quantity-row flex items-center gap-2.5">
            <div className="pdp-stepper inline-flex items-center border border-[var(--c-line)] rounded-xl bg-[var(--glass-solid)] overflow-hidden h-11">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={needsVariant || count <= 1 || !valid || busy}
                onClick={() => changeQuantity(String(count - 1))}
                className="w-10 h-full flex items-center justify-center text-sm font-bold text-[var(--c-ink)] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30 transition-colors"
              >
                −
              </button>
              <input
                id={quantityId}
                type="number"
                inputMode="numeric"
                min={1}
                max={limit || 1}
                step={1}
                value={quantity}
                disabled={needsVariant || limit < 1 || busy}
                aria-invalid={Boolean(quantityError)}
                aria-describedby={quantityHelpId}
                onChange={(event) => changeQuantity(event.target.value)}
                onBlur={() => {
                  if (!valid && limit > 0 && !needsVariant)
                    changeQuantity(
                      String(
                        Math.max(
                          1,
                          Math.min(
                            limit,
                            Number.isFinite(count) ? Math.floor(count) : 1,
                          ),
                        ),
                      ),
                    );
                }}
                className="w-12 h-full text-center text-sm font-bold text-[var(--c-ink)] bg-transparent border-0 focus:outline-hidden"
              />
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={needsVariant || !valid || count >= limit || busy}
                onClick={() => changeQuantity(String(count + 1))}
                className="w-10 h-full flex items-center justify-center text-sm font-bold text-[var(--c-ink)] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30 transition-colors"
              >
                +
              </button>
            </div>

            {inCart > 0 && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                ({inCart} already in cart)
              </span>
            )}
          </div>
        </div>

        <p
          id={quantityHelpId}
          className={quantityError ? "pdp-inline-error text-sm text-red-600 m-0" : "text-sm text-[var(--c-muted)] m-0"}
        >
          {quantityError ||
            (!needsVariant && available > 0 && limit === 0
              ? "All available stock is already in your cart."
              : "Stock and final prices are verified at checkout.")}
        </p>

        {/* Primary Action Buttons: Add to Cart & Buy Now */}
        <div className="pdp-primary-actions grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
          <button
            type="button"
            className="primary-button h-12 rounded-xl bg-[#d8f45a] hover:bg-[#c9e847] active:scale-[0.98] text-slate-900 font-bold text-sm tracking-wide shadow-sm hover:shadow flex items-center justify-center gap-2 transition-all disabled:opacity-40 disabled:pointer-events-none"
            disabled={busy || !valid || needsVariant || available < 1}
            onClick={() => add(false)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            {busy
              ? t("pdp_adding")
              : available < 1 && !needsVariant
                ? t("card_out_of_stock")
                : t("pdp_add_to_cart")}
          </button>

          <button
            type="button"
            className="secondary-button pdp-buy-now h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 font-bold text-sm tracking-wide shadow-sm active:scale-[0.98] flex items-center justify-center gap-2 transition-all disabled:opacity-40 disabled:pointer-events-none"
            disabled={busy || !valid || needsVariant || available < 1}
            onClick={() => add(true)}
          >
            <span>{t("pdp_buy_now")}</span>
            <span aria-hidden="true">↗</span>
          </button>
        </div>
      </div>

      {/* Cart Feedback Alerts */}
      <div data-purchase-part="cart" aria-live="polite" aria-atomic="true">
        {message && (
          <p className="pdp-cart-success p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between m-0">
            <span>✓ {message}</span>
            <Link
              href="/cart"
              className="underline font-bold hover:text-emerald-600 ml-2"
            >
              {t("pdp_view_cart")}
            </Link>
          </p>
        )}
      </div>

      {error && (
        <p data-purchase-part="cart" role="alert" className="shop-error p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold m-0">
          {error}
        </p>
      )}

      {/* 5. Wishlist & Share Options */}
      <div className="pdp-secondary-actions flex items-center gap-3 pt-1">
        <div className="flex-1">
          <WishlistButton product={product} />
        </div>
        <ShareProduct name={product.name} />
      </div>

      <div className="pdp-trust-guarantees">
        {[
          [
            "Dhaka & Nationwide Delivery",
            deliverySummary,
            "#delivery-title",
          ],
          [
            codAvailable ? "Flexible Payments & COD" : "Accepted Payment Methods",
            paymentSummary,
            "#delivery-title",
          ],
          [
            "7-Day Return & Size Exchange",
            "Easy 7-day return or size exchange on unworn items with original tags.",
            "#delivery-title",
          ],
          [
            "Live Order Tracking",
            "Track dispatch & courier status anytime with your order number.",
            "/track",
          ],
        ].map(([title, description, href], index) => (
          <Link className="pdp-trust-card" href={href} key={title}>
            <span className="pdp-benefit-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d={index === 0 ? "M3 7h12v10H3zM15 10h4l3 4v3h-7M7 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4" : index === 1 ? "M3 5h18v14H3zM3 10h18M7 15h4" : index === 2 ? "M4 8h14l-3-3M20 16H6l3 3" : "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"} />
              </svg>
            </span>
            <div className="trust-content">
              <strong>{title}</strong>
              <span>{description}</span>
            </div>
          </Link>
        ))}
      </div>

      {/* Size Guide Modal */}
      {hasApparelSizes && (
        <dialog
          ref={sizeGuideRef}
          aria-label="Apparel size chart"
          className="pdp-size-dialog"
          onClick={(e) => {
            if (e.target === e.currentTarget) sizeGuideRef.current?.close();
          }}
        >
          <div className="pdp-size-dialog-inner">
            <div className="pdp-size-dialog-head">
              <h3>Size Guide &amp; Measurements</h3>
              <button
                type="button"
                aria-label="Close size guide"
                className="secondary-button"
                onClick={() => sizeGuideRef.current?.close()}
              >
                ✕
              </button>
            </div>
            <p className="pdp-size-note">
              Standard garment measurements shown in inches (relaxed regular fit). If you prefer a looser fit or fall between two sizes, choose the larger size.
            </p>
            <div className="pdp-size-table-wrap">
              <table className="pdp-size-table">
                <thead>
                  <tr>
                    <th>Size</th>
                    <th>Chest (in)</th>
                    <th>Length (in)</th>
                    <th>Shoulder (in)</th>
                    <th>Chest (cm)</th>
                  </tr>
                </thead>
                <tbody>
                  {APPAREL_SIZE_CHART.map((row) => (
                    <tr key={row.size}>
                      <td><strong>{row.size}</strong></td>
                      <td>{row.chestIn}&quot;</td>
                      <td>{row.lengthIn}&quot;</td>
                      <td>{row.shoulderIn}&quot;</td>
                      <td>{row.chestCm} cm</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </dialog>
      )}

      {/* 7. Mobile Sticky Bottom Purchase Bar (hidden on desktop via CSS) */}
      <div
        data-contact-avoid="true"
        className="pdp-mobile-sticky-bar"
      >
        <div className="mobile-price-group">
          <div className="mobile-price-row">
            <span className="mobile-price">
              {formatPrice(price)}
            </span>
            {compare && compare > price && (
              <del className="mobile-compare-price">was {formatPrice(compare)}</del>
            )}
          </div>
          <span className="mobile-product-title">
            {product.name}
          </span>
        </div>

        <div className="mobile-sticky-controls">
          {variants.length > 0 && (
            <select
              aria-label="Select size"
              className="mobile-size-select"
              value={variantId}
              onChange={(e) => chooseVariant(e.target.value)}
            >
              {!variantId && <option value="">Size</option>}
              {variants.map((v) => (
                <option key={v.id} value={v.id} disabled={v.availableStock < 1}>
                  {v.name}
                  {v.availableStock < 1 ? " (Out)" : ""}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="mobile-add-btn"
            disabled={busy || !valid || needsVariant || available < 1}
            onClick={() => add(false)}
          >
            <span>{busy ? t("pdp_adding") : available < 1 ? t("pdp_sold_out") : t("pdp_add_to_cart")}</span>
          </button>
        </div>
      </div>
    </div>
  );
  if (view === "full") return content;
  return cloneElement(content, {}, Children.toArray(content.props.children).filter(
    (child) => isValidElement<Record<string, unknown>>(child) && child.props["data-purchase-part"] === view,
  ));
}

function ShareProduct({ name }: { name: string }) {
  const [notice, setNotice] = useState("");

  return (
    <div className="relative">
      <button
        type="button"
        className="secondary-button px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-[var(--c-line)] hover:bg-[var(--glass)] transition-colors"
        onClick={async () => {
          try {
            if (navigator.share)
              await navigator.share({ title: name, url: window.location.href });
            else {
              await navigator.clipboard.writeText(window.location.href);
              setNotice("Link copied!");
              setTimeout(() => setNotice(""), 3000);
            }
          } catch (error) {
            if (!(error instanceof Error && error.name === "AbortError"))
              setNotice("Copy from address bar");
          }
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>
        <span>Share</span>
      </button>

      {notice && (
        <span
          className="absolute -top-7 right-0 px-2 py-0.5 rounded bg-[var(--c-ink)] text-[var(--bg-c)] text-[10px] font-bold shadow-sm whitespace-nowrap"
          role="status"
        >
          {notice}
        </span>
      )}
    </div>
  );
}
