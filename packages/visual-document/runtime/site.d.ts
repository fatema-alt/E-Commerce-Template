import type { VisualDocument } from './index.js';
import { type DesignTokens } from './design.js';
export declare const templateTypes: readonly ["header", "footer", "product", "shop", "category", "search", "notFound", "customPage"];
export type TemplateType = typeof templateTypes[number];
export type RouteType = 'home' | 'product' | 'shop' | 'category' | 'search' | 'notFound' | 'customPage';
export type SiteContext = {
    route: RouteType;
    productId?: string;
    categoryId?: string;
    pageKey?: string;
};
export type Condition = {
    scope: 'global';
} | {
    scope: 'route';
    route: RouteType;
} | {
    scope: 'product' | 'category';
    id: string;
} | {
    scope: 'page';
    key: string;
};
export type TemplateDocument = {
    format: 'ds-mart-template';
    schemaVersion: 1;
    type: TemplateType;
    name: string;
    document: VisualDocument;
};
export type SiteDesignDocument = {
    format: 'ds-mart-site-design';
    schemaVersion: 1;
    tokens: DesignTokens;
};
export type Assignment = {
    type: TemplateType;
    versionId: string;
    condition: Condition;
};
export type SiteRelease = {
    format: 'ds-mart-site-release';
    schemaVersion: 1;
    designVersionId: string | null;
    assignments: Assignment[];
};
export declare function validateSiteDesign(value: unknown): SiteDesignDocument;
export declare function validateTemplate(value: unknown): TemplateDocument;
export declare function condition(value: unknown): Condition;
export declare function priority(rule: Condition): 100 | 200 | 300;
export declare function validateSiteRelease(value: unknown): SiteRelease;
export declare function resolveAssignments(release: SiteRelease, context: SiteContext): Partial<Record<"product" | "category" | "header" | "footer" | "shop" | "search" | "notFound" | "customPage", string>>;
