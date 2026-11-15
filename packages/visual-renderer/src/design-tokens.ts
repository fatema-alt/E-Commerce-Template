import type { Field } from "@puckeditor/core";
import { typeNames } from "@commerce/visual-document/design";
export * from "@commerce/visual-document/design";
export const designStorageKey = "ds-mart:builder-lab:design:v1";
export type DesignBindings = {
  designMode?: "local" | "global" | "inherit";
  designColor?: string;
  designBackground?: string;
  designTypography?: string;
  designSpacing?: string;
  designWidth?: "auto" | "local" | "container" | "narrow" | "wide";
  designVariant?: string;
  designBorder?: "auto" | "local" | "global";
};
const select = (label: string, values: string[]): Field => ({
  type: "select",
  label,
  options: values.map((value) => ({ label: value, value })),
});
export const designFields: Record<keyof DesignBindings, Field> = {
  designMode: select("Style source: local / global / inherited", [
    "local",
    "global",
    "inherit",
  ]),
  designColor: {
    type: "text",
    label: "Color: auto, local, or color token name",
  },
  designBackground: {
    type: "text",
    label: "Background: auto, local, or color token name",
  },
  designTypography: select("Typography source", [
    "auto",
    "local",
    "inherit",
    ...typeNames,
  ]),
  designSpacing: select("Spacing source", [
    "global",
    "local",
    "space1",
    "space2",
    "space3",
    "space4",
    "space5",
    "space6",
  ]),
  designVariant: select("Component token style", [
    "auto",
    "primary",
    "secondary",
    "outline",
    "text",
    "product",
    "content",
    "input",
  ]),
  designBorder: select("Border / shadow source", ["auto", "local", "global"]),
  designWidth: select("Container width token", [
    "auto",
    "local",
    "container",
    "narrow",
    "wide",
  ]),
};
export function validateBindings(props: Record<string, unknown>) {
  for (const key of ["designColor", "designBackground"]) {
    const value = props[key];
    if (
      value !== undefined &&
      (typeof value !== "string" ||
        !/^(auto|local|[a-z][a-z0-9-]{0,31})$/.test(value) ||
        ["constructor", "prototype", "__proto__"].includes(value))
    )
      throw new Error("Invalid color token binding");
  }
}
export const shadows = {
  none: "none",
  soft: "0 4px 14px #0f172a14",
  raised: "0 12px 32px #0f172a26",
};
