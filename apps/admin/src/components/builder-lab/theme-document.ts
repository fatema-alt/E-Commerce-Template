import type { Data } from "@puckeditor/core";
import { validateDocument } from "./document";
import {
  placeholderAllowed,
  themeConfig,
  fixtureContexts,
  type ContextId,
} from "./theme-config";

export const themeStorageKey = "ds-mart:builder-lab:theme:v1";
export const templateTypes = {
  header: "Header",
  footer: "Footer",
  product: "Single Product",
  shop: "Shop Archive",
  category: "Category Archive",
  search: "Search Results",
  notFound: "404 Page",
  custom: "Custom Page",
} as const;
export type TemplateType = keyof typeof templateTypes;
export type Condition = {
  scope:
    | "entire"
    | "custom"
    | "shop"
    | "product"
    | "category"
    | "search"
    | "404"
    | "selected-product"
    | "selected-category";
  target: string;
};
export type ThemeTemplate = {
  id: string;
  name: string;
  type: TemplateType;
  status: "draft";
  context: ContextId;
  conditions: Condition[];
  document: Data;
};
export type ThemeWorkspace = {
  format: "ds-mart-theme-lab";
  version: 1;
  templates: ThemeTemplate[];
};
export const emptyTheme: ThemeWorkspace = {
  format: "ds-mart-theme-lab",
  version: 1,
  templates: [],
};
export const defaultContexts: Record<TemplateType, ContextId> = {
  header: "home",
  footer: "home",
  product: "product",
  shop: "shop",
  category: "category",
  search: "search",
  notFound: "notFound",
  custom: "custom",
};
export const conditionOptions: Record<
  TemplateType,
  { label: string; value: Condition }[]
> = {
  header: [
    { label: "Entire Website", value: { scope: "entire", target: "" } },
    { label: "Custom Pages only", value: { scope: "custom", target: "" } },
    { label: "Shop pages only", value: { scope: "shop", target: "" } },
  ],
  footer: [
    { label: "Entire Website", value: { scope: "entire", target: "" } },
    { label: "Product pages only", value: { scope: "product", target: "" } },
    { label: "Custom Pages only", value: { scope: "custom", target: "" } },
  ],
  product: [
    { label: "All Products", value: { scope: "product", target: "" } },
    {
      label: "Selected Product: Linen shirt (fixture)",
      value: { scope: "selected-product", target: "linen-shirt" },
    },
    {
      label: "Selected Product: Canvas bag (fixture)",
      value: { scope: "selected-product", target: "canvas-bag" },
    },
  ],
  shop: [{ label: "Shop archive only", value: { scope: "shop", target: "" } }],
  category: [
    { label: "All Categories", value: { scope: "category", target: "" } },
    {
      label: "Selected Category: Clothing (fixture)",
      value: { scope: "selected-category", target: "clothing" },
    },
    {
      label: "Selected Category: Accessories (fixture)",
      value: { scope: "selected-category", target: "accessories" },
    },
  ],
  search: [
    { label: "Search Results only", value: { scope: "search", target: "" } },
  ],
  notFound: [
    { label: "Not Found page only", value: { scope: "404", target: "" } },
  ],
  custom: [
    { label: "Custom Pages only", value: { scope: "custom", target: "" } },
  ],
};
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
function exact(
  v: unknown,
  keys: string[],
): asserts v is Record<string, unknown> {
  if (
    !object(v) ||
    Object.keys(v).length !== keys.length ||
    Object.keys(v).some((key) => !keys.includes(key))
  )
    throw new Error("Unknown or missing theme property");
}
const validId = (v: unknown): v is string =>
  typeof v === "string" && /^[\w-]{1,80}$/.test(v);
export const conditionKey = (c: Condition) => `${c.scope}:${c.target}`;
export function conditionMatches(c: Condition, context: ContextId) {
  const route = fixtureContexts[context];
  if (c.scope === "entire") return true;
  if (c.scope === "selected-product")
    return route.route === "product" && route.product === c.target;
  if (c.scope === "selected-category")
    return route.route === "category" && route.category === c.target;
  return c.scope === route.route;
}
export const conditionPriority = (c: Condition) =>
  c.scope.startsWith("selected-") ? 30 : c.scope === "entire" ? 10 : 20;
