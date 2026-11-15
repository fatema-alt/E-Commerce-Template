import { exact, object, validateVisualDocument } from "./validation.js";
/** No invented historical canonical migrations. Unknown versions fail closed. */
export function migrateCanonicalDocument(value) {
    return validateVisualDocument(value);
}
/** Explicit source parsing only. The Admin adapter owns editor-format conversion. */
export function readLabV1Import(value) {
    exact(value, ["format", "version", "data"]);
    if (value.format !== "ds-mart-builder-lab" || value.version !== 1)
        throw new Error("Unsupported Lab import version");
    return value.data;
}
export function preserveLegacyPage(page, validateLegacy) {
    if (!object(page) ||
        Object.hasOwn(page, "format") ||
        typeof page.title !== "string" ||
        !Array.isArray(page.sections) ||
        typeof validateLegacy !== "function")
        throw new Error("Expected legacy PAGE without a format identifier");
    validateLegacy(structuredClone(page));
    return structuredClone(page);
}
