"use client";
import { control } from "./catalog-ui";

export const extraDefaults = {
  type: "SIMPLE",
  status: "DRAFT",
  barcode: "",
  manufacturer: "",
  tags: "",
  collections: "",
  internalNotes: "",
  isVisible: true,
  isFeatured: false,
  costPrice: "",
  compareAtPrice: "",
  saleStartsAt: "",
  saleEndsAt: "",
  currency: "BDT",
  taxClass: "standard",
  taxInclusive: false,
  trackInventory: true,
  backorderPolicy: "DENY",
  requiresShipping: true,
  shippingClass: "",
  freeShipping: false,
  weight: "",
  length: "",
  width: "",
  height: "",
  weightUnit: "kg",
  dimensionUnit: "cm",
  countryOfOrigin: "",
  hsCode: "",
  canonicalUrl: "",
  noIndex: false,
  socialTitle: "",
  socialDescription: "",
  socialImage: "",
  options: "[]",
};
export type ExtraFields = typeof extraDefaults;
type Key = keyof ExtraFields;
export function extraFromProduct(product: object): ExtraFields {
  const source = product as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(extraDefaults).map(([key, fallback]) => [
      key,
      key === "tags" || key === "collections"
        ? ((source[key] as string[]) ?? []).join(", ")
        : key === "options"
          ? JSON.stringify(source.options ?? [], null, 2)
          : key === "saleStartsAt" || key === "saleEndsAt"
            ? source[key]
              ? new Date(String(source[key])).toISOString().slice(0, 16)
              : ""
            : (source[key] ?? fallback),
    ]),
  ) as ExtraFields;
}
export function extraPayload(fields: ExtraFields) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => {
      if (key === "tags" || key === "collections") {
        return [
          key,
          String(value)
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
        ];
      }
      if (key === "options") {
        let parsed: unknown = [];
        try {
          parsed = JSON.parse(String(value));
        } catch {
          parsed = [];
        }
        const cleaned = Array.isArray(parsed)
          ? parsed
              .filter(
                (item): item is { name: string; values: unknown[] } =>
                  Boolean(item) &&
                  typeof item === "object" &&
                  typeof (item as { name?: unknown }).name === "string" &&
                  Array.isArray((item as { values?: unknown }).values),
              )
              .map((item) => ({
                name: item.name.trim(),
                values: item.values
                  .map((entry) => String(entry).trim())
                  .filter(Boolean),
              }))
              .filter((item) => item.name.length > 0 && item.values.length > 0)
          : [];
        return [key, cleaned];
      }
      if (key === "saleStartsAt" || key === "saleEndsAt") {
        const ts = value ? Date.parse(String(value) + "Z") : NaN;
        return [key, !Number.isNaN(ts) ? new Date(ts).toISOString() : null];
      }
      if (key === "countryOfOrigin" || key === "currency") {
        const trimmed = String(value).trim().toUpperCase();
        return [key, trimmed === "" ? null : trimmed];
      }
      return [key, value === "" ? null : value];
    }),
  );
}

