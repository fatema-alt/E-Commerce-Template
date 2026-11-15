import { cache } from "react";
import { UUID } from "@commerce/visual-document";
import { resolveApiBaseUrl, product, type Product, type Category } from "./storefront";

/** Public DTOs only. Failure is never interpreted as an empty catalog. */
export const visualCatalogRead = cache(async (path: string): Promise<unknown> => {
  const response = await fetch(`${resolveApiBaseUrl()}${path}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw Error("Catalog is temporarily unavailable");
  return response.json();
});
export async function visualProducts(query: URLSearchParams): Promise<Product[]> {
  const result = await visualCatalogRead(`/storefront/products?${query}`) as { items?: unknown[] };
  if (!result || !Array.isArray(result.items) || result.items.length > 24) throw Error("Invalid public catalog response");
  return result.items.map((item) => { const parsed = product(item); if (!parsed) throw Error("Invalid public product"); return parsed; });
}
export async function visualSelectedProducts(ids: string[]) {
  if (ids.length > 20 || ids.some((id) => !UUID.test(id))) throw Error("Invalid visual product selection");
  if (!ids.length) return [];
  return visualProducts(new URLSearchParams({ source: "selected", ids: [...new Set(ids)].sort().join(","), pageSize: "20" }));
}
export async function visualCategories(): Promise<Category[]> {
  const result = await visualCatalogRead('/storefront/categories');
  if (!Array.isArray(result) || result.length > 10000) throw Error("Invalid category response");
  return result.map((item) => {
    if (!item || !UUID.test(item.id) || typeof item.name !== 'string' || typeof item.slug !== 'string') throw Error("Invalid public category");
    return { id: item.id, name: item.name, slug: item.slug };
  });
}
