import type { ReactNode } from "react";
import {
  defaultDesign,
  fontFamilies,
  shadows,
  deserializeDesign,
  type DesignTokens,
  type DesignBindings,
  type Device,
  type TypeName,
  type TypeStyle,
} from "./design-tokens";
export function metadataDesign(
  metadata?: Record<string, unknown>,
): DesignTokens {
  // Encode metadata so Puck cannot mistake a card's `content` key for a slot.
  if (!metadata?.designSystem) return defaultDesign;
  try {
    return typeof metadata.designSystem === "string"
      ? deserializeDesign(metadata.designSystem)
      : defaultDesign;
  } catch {
    return defaultDesign;
  }
}
function declarations(values: Record<string, string | number | undefined>) {
  return Object.entries(values)
    .filter(([, v]) => v !== undefined)
    .map(([key, v]) => `${key}:${v}!important`)
    .join(";");
}
function typeValues(t: TypeStyle, device: Device, tokens: DesignTokens) {
  return {
    "font-family": fontFamilies[tokens.fonts[t.font]],
    "font-size": `${t[device].size}px`,
    "font-weight": t.weight,
    "line-height": `${t[device].lineHeight}%`,
    "letter-spacing": `${t[device].letterSpacing}px`,
    "text-transform": t.transform,
  };
}
const layoutTypes = [
  "Section",
  "Container",
  "Columns",
  "Grid",
  "AdvancedContainer",
  "ResponsiveGrid",
  "FlexLayout",
];
export function designElementCss(
  type: string,
  props: Record<string, unknown>,
  tokens: DesignTokens,
) {
  const p = props as DesignBindings & { id?: string; level?: string };
  if (
    !p.designMode ||
    p.designMode === "local" ||
    !p.id ||
    !/^[\w-]{1,230}$/.test(p.id)
  )
    return "";
  const selector = `.lab-design-scope [data-lab-id="${p.id}"]`;
  const colors = { ...tokens.colors, ...tokens.custom };
  const color = (key: string, fallback: string) =>
    colors[key as keyof typeof colors] ??
    colors[fallback as keyof typeof colors];
  const inherited = p.designMode === "inherit";
  const heading = type === "Heading";
  const typeName: TypeName = (
    p.designTypography &&
    p.designTypography !== "auto" &&
    p.designTypography !== "local" &&
    p.designTypography !== "inherit"
      ? p.designTypography
      : heading
        ? (p.level ?? "h2")
        : type === "Button"
          ? "button"
          : "body"
  ) as TypeName;
  const typography = tokens.typography[typeName] ?? tokens.typography.body;
  const variants = ["primary", "secondary", "outline", "text"];
  const buttonVariant = variants.includes(p.designVariant ?? "")
    ? p.designVariant
    : ["Button", "CallToAction", "PricingCard", "FeatureCard"].includes(type) &&
        (!p.designVariant ||
          ["auto", "product", "content"].includes(p.designVariant))
      ? "primary"
      : null;
  const cardVariant = ["product", "content"].includes(p.designVariant ?? "")
    ? p.designVariant
    : [
          "FeatureCard",
          "Testimonial",
          "PricingCard",
          "ProductRelated",
          "ArchiveProductCard",
        ].includes(type) &&
        (!p.designVariant || p.designVariant === "auto")
      ? "content"
      : null;
  let css = "";
  for (const device of ["desktop", "tablet", "mobile"] as Device[]) {
    const values: Record<string, string | number | undefined> = {};
    const layout = tokens.layout[device];
    if (p.designColor !== "local")
      values.color =
        p.designColor && p.designColor !== "auto"
          ? color(p.designColor, "body")
          : inherited
            ? "inherit"
            : color(heading ? "heading" : "body", "body");
    if (p.designBackground !== "local")
      values.background =
        p.designBackground && p.designBackground !== "auto"
          ? color(p.designBackground, "surface")
          : inherited
            ? "transparent"
            : tokens.colors.surface;
    if (p.designTypography !== "local") {
      if (
        (inherited && (!p.designTypography || p.designTypography === "auto")) ||
        p.designTypography === "inherit"
      )
        Object.assign(values, {
          "font-family": "inherit",
          "font-size": "inherit",
          "font-weight": "inherit",
          "line-height": "inherit",
          "letter-spacing": "inherit",
          "text-transform": "inherit",
        });
      else
        Object.assign(values, {
          "font-family": fontFamilies[tokens.fonts[typography.font]],
          "font-size": `${typography[device].size}px`,
          "font-weight": typography.weight,
          "line-height": `${typography[device].lineHeight}%`,
          "letter-spacing": `${typography[device].letterSpacing}px`,
          "text-transform": typography.transform,
        });
    }
    if (p.designSpacing !== "local" && !inherited) {
      values.padding = `${p.designSpacing?.startsWith("space") ? layout[p.designSpacing as keyof typeof layout] : type === "Section" ? layout.sectionPadding : layout.space3}px`;
      values.gap = `${layout.gap}px`;
      if (
        ["Container", "AdvancedContainer"].includes(type) &&
        (!p.designWidth || p.designWidth === "auto")
      ) {
        values["max-width"] = `${layout.container}px`;
        values.width = "100%";
      }
    }
    if (p.designWidth && !["auto", "local"].includes(p.designWidth)) {
      values["max-width"] =
        `${layout[p.designWidth as "container" | "narrow" | "wide"]}px`;
      values.width = "100%";
    }
    if (p.designBorder === "global") {
      values.border = `${tokens.borders.width}px solid ${color(tokens.borders.color, "border")}`;
      values["border-radius"] = `${tokens.borders.radius}px`;
      values["box-shadow"] = shadows[tokens.borders.shadow];
    }
    let extra = "";
    // Only leaf widgets receive descendant rules; slot children retain their own
    // independent local/global/inherited choices.
    if (!layoutTypes.includes(type)) {
      for (const tag of [
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "p",
        "small",
        "figcaption",
        "blockquote",
        ".lab-rich-text",
        ".lab-counter",
        ".lab-price",
        "[role=tabpanel]",
        "button",
        "summary",
      ]) {
        const childType: TypeName = /^h[1-6]$/.test(tag)
          ? (tag as TypeName)
          : [".lab-counter", ".lab-price"].includes(tag)
            ? "h2"
            : tag === "button"
              ? "button"
              : ["small", "figcaption"].includes(tag)
                ? "small"
                : "body";
        const child: Record<string, string | number> = {};
        if (p.designTypography !== "local") {
          const inheritType =
            p.designTypography === "inherit" ||
            (inherited &&
              (!p.designTypography || p.designTypography === "auto"));
          Object.assign(
            child,
            inheritType
              ? {
                  "font-family": "inherit",
                  "font-size": "inherit",
                  "font-weight": "inherit",
                  "line-height": "inherit",
                  "letter-spacing": "inherit",
                  "text-transform": "inherit",
                }
              : typeValues(
                  p.designTypography && p.designTypography !== "auto"
                    ? typography
                    : tokens.typography[childType],
                  device,
                  tokens,
                ),
          );
        }
        if (
          p.designColor !== "local" &&
          (tag !== "button" ||
            inherited ||
            (p.designColor && p.designColor !== "auto"))
        )
          child.color =
            inherited || (p.designColor && p.designColor !== "auto")
              ? "inherit"
              : color(
                  childType.startsWith("h")
                    ? "heading"
                    : childType === "small"
                      ? "muted"
                      : "body",
                  "body",
                );
        extra += `${selector} ${tag}{${declarations(child)}}`;
      }
    }
    if (cardVariant && !inherited) {
      const card = tokens.cards[cardVariant as keyof typeof tokens.cards];
      if (!p.designBackground || p.designBackground === "auto")
        values.background = color(card.background, "surface");
      if (!p.designColor || p.designColor === "auto")
        values.color = color(card.color, "body");
      if (p.designSpacing !== "local" && !p.designSpacing?.startsWith("space"))
        values.padding = `${card.padding}px`;
      if (!p.designBorder || p.designBorder === "auto")
        Object.assign(values, {
          border: `${card.borderWidth}px solid ${color(card.border, "border")}`,
          "border-radius": `${card.radius}px`,
          "box-shadow": shadows[card.shadow],
        });
      if (!layoutTypes.includes(type))
        extra += `${selector} img{border-radius:${card.imageRadius}px!important}`;
    }
    if (buttonVariant && !inherited) {
      const b = tokens.buttons[buttonVariant as keyof typeof tokens.buttons];
      const buttonValues: Record<string, string | number> = {};
      if (p.designBackground !== "local")
        buttonValues.background = color(
          p.designBackground && p.designBackground !== "auto"
            ? p.designBackground
            : b.background,
          "primary",
        );
      if (p.designColor !== "local")
        buttonValues.color = color(
          p.designColor && p.designColor !== "auto" ? p.designColor : b.color,
          "surface",
        );
      if (p.designSpacing !== "local")
        buttonValues.padding = p.designSpacing?.startsWith("space")
          ? `${layout[p.designSpacing as keyof typeof layout]}px`
          : `${b.paddingY}px ${b.paddingX}px`;
      if (!p.designBorder || p.designBorder === "auto")
        Object.assign(buttonValues, {
          border: `${b.borderWidth}px solid ${color(b.border, "border")}`,
          "border-radius": `${b.radius}px`,
          "box-shadow": shadows[b.shadow],
        });
      if (p.designBorder === "global")
        Object.assign(buttonValues, {
          border: `${tokens.borders.width}px solid ${color(tokens.borders.color, "border")}`,
          "border-radius": `${tokens.borders.radius}px`,
          "box-shadow": shadows[tokens.borders.shadow],
        });
      if (p.designTypography !== "local")
        Object.assign(
          buttonValues,
          p.designTypography === "inherit"
            ? Object.fromEntries(
                [
                  "font-family",
                  "font-size",
                  "font-weight",
                  "line-height",
                  "letter-spacing",
                  "text-transform",
                ].map((key) => [key, "inherit"]),
              )
            : typeValues(
                p.designTypography && p.designTypography !== "auto"
                  ? typography
                  : tokens.typography.button,
                device,
                tokens,
              ),
        );
      if (["CallToAction", "PricingCard", "FeatureCard"].includes(type))
        extra += `${selector} a{${declarations(buttonValues)}}`;
      else Object.assign(values, buttonValues);
    }
    if (p.designVariant === "input") {
      extra += `${selector}:focus,${selector}:focus-within{outline:${tokens.forms.focusWidth}px solid ${color(tokens.forms.focus, "primary")}!important;outline-offset:2px}`;
      values["min-height"] = `${tokens.forms.height}px`;
      if (!p.designBorder || p.designBorder === "auto")
        Object.assign(values, {
          border: `1px solid ${color(tokens.forms.border, "border")}`,
          "border-radius": `${tokens.forms.radius}px`,
        });
    }
    const rule = `${selector}{${declarations(values)}}${extra}`;
    css +=
      device === "desktop"
        ? rule
        : `@media(max-width:${device === "tablet" ? tokens.responsive.tablet : tokens.responsive.mobile}px){${rule}}`;
  }
  return css;
}
export function designScopeCss(tokens: DesignTokens) {
  const colors = { ...tokens.colors, ...tokens.custom };
  const ref = (key: string) =>
    colors[key as keyof typeof colors] ?? tokens.colors.border;
  const label = tokens.typography.label;
  return (
    `.lab-design-scope{--ds-background:${tokens.colors.background};font-family:${fontFamilies[tokens.fonts.primary]}}.lab-design-scope[data-design-active="true"]>.lab-document{background:var(--ds-background)}.lab-design-scope .ds-input{box-sizing:border-box;min-height:${tokens.forms.height}px;border:1px solid ${ref(tokens.forms.border)}!important;border-radius:${tokens.forms.radius}px!important;background:${tokens.colors.surface}!important;color:${tokens.colors.body}!important;padding:8px 12px}.lab-design-scope .ds-input:focus{outline:${tokens.forms.focusWidth}px solid ${ref(tokens.forms.focus)}!important;outline-offset:2px}.lab-design-scope .ds-label{font-family:${fontFamilies[tokens.fonts[label.font]]};font-size:${label.desktop.size}px;font-weight:${label.weight};line-height:${label.desktop.lineHeight}%;letter-spacing:${label.desktop.letterSpacing}px;text-transform:${label.transform}}` +
    `@media(max-width:${tokens.responsive.tablet}px){.lab-design-scope .ds-label{font-size:${label.tablet.size}px;line-height:${label.tablet.lineHeight}%;letter-spacing:${label.tablet.letterSpacing}px}}@media(max-width:${tokens.responsive.mobile}px){.lab-design-scope .ds-label{font-size:${label.mobile.size}px;line-height:${label.mobile.lineHeight}%;letter-spacing:${label.mobile.letterSpacing}px}}`
  );
}
type RenderProps = Record<string, unknown> & {
  puck?: { metadata?: Record<string, unknown> };
  children?: ReactNode;
};
type RuntimeConfig = {
  components: Record<string, { render: (props: RenderProps) => ReactNode }>;
  root?: { render?: (props: RenderProps) => ReactNode };
};
const decorated = new WeakSet<object>();
// Trusted registry adapter preserves every component's schema and original presentation.
// Puck supplies the same plain props/metadata contract to all registered renderers.
export function withDesignSystem<T>(config: T): T {
  const registry = config as unknown as RuntimeConfig;
  const components = Object.fromEntries(
    Object.entries(registry.components).map(([type, component]) => {
      if (decorated.has(component.render)) return [type, component];
      const render = (props: RenderProps) => (
        <>
          <style>
            {designElementCss(
              type,
              props,
              metadataDesign(props.puck?.metadata),
            )}
          </style>
          {component.render(props)}
        </>
      );
      decorated.add(render);
      return [type, { ...component, render }];
    }),
  );
  const original = registry.root?.render;
  const render = (props: RenderProps) => {
    const tokens = metadataDesign(props.puck?.metadata);
    return (
      <div
        className="lab-design-scope"
        data-design-active={!!props.puck?.metadata?.designSystem}
      >
        <style>{designScopeCss(tokens)}</style>
        {original ? original(props) : props.children}
      </div>
    );
  };
  return {
    ...registry,
    components,
    root: { ...registry.root, render },
  } as unknown as T;
}
