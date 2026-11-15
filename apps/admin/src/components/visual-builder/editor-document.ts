import type { Data } from "@puckeditor/core";
import {
  UUID,
  registryForVersion,
  safeUrl,
  validateVisualDocument,
  type VisualDocument,
} from "@commerce/visual-document";
import { canonicalToPuck, editorTypes, puckToCanonical } from "./puck-adapter";

export type VisualAsset = {
  id: string;
  url: string;
  mimeType?: string;
  altText?: string | null;
  caption?: string | null;
  originalFilename?: string | null;
};
export function checkedAssets(value: unknown): VisualAsset[] {
  if (!Array.isArray(value) || value.length > 1000)
    throw Error("Invalid media response");
  const seen = new Set<string>();
  return value.map((asset) => {
    if (
      !asset ||
      typeof asset.id !== "string" ||
      !UUID.test(asset.id) ||
      typeof asset.url !== "string" ||
      !safeUrl(asset.url) ||
      seen.has(asset.id.toLowerCase()) ||
      (asset.mimeType !== undefined &&
        (typeof asset.mimeType !== "string" || asset.mimeType.length > 100)) ||
      (asset.altText != null &&
        (typeof asset.altText !== "string" || asset.altText.length > 5000)) ||
      (asset.caption != null && (typeof asset.caption !== 'string' || asset.caption.length > 2000)) ||
      (asset.originalFilename != null && (typeof asset.originalFilename !== 'string' || asset.originalFilename.length > 255))
    )
      throw Error("Invalid persistent media reference");
    seen.add(asset.id.toLowerCase());
    return {
      id: asset.id,
      url: asset.url,
      mimeType: asset.mimeType,
      altText: asset.altText,
      ...(asset.caption !== undefined ? { caption: asset.caption } : {}),
      ...(asset.originalFilename !== undefined ? { originalFilename: asset.originalFilename } : {}),
    };
  });
}
export class AssetCatalog {
  private assets = new Map<string, VisualAsset>();
  private urls = new Map<string, string>();
  constructor(
    private base: string,
    assets: VisualAsset[],
  ) {
    this.add(assets);
  }
  add(assets: VisualAsset[]) {
    for (const asset of checkedAssets(assets)) this.assets.set(asset.id, asset);
  }
  url = (id: string) => {
    const asset = this.assets.get(id);
    if (!asset)
      throw Error("Referenced media is unavailable. Reload the document.");
    const url = new URL(asset.url, this.base);
    // The fragment preserves distinct asset IDs sharing the same delivery URL.
    // It never reaches storage; canonical JSON still stores only the asset UUID.
    url.hash = `cms-asset=${id}`;
    this.urls.set(url.href, id);
    return url.href;
  };
  id = (url: string) => {
    const id = this.urls.get(url);
    if (!id)
      throw Error(
        "Select a persistent CMS asset for every required media field.",
      );
    return id;
  };
  accepts = (url: string) =>
    this.urls.has(url) && new URL(url).origin === new URL(this.base).origin;
}
/** Native Puck insertion/duplication uses Type-UUID. Keep that underlying UUID
 * deterministically, without replacing live canvas IDs or changing history. */
export function canonicalEditorIds(data: Data): Data {
  const registry = registryForVersion(2);
  let count = 0;
  const visit = (nodes: Data["content"], depth = 0): Data["content"] => {
    if (!Array.isArray(nodes) || depth > 12)
      throw Error("Invalid nested editor slots");
    return nodes.map((node) => {
      if (++count > 200) throw Error("Editor document exceeds 200 nodes");
      const type = editorTypes[node.type];
      if (!type || registry[type].designOnly)
        throw Error("Unsupported production page widget");
      const id = node.props.id;
      if (typeof id !== "string") throw Error("Missing editor element ID");
      const candidate = id.startsWith(`${node.type}-`)
        ? id.slice(node.type.length + 1)
        : id;
      if (!UUID.test(candidate)) throw Error("Unsupported editor element ID");
      const props = { ...node.props, id: candidate };
      for (const slot of Object.keys(registry[type].slots))
        props[slot] = visit(props[slot], depth + 1);
      return { ...node, props };
    });
  };
  return { ...data, content: visit(data.content) };
}
export function editorData(document: unknown, assets: AssetCatalog) {
  const canonical = validateVisualDocument(document);
  const data = canonicalToPuck(canonical, assets.url, assets.accepts);
  canonicalEditorIds(data); // Reject design-only placeholders before mounting.
  return { canonical, data };
}
export function editorCanonical(
  data: Data,
  document: VisualDocument,
  assets: AssetCatalog,
) {
  return puckToCanonical(canonicalEditorIds(data), {
    title: document.title,
    registryVersion: document.registryVersion,
    seo: document.seo,
    assetIdForUrl: assets.id,
    trustedMediaUrl: assets.accepts,
  });
}
