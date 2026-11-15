import type { VisualDocument } from "./index.js";
/** No invented historical canonical migrations. Unknown versions fail closed. */
export declare function migrateCanonicalDocument(value: unknown): VisualDocument;
/** Explicit source parsing only. The Admin adapter owns editor-format conversion. */
export declare function readLabV1Import(value: unknown): unknown;
export declare function preserveLegacyPage<T>(page: T, validateLegacy: (value: unknown) => unknown): T;
