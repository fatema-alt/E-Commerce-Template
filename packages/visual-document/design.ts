export const colorNames = [
  "primary",
  "secondary",
  "accent",
  "background",
  "surface",
  "heading",
  "body",
  "muted",
  "border",
  "success",
  "warning",
  "danger",
] as const;
export const fontFamilies = {
  system: "system-ui, sans-serif",
  sans: "Arial, Helvetica, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, Consolas, monospace",
} as const;
export const typeNames = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "body",
  "small",
  "button",
  "label",
] as const;
export const breakpoints = ["desktop", "tablet", "mobile"] as const;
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
  fonts: { primary: FontKey; secondary: FontKey };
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
  responsive: { mobile: number; tablet: number };
};
const typeStyle = (size: number): TypeStyle => ({
  font: "primary",
  weight: size > 20 ? 700 : 400,
  transform: "none",
  desktop: { size, lineHeight: 150, letterSpacing: 0 },
  tablet: {
    size: Math.max(12, Math.round(size * 0.9)),
    lineHeight: 150,
    letterSpacing: 0,
  },
  mobile: {
    size: Math.max(12, Math.round(size * 0.8)),
    lineHeight: 150,
    letterSpacing: 0,
  },
});
const surface: Surface = {
  background: "surface",
  color: "body",
  border: "border",
  borderWidth: 1,
  radius: 12,
  padding: 24,
  imageRadius: 8,
  shadow: "soft",
};
const button: ButtonStyle = {
  background: "primary",
  color: "surface",
  border: "primary",
  borderWidth: 1,
  radius: 8,
  paddingX: 20,
  paddingY: 12,
  shadow: "none",
};
const layout: LayoutSize = {
  container: 1120,
  narrow: 720,
  wide: 1440,
  sectionPadding: 32,
  gap: 24,
  space1: 4,
  space2: 8,
  space3: 16,
  space4: 24,
  space5: 32,
  space6: 48,
};
export const defaultDesign: DesignTokens = {
  colors: {
    primary: "#4f46e5",
    secondary: "#0f172a",
    accent: "#f97316",
    background: "#ffffff",
    surface: "#ffffff",
    heading: "#0f172a",
    body: "#334155",
    muted: "#64748b",
    border: "#e2e8f0",
    success: "#15803d",
    warning: "#b45309",
    danger: "#dc2626",
  },
  custom: {},
  fonts: { primary: "system", secondary: "serif" },
  typography: Object.fromEntries(
    typeNames.map((name, i) => [
      name,
      typeStyle([48, 36, 28, 24, 20, 18, 16, 13, 14, 13][i]),
    ]),
  ) as Record<TypeName, TypeStyle>,
  layout: {
    desktop: { ...layout },
    tablet: {
      ...layout,
      container: 960,
      wide: 1024,
      sectionPadding: 24,
      gap: 20,
    },
    mobile: {
      ...layout,
      container: 540,
      narrow: 480,
      wide: 640,
      sectionPadding: 16,
      gap: 16,
    },
  },
  buttons: {
    primary: { ...button },
    secondary: { ...button, background: "secondary", border: "secondary" },
    outline: { ...button, background: "surface", color: "primary" },
    text: {
      ...button,
      background: "surface",
      color: "primary",
      borderWidth: 0,
      paddingX: 8,
      paddingY: 8,
    },
  },
  cards: { product: { ...surface }, content: { ...surface, shadow: "none" } },
  forms: {
    height: 44,
    radius: 8,
    border: "border",
    focus: "primary",
    focusWidth: 2,
  },
  borders: { width: 1, radius: 8, color: "border", shadow: "soft" },
  responsive: { mobile: 640, tablet: 1024 },
};
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function sameShape(value: unknown, defaults: unknown): boolean {
  if (typeof defaults === "number")
    return typeof value === "number" && Number.isFinite(value);
  if (typeof defaults === "string") return typeof value === "string";
  if (!object(value) || !object(defaults)) return false;
  const keys = Object.keys(defaults);
  return (
    keys.length === Object.keys(value).length &&
    keys.every(
      (key) =>
        Object.hasOwn(value, key) && sameShape(value[key], defaults[key]),
    )
  );
}
function range(value: number, min: number, max: number) {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new Error(
      `Design number must be an integer between ${min} and ${max}`,
    );
}
export function validateDesign(value: unknown): DesignTokens {
  if (
    !object(value) ||
    !object(value.custom) ||
    !sameShape({ ...value, custom: {} }, defaultDesign)
  )
    throw new Error("Unknown, missing or malformed design token");
  const tokens = value as unknown as DesignTokens;
  if (Object.keys(tokens.custom).length > 12)
    throw new Error("Maximum 12 custom colors");
  for (const [key, color] of Object.entries({
    ...tokens.colors,
    ...tokens.custom,
  })) {
    if (
      !/^[a-z][a-z0-9-]{0,31}$/.test(key) ||
      !/^#[a-f\d]{6}$/i.test(color) ||
      ["constructor", "prototype", "__proto__"].includes(key)
    )
      throw new Error("Use a safe token name and six-digit hex color");
  }
  if (
    Object.keys(tokens.custom).some(
      (key) =>
        colorNames.includes(key as (typeof colorNames)[number]) ||
        ["auto", "local"].includes(key),
    )
  )
    throw new Error("Custom color duplicates a built-in token");
  for (const family of Object.values(tokens.fonts))
    if (!Object.hasOwn(fontFamilies, family))
      throw new Error("Unsupported font family");
  for (const t of Object.values(tokens.typography)) {
    if (
      !["primary", "secondary"].includes(t.font) ||
      !["none", "uppercase", "lowercase", "capitalize"].includes(t.transform)
    )
      throw new Error("Invalid typography choice");
    range(t.weight, 100, 900);
    if (t.weight % 100) throw new Error("Use a supported font weight");
    for (const device of breakpoints) {
      range(t[device].size, 10, 120);
      range(t[device].lineHeight, 100, 240);
      range(t[device].letterSpacing, -2, 12);
    }
  }
  for (const l of Object.values(tokens.layout)) {
    for (const key of ["narrow", "container", "wide"] as const)
      range(l[key], 240, 1920);
    if (l.narrow > l.container || l.container > l.wide)
      throw new Error("Container widths must be narrow <= container <= wide");
    range(l.sectionPadding, 0, 120);
    range(l.gap, 0, 80);
    let previous = 0;
    for (const key of [
      "space1",
      "space2",
      "space3",
      "space4",
      "space5",
      "space6",
    ] as const) {
      range(l[key], 0, 120);
      if (l[key] < previous) throw new Error("Spacing scale must be ordered");
      previous = l[key];
    }
  }
  const colorKeys = { ...tokens.colors, ...tokens.custom };
  const ref = (key: string) => {
    if (!Object.hasOwn(colorKeys, key))
      throw new Error("Unknown color token reference");
  };
  const shadow = (key: string) => {
    if (!["none", "soft", "raised"].includes(key))
      throw new Error("Invalid shadow preset");
  };
  for (const s of [
    ...Object.values(tokens.buttons),
    ...Object.values(tokens.cards),
  ]) {
    ref(s.background);
    ref(s.color);
    ref(s.border);
    range(s.borderWidth, 0, 12);
    range(s.radius, 0, 64);
    shadow(s.shadow);
  }
  for (const s of Object.values(tokens.buttons)) {
    range(s.paddingX, 0, 80);
    range(s.paddingY, 0, 80);
  }
  for (const s of Object.values(tokens.cards)) {
    range(s.padding, 0, 120);
    range(s.imageRadius, 0, 64);
  }
  range(tokens.forms.height, 24, 88);
  range(tokens.forms.radius, 0, 64);
  range(tokens.forms.focusWidth, 1, 6);
  ref(tokens.forms.border);
  ref(tokens.forms.focus);
  range(tokens.borders.width, 0, 12);
  range(tokens.borders.radius, 0, 64);
  ref(tokens.borders.color);
  shadow(tokens.borders.shadow);
  range(tokens.responsive.mobile, 320, 800);
  range(tokens.responsive.tablet, 801, 1280);
  if (tokens.responsive.mobile >= tokens.responsive.tablet)
    throw new Error("Invalid design breakpoints");
  return tokens;
}
export function serializeDesign(value: unknown) {
  const tokens = validateDesign(value);
  const json = JSON.stringify({
    format: "ds-mart-design-system",
    version: 1,
    tokens,
  });
  if (json.length > 30000) throw new Error("Design system exceeds 30 KB");
  return json;
}
export function deserializeDesign(json: string) {
  if (json.length > 30000) throw new Error("Design system exceeds 30 KB");
  const value = JSON.parse(json);
  if (
    !object(value) ||
    Object.keys(value).sort().join(",") !== "format,tokens,version" ||
    value.format !== "ds-mart-design-system" ||
    value.version !== 1
  )
    throw new Error("Unsupported design system version");
  return validateDesign(value.tokens);
}
