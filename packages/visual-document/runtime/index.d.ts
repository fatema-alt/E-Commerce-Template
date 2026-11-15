export * from "./registry.js";
export * from "./validation.js";
export * from "./migrations.js";
export type VisualNode = {
    id: string;
    type: string;
    props: Record<string, unknown>;
    styles: {
        source: "local" | "global" | "inherit";
        values: Record<string, unknown>;
        bindings: Record<string, unknown>;
    };
    slots: Record<string, VisualNode[]>;
};
export type VisualDocument = {
    format: "ds-mart-page";
    schemaVersion: 2;
    registryVersion: 1 | 2;
    title: string;
    seo?: {
        title?: string;
        description?: string;
        canonicalUrl?: string;
        noIndex?: boolean;
    };
    design: {
        source: "site";
    };
    tree: VisualNode[];
};
