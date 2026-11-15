import { exact, object, validateVisualDocument } from "./validation.js";
import type { VisualDocument } from "./index.js";
/** No invented historical canonical migrations. Unknown versions fail closed. */
export function migrateCanonicalDocument(value: unknown): VisualDocument {
  return validateVisualDocument(value);
}
/** Explicit source parsing only. The Admin adapter owns editor-format conversion. */
export function readLabV1Import(value: unknown): unknown {
  exact(value, ["format", "version", "data"]);
  if (value.format !== "ds-mart-builder-lab" || value.version !== 1)
    throw new Error("Unsupported Lab import version");
  return value.data;
}
export function preserveLegacyPage<T>(
  page: T,
  validateLegacy: (value: unknown) => unknown,
): T {
  if (
    !object(page) ||
    Object.hasOwn(page, "format") ||
    typeof page.title !== "string" ||
    !Array.isArray(page.sections) ||
    typeof validateLegacy !== "function"
  )
    throw new Error("Expected legacy PAGE without a format identifier");
  validateLegacy(structuredClone(page));
  return structuredClone(page);
}