export function resolveTemplate(
  workspace: ThemeWorkspace,
  type: TemplateType,
  context: ContextId,
) {
  return workspace.templates
    .filter((t) => t.type === type)
    .map((template) => ({
      template,
      priority: Math.max(
        0,
        ...template.conditions
          .filter((c) => conditionMatches(c, context))
          .map(conditionPriority),
      ),
    }))
    .filter((t) => t.priority > 0)
    .sort(
      (a, b) =>
        b.priority - a.priority || a.template.id.localeCompare(b.template.id),
    )[0]?.template;
}
export function validateThemeWorkspace(input: unknown): ThemeWorkspace {
  exact(input, ["format", "version", "templates"]);
  if (
    input.format !== "ds-mart-theme-lab" ||
    input.version !== 1 ||
    !Array.isArray(input.templates) ||
    input.templates.length > 24
  )
    throw new Error("Unsupported theme version or template count (maximum 24)");
  const ids = new Set<string>();
  for (const t of input.templates) {
    exact(t, [
      "id",
      "name",
      "type",
      "status",
      "context",
      "conditions",
      "document",
    ]);
    if (!validId(t.id) || ids.has(t.id))
      throw new Error("Invalid or duplicate template ID");
    ids.add(t.id);
    if (
      typeof t.name !== "string" ||
      !t.name.trim() ||
      t.name.length > 80 ||
      /[\u0000-\u001f]/.test(t.name) ||
      typeof t.type !== "string" ||
      !Object.hasOwn(templateTypes, t.type) ||
      t.status !== "draft" ||
      typeof t.context !== "string" ||
      !Object.hasOwn(fixtureContexts, t.context)
    )
      throw new Error("Invalid template metadata");
    if (!Array.isArray(t.conditions) || t.conditions.length > 1)
      throw new Error(
        "Use one assignment per template, or leave it unassigned",
      );
    for (const c of t.conditions) {
      exact(c, ["scope", "target"]);
      if (
        !conditionOptions[t.type as TemplateType].some(
          (option) =>
            option.value.scope === c.scope && option.value.target === c.target,
        )
      )
        throw new Error("Invalid template condition");
    }
    const document = validateDocument(t.document, themeConfig);
    const check = (nodes: Data["content"]) =>
      nodes.forEach((node) => {
        if (!placeholderAllowed(String(t.type), node.type))
          throw new Error(
            "Placeholder is not appropriate for this template type",
          );
        for (const [key, field] of Object.entries(
          themeConfig.components[
            node.type as keyof typeof themeConfig.components
          ].fields || {},
        ))
          if (field.type === "slot") check(node.props[key] as Data["content"]);
      });
    check(document.content);
    if (JSON.stringify(t.document).length > 200000)
      throw new Error("Template document exceeds 200,000 characters");
  }
  const workspace = input as unknown as ThemeWorkspace;
  for (const type of Object.keys(templateTypes) as TemplateType[])
    for (const context of Object.keys(fixtureContexts) as ContextId[]) {
      const priorities = new Set<number>();
      for (const t of workspace.templates.filter((t) => t.type === type)) {
        const match = t.conditions.find((c) => conditionMatches(c, context));
        if (!match) continue;
        const priority = conditionPriority(match);
        if (priorities.has(priority))
          throw new Error(
            `Conflicting ${templateTypes[type]} assignment for ${fixtureContexts[context].label}`,
          );
        priorities.add(priority);
      }
    }
  if (JSON.stringify(workspace).length > 1000000)
    throw new Error("Theme workspace exceeds 1,000,000 characters");
  return workspace;
}
export function serializeThemeWorkspace(value: unknown) {
  return JSON.stringify(validateThemeWorkspace(value));
}
export function deserializeThemeWorkspace(json: string) {
  if (json.length > 1000000)
    throw new Error("Theme workspace exceeds 1,000,000 characters");
  return validateThemeWorkspace(JSON.parse(json));
}
export function regenerateDocumentIds(
  document: Data,
  nextId: () => string,
): Data {
  const copy = structuredClone(document);
  const visit = (nodes: Data["content"]) =>
    nodes.forEach((node) => {
      node.props.id = nextId();
      const fields =
        themeConfig.components[node.type as keyof typeof themeConfig.components]
          ?.fields;
      for (const [key, field] of Object.entries(fields || {}))
        if (field.type === "slot") visit(node.props[key] as Data["content"]);
    });
  visit(copy.content);
  validateDocument(copy, themeConfig);
  return copy;
}
function block(type: string, id: string, props: Record<string, unknown> = {}) {
  const config =
    themeConfig.components[type as keyof typeof themeConfig.components];
  return {
    type,
    props: { ...structuredClone(config.defaultProps), id, ...props },
  };
}
export function createTemplate(
  type: TemplateType,
  name: string,
  nextId: () => string,
): ThemeTemplate {
  const contents: Record<TemplateType, string[]> = {
    header: [
      "ThemeLogo",
      "ThemeNavigation",
      "ThemeSearch",
      "ThemeAccount",
      "ThemeCart",
    ],
    footer: ["Heading", "Paragraph"],
    product: [
      "ProductImage",
      "ProductTitle",
      "ProductPrice",
      "ProductRating",
      "ProductVariant",
      "ProductAddToCart",
      "ProductStock",
      "ProductDescription",
      "ProductRelated",
    ],
    shop: [
      "ArchiveHeading",
      "ArchiveDescription",
      "ArchiveSorting",
      "ArchiveFilters",
      "ArchiveProductGrid",
      "ArchivePagination",
    ],
    category: [
      "ArchiveHeading",
      "ArchiveDescription",
      "ArchiveProductGrid",
      "ArchivePagination",
    ],
    search: ["ArchiveHeading", "ArchiveProductGrid"],
    notFound: ["Heading", "Paragraph"],
    custom: ["Heading", "Paragraph"],
  };
  const text =
    type === "notFound" ? "404 — Page not found" : `${name} · design draft`;
  return {
    id: nextId(),
    name,
    type,
    status: "draft",
    context: defaultContexts[type],
    conditions: [],
    document: {
      root: { props: {} },
      content: [
        block("Section", nextId(), {
          content: contents[type].map((widget) =>
            block(
              widget,
              nextId(),
              widget === "Heading" || widget === "Paragraph" ? { text } : {},
            ),
          ),
        }),
      ],
    },
  };
}
export function duplicateTemplate(
  template: ThemeTemplate,
  nextId: () => string,
): ThemeTemplate {
  return {
    ...structuredClone(template),
    id: nextId(),
    name: `${template.name.slice(0, 65)} (copy)`,
    conditions: [],
    document: regenerateDocumentIds(template.document, nextId),
  };
}
export function fixturePage(context: ContextId): Data {
  const ctx = fixtureContexts[context];
  return {
    root: { props: {} },
    content: [
      block("Heading", "fixture-heading", { text: ctx.label }),
      block("Paragraph", "fixture-copy", {
        text: "Mock route context only. No live commerce data or actions.",
      }),
      ...(["product", "shop", "category", "search"].includes(ctx.route)
        ? [
            block(
              ctx.route === "product" ? "ProductTitle" : "ArchiveProductGrid",
              "fixture-commerce",
            ),
          ]
        : []),
    ],
  };
}
export function themeRegions(
  workspace: ThemeWorkspace,
  activeId: string,
  context: ContextId,
) {
  const active = workspace.templates.find((t) => t.id === activeId);
  if (!active) throw new Error("Unknown active template");
  return {
    active,
    header:
      active.type === "header"
        ? undefined
        : resolveTemplate(workspace, "header", context),
    footer:
      active.type === "footer"
        ? undefined
        : resolveTemplate(workspace, "footer", context),
    fixture:
      active.type === "header" || active.type === "footer"
        ? fixturePage(context)
        : undefined,
  };
}
export function scopedDocument(template: ThemeTemplate): Data {
  // Stable prefixes isolate IDs across independently editable documents.
  const copy = structuredClone(template.document);
  const visit = (nodes: Data["content"]) =>
    nodes.forEach((node) => {
      node.props.id = `t${template.id.length}_${template.id}_${node.props.id}`;
      const fields =
        themeConfig.components[node.type as keyof typeof themeConfig.components]
          ?.fields;
      for (const [key, field] of Object.entries(fields || {}))
        if (field.type === "slot") visit(node.props[key] as Data["content"]);
    });
  visit(copy.content);
  return copy;
}
export function composeThemeDocument(
  workspace: ThemeWorkspace,
  activeId: string,
  context: ContextId,
): ReturnType<typeof validateDocument> {
  if (!workspace.templates.some((template) => template.id === activeId))
    throw new Error("Unknown active template");
  const header = resolveTemplate(workspace, "header", context),
    footer = resolveTemplate(workspace, "footer", context);
  const route = fixtureContexts[context].route;
  const pageType: TemplateType | undefined =
    route === "404" ? "notFound" : route === "home" ? undefined : route;
  const page = pageType
    ? resolveTemplate(workspace, pageType, context)
    : undefined;
  const body = page ? scopedDocument(page) : fixturePage(context);
  return {
    root: { props: {} },
    content: [
      ...(header ? scopedDocument(header).content : []),
      ...body.content,
      ...(footer ? scopedDocument(footer).content : []),
    ],
  } as ReturnType<typeof validateDocument>;
}
export type ThemePreviewRequest = {
  workspace: ThemeWorkspace;
  activeId: string;
  context: ContextId;
};
export function validateThemePreview(value: unknown): ThemePreviewRequest {
  exact(value, ["workspace", "activeId", "context"]);
  const workspace = validateThemeWorkspace(value.workspace);
  if (
    typeof value.activeId !== "string" ||
    !workspace.templates.some((t) => t.id === value.activeId) ||
    typeof value.context !== "string" ||
    !Object.hasOwn(fixtureContexts, value.context)
  )
    throw new Error("Invalid theme preview context or active template");
  return {
    workspace,
    activeId: value.activeId,
    context: value.context as ContextId,
  };
}
export function serializeThemePreview(value: unknown) {
  return JSON.stringify({
    format: "ds-mart-theme-preview",
    version: 1,
    ...validateThemePreview(value),
  });
}
export function deserializeThemePreview(json: string) {
  if (json.length > 1001000) throw new Error("Theme preview is too large");
  const value: unknown = JSON.parse(json);
  exact(value, ["format", "version", "workspace", "activeId", "context"]);
  if (value.format !== "ds-mart-theme-preview" || value.version !== 1)
    throw new Error("Unsupported theme preview version");
  return validateThemePreview({
    workspace: value.workspace,
    activeId: value.activeId,
    context: value.context,
  });
}
