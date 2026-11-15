import type { VisualDocument } from "./index.js";
export declare const LIMITS: Readonly<{
    bytes: 200000;
    nodes: 200;
    depth: 12;
    collection: 20;
    records: 400;
    text: 5000;
}>;
export declare const UUID: RegExp;
export declare function object(v: unknown): v is Record<string, unknown>;
export declare function exact(v: unknown, keys: string[], required?: string[]): asserts v is Record<string, unknown>;
export declare function safeUrl(v: string): boolean;
export type RichText = {
    runs: {
        text: string;
        marks: ("bold" | "italic" | "code")[];
    }[];
};
export declare function richTextFromMarkup(text: string): RichText;
export declare function richTextToMarkup(value: RichText): string;
export declare function assertJsonDocument(v: unknown, maximumBytes?: number): void;
export declare function validateVisualDocument(value: unknown): VisualDocument;
export declare function serializeVisualDocument(v: unknown): string;
export declare function deserializeVisualDocument(json: string): VisualDocument;
export declare function isVisualContent(v: unknown): boolean;
export declare function assertSameDocumentFormat(previous: unknown, incoming: unknown): void;