export function ProductFields({
  tab,
  value,
  onChange,
  regularPrice,
  only,
  exclude = [],
}: {
  tab: string;
  value: ExtraFields;
  onChange: (value: ExtraFields) => void;
  regularPrice: string;
  only?: Key[];
  exclude?: Key[];
}) {
  const visible = (key: Key) =>
    (!only || only.includes(key)) &&
    !exclude.includes(key) &&
    !(
      tab === "shipping" &&
      !value.requiresShipping &&
      key !== "requiresShipping"
    );
  let margin = "";
  if (
    /^\d+(\.\d{1,2})?$/.test(regularPrice) &&
    /^\d+(\.\d{1,2})?$/.test(value.costPrice)
  ) {
    const cents = (text: string) => {
      const [whole, fraction = ""] = text.split(".");
      return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
    };
    const price = cents(regularPrice);
    if (price > BigInt(0)) {
      const percent =
        ((price - cents(value.costPrice)) * BigInt(10000)) / price;
      margin = (Number(percent) / 100).toFixed(2) + "%";
    }
  }
  const text = (
    key: Key,
    label: string,
    type = "text",
    maxLength = 200,
    placeholder?: string,
  ) =>
    visible(key) ? (
      <label key={key} className="space-y-2 text-sm font-medium">
        {label}
        <input
          className={control}
          type={type}
          min={type === "number" ? "0" : undefined}
          step={
            type === "number"
              ? ["costPrice", "compareAtPrice"].includes(key)
                ? ".01"
                : ".001"
              : undefined
          }
          maxLength={maxLength}
          placeholder={placeholder}
          value={String(value[key])}
          onChange={(e) => {
            const raw = e.target.value;
            const next =
              key === "countryOfOrigin" || key === "currency"
                ? raw.toUpperCase()
                : raw;
            onChange({ ...value, [key]: next });
          }}
        />
      </label>
    ) : null;
  const check = (key: Key, label: string) =>
    visible(key) ? (
      <label key={key} className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={Boolean(value[key])}
          onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
        />
        {label}
      </label>
    ) : null;
  const select = (key: Key, label: string, options: string[]) =>
    visible(key) ? (
      <label key={key} className="space-y-2 text-sm font-medium">
        {label}
        <select
          className={control}
          value={String(value[key])}
          onChange={(e) => onChange({ ...value, [key]: e.target.value })}
        >
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
    ) : null;
  return (
    <>
      {tab === "general" && (
        <>
          {select("type", "Product type", ["SIMPLE", "VARIABLE"])}
          {text("barcode", "Barcode / GTIN / UPC / EAN", "text", 100)}
          {text("manufacturer", "Manufacturer", "text", 150)}
          {text("tags", "Tags (comma separated)", "text", 5000)}
          {text("collections", "Collections (comma separated)", "text", 5000)}
          {visible("internalNotes") && (
            <label className="space-y-2 text-sm font-medium md:col-span-2">
              Internal notes
              <textarea
                className={control}
                rows={3}
                maxLength={5000}
                value={value.internalNotes}
                onChange={(e) =>
                  onChange({ ...value, internalNotes: e.target.value })
                }
              />
            </label>
          )}
        </>
      )}
      {tab === "pricing" && (
        <>
          {text("costPrice", "Cost price (administrators only)", "number", 20, "0.00")}
          {text("compareAtPrice", "Compare-at price", "number", 20, "0.00")}
          {margin && visible("costPrice") && (
            <p className="text-sm font-medium text-indigo-600 dark:text-amber-400 md:col-span-2">
              Gross margin at regular price: {margin}
            </p>
          )}
          {text("saleStartsAt", "Sale starts (UTC)", "datetime-local")}
          {text("saleEndsAt", "Sale ends (UTC)", "datetime-local")}
          {text("currency", "Currency (ISO 4217)", "text", 3, "BDT")}
          {text("taxClass", "Tax class", "text", 50, "standard")}
          {check("taxInclusive", "Prices include tax")}
        </>
      )}
      {tab === "inventory" && (
        <>
          {check("trackInventory", "Track inventory")}
          {value.trackInventory &&
            select("backorderPolicy", "Backorder policy", [
              "DENY",
              "ALLOW",
              "NOTIFY",
            ])}
        </>
      )}
      {tab === "shipping" && (
        <>
          {check("requiresShipping", "Physical product / requires shipping")}
          {check("freeShipping", "Eligible for free shipping")}
          {text("weight", "Weight", "number", 20, "0.00")}
          {select("weightUnit", "Weight unit", ["kg", "g", "lb", "oz"])}
          {value.requiresShipping && (
            <details className="md:col-span-2">
              <summary>Dimensions, customs &amp; shipping class</summary>
              <div className="product-editor-fields">
                {text("shippingClass", "Shipping class", "text", 100)}
                {select("dimensionUnit", "Dimension unit", ["cm", "mm", "in", "m"])}
                {text("length", "Length", "number", 20, "0.00")}
                {text("width", "Width", "number", 20, "0.00")}
                {text("height", "Height", "number", 20, "0.00")}
                {text(
                  "countryOfOrigin",
                  "Country of origin (ISO alpha-2)",
                  "text",
                  2,
                  "BD",
                )}
                {text("hsCode", "Harmonized tariff code", "text", 10, "610910")}
              </div>
            </details>
          )}
        </>
      )}
      {tab === "seo" && (
        <>
          {text("canonicalUrl", "Canonical URL", "url", 2048, "https://")}
          {check("noIndex", "Hide from search engines (noindex)")}
          {text("socialTitle", "Social sharing title")}
          {text("socialDescription", "Social sharing description", "text", 500)}
          {text("socialImage", "Social sharing image URL", "url", 2048, "https://")}
        </>
      )}
      {tab === "publishing" && (
        <>
          {select("status", "Publication status", [
            "DRAFT",
            "ACTIVE",
            "ARCHIVED",
          ])}
          {check("isVisible", "Visible on storefront")}
          {check("isFeatured", "Featured product")}
          <p className="text-sm text-slate-500 dark:text-slate-400 md:col-span-2">
            Active products require a name, SKU, category and valid pricing.
            Drafts, archived products and hidden products are excluded from
            public catalog APIs.
          </p>
        </>
      )}
      {tab === "variants" && (
        <label className="space-y-2 text-sm font-medium md:col-span-2">
          Product options
          <textarea
            className={control + " font-mono"}
            rows={5}
            value={value.options}
            onChange={(e) => onChange({ ...value, options: e.target.value })}
          />
          <span className="block text-xs text-slate-500">
            {
              'Example: [{"name":"Size","values":["S","M","L"]},{"name":"Color","values":["Black","White"]}]. Maximum 200 combinations. Save options before adding variants.'
            }
          </span>
        </label>
      )}
    </>
  );
}
