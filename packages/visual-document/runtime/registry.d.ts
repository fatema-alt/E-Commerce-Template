export type Rule = {
    type: string;
    optional?: boolean;
    min?: number;
    max?: number;
    values?: readonly unknown[];
    fields?: Record<string, Rule>;
    nullable?: boolean;
    provider?: string;
};
export type ComponentDefinition = {
    designOnly: boolean;
    props: Record<string, Rule>;
    slots: Record<string, {
        allow?: string[];
        disallow?: string[];
    }>;
};
export declare const registry: Readonly<Record<string, ComponentDefinition>>;
export declare const styleRules: Record<string, Rule>;
export declare const bindingRules: Record<string, Rule>;
export declare const commerceRegistry: Readonly<Record<string, ComponentDefinition>>;
export declare function registryForVersion(version: number): Readonly<Record<string, ComponentDefinition>>;
