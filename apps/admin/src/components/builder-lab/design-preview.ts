import { deserializeDocument } from "./document";
import { deserializeThemePreview } from "./theme-document";
import { validateDesign, type DesignTokens } from "./design-tokens";
export type DesignPreview = {
  format: "ds-mart-design-preview";
  version: 1;
  kind: "samples" | "page" | "theme";
  tokens: DesignTokens;
  content: string;
};
export function validateDesignPreview(value: unknown): DesignPreview {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid design preview");
  const p = value as DesignPreview;
  if (
    Object.keys(p).sort().join(",") !== "content,format,kind,tokens,version" ||
    p.format !== "ds-mart-design-preview" ||
    p.version !== 1 ||
    !["samples", "page", "theme"].includes(p.kind) ||
    typeof p.content !== "string"
  )
    throw new Error("Invalid design preview envelope");
  validateDesign(p.tokens);
  if (p.kind === "samples" && p.content !== "")
    throw new Error("Samples have no document");
  if (p.kind === "page") deserializeDocument(p.content);
  if (p.kind === "theme") deserializeThemePreview(p.content);
  if (JSON.stringify(p).length > 1100000)
    throw new Error("Design preview exceeds size limit");
  return p;
}
export function deserializeDesignPreview(json: string) {
  if (json.length > 1100000)
    throw new Error("Design preview exceeds size limit");
  return validateDesignPreview(JSON.parse(json));
}
