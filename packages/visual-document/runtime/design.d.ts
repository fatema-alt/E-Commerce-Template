export declare const colorNames: readonly ["primary", "secondary", "accent", "background", "surface", "heading", "body", "muted", "border", "success", "warning", "danger"];
export declare const fontFamilies: {
    readonly system: "system-ui, sans-serif";
    readonly sans: "Arial, Helvetica, sans-serif";
    readonly serif: "Georgia, 'Times New Roman', serif";
    readonly mono: "ui-monospace, Consolas, monospace";
};
export declare const typeNames: readonly ["h1", "h2", "h3", "h4", "h5", "h6", "body", "small", "button", "label"];
export declare const breakpoints: readonly ["desktop", "tablet", "mobile"];
export type Device = (typeof breakpoints)[number];
export type TypeName = (typeof typeNames)[number];
export type FontKey = keyof typeof fontFamilies;
export type TypeStyle = {
    font: "primary" | "secondary";
    weight: number;
    transform: "none" | "uppercase" | "lowercase" | "capitalize";
    desktop: TypeSize;
    tablet: TypeSize;
    mobile: TypeSize;
};
export type TypeSize = {
    size: number;
    lineHeight: number;
    letterSpacing: number;
};
export type LayoutSize = {
    container: number;
    narrow: number;
    wide: number;
    sectionPadding: number;
    gap: number;
    space1: number;
    space2: number;
    space3: number;
    space4: number;
    space5: number;
    space6: number;
};
export type Surface = {
    background: string;
    color: string;
    border: string;
    borderWidth: number;
    radius: number;
    padding: number;
    imageRadius: number;
    shadow: "none" | "soft" | "raised";
};
export type ButtonStyle = Omit<Surface, "padding" | "imageRadius"> & {
    paddingX: number;
    paddingY: number;
};
export type DesignTokens = {
    colors: Record<(typeof colorNames)[number], string>;
    custom: Record<string, string>;
    fonts: {
        primary: FontKey;
        secondary: FontKey;
    };
    typography: Record<TypeName, TypeStyle>;
    layout: Record<Device, LayoutSize>;
    buttons: Record<"primary" | "secondary" | "outline" | "text", ButtonStyle>;
    cards: Record<"product" | "content", Surface>;
    forms: {
        height: number;
        radius: number;
        border: string;
        focus: string;
        focusWidth: number;
    };
    borders: {
        width: number;
        radius: number;
        color: string;
        shadow: "none" | "soft" | "raised";
    };
    responsive: {
        mobile: number;
        tablet: number;
    };
};
export declare const defaultDesign: DesignTokens;
export declare function validateDesign(value: unknown): DesignTokens;
export declare function serializeDesign(value: unknown): string;
export declare function deserializeDesign(json: string): DesignTokens;
