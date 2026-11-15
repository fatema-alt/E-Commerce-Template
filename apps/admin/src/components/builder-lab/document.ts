import type { Data, Field } from "@puckeditor/core";
import { labConfig, safeLabUrl, type LabProps } from "./config";

import { embedUrl, safeVideoUrl } from "./foundation";
import { designFields, validateBindings } from "./design-tokens";

export const storageKey = "ds-mart:builder-lab:v1";
export function validateDocument(
  value: unknown,
  config: typeof labConfig = labConfig,
): Data<LabProps> {
  const object = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  if (
    !object(value) ||
    Object.keys(value).some((k) => !["root", "content", "zones"].includes(k)) ||
    !object(value.root) ||
    !object(value.root.props) ||
    Object.keys(value.root.props).some((k) => k !== "id") ||
    (value.root.props.id !== undefined && value.root.props.id !== "root") ||
    !Array.isArray(value.content)
  )
    throw new Error("Invalid lab document");
  // Puck normalizes slot-only data with an empty legacy zones object. Accept
  // that envelope while rejecting legacy DropZone content in this slot spike.
  if (
    value.zones !== undefined &&
    (!object(value.zones) || Object.keys(value.zones).length)
  )
    throw new Error("Legacy zones are not supported");
  const ids = new Set<string>();
  let records = 0;
  function validateFields(
    fields: Record<string, Field>,
    props: Record<string, unknown>,
    component: string,
  ) {
    validateBindings(props);
    for (const key of Object.keys(props))
      if (!Object.hasOwn(fields, key))
        throw new Error("Unknown element property");
    for (const [key, field] of Object.entries(fields)) {
      const v = props[key];
      if (
        v === undefined &&
        (["alignment", "borderWidth", "shadow", "visibility"].includes(key) ||
          Object.hasOwn(designFields, key) ||
          (["YouTubeEmbed", "VimeoEmbed"].includes(component) &&
            key === "poster") ||
          (component === "ThemeLogo" && ["logoSrc", "logoAlt"].includes(key)) ||
          (key === "caption" && ["Image", "Video"].includes(component)) ||
          (key === "avatarAlt" &&
            ["Testimonial", "TestimonialGrid"].includes(component)))
      )
        continue;
      if (field.type === "slot") continue; // Components and IDs are visited separately below.
      if (field.type === "array") {
        if (
          !Array.isArray(v) ||
          v.length > (field.max ?? 20) ||
          v.length < (field.min ?? 0)
        )
          throw new Error("Invalid collection");
        for (const item of v) {
          if (!object(item) || ++records > 400)
            throw new Error("Invalid or oversized collection");
          validateFields(field.arrayFields, item, component);
        }
      } else if (field.type === "number") {
        if (
          typeof v !== "number" ||
          !Number.isInteger(v) ||
          v < (field.min ?? 0) ||
          v > (field.max ?? 1600)
        )
          throw new Error("Invalid numeric property");
      } else {
        if (typeof v !== "string" || v.length > 5000)
          throw new Error("Invalid text property");
        if (
          field.type === "select" &&
          !field.options.some(
            (option: { value: unknown }) => option.value === v,
          )
        )
          throw new Error("Invalid selection");
        if (
          ["background", "color", "highlightColor"].includes(key) &&
          !/^#[a-f\d]{6}$/i.test(v)
        )
          throw new Error("Use a six-digit hex color");
        if (
          ["src", "href", "poster", "avatar", "logoSrc"].includes(key) &&
          !(v === "" && ["poster", "avatar", "logoSrc"].includes(key)) &&
          !safeLabUrl(v)
        )
          throw new Error("Unsafe URL");
        if (component === "Video" && key === "src" && !safeVideoUrl(v))
          throw new Error("Unsupported video URL");
        if (
          key === "url" &&
          ["YouTubeEmbed", "VimeoEmbed"].includes(component) &&
          !embedUrl(v, component === "YouTubeEmbed" ? "youtube" : "vimeo")
        )
          throw new Error("Unsupported embed URL");
      }
    }
  }
  function visit(nodes: unknown[], depth: number) {
    if (depth > 12) throw new Error("Maximum nesting depth is 12");
    for (const node of nodes) {
      if (
        !object(node) ||
        Object.keys(node).some((k) => !["type", "props"].includes(k)) ||
        typeof node.type !== "string" ||
        !Object.hasOwn(config.components, node.type) ||
        !object(node.props)
      )
        throw new Error("Unsupported lab element");
      const { id, ...props } = node.props;
      if (
        typeof id !== "string" ||
        id === "root" ||
        !/^[\w-]{1,100}$/.test(id) ||
        ids.has(id) ||
        ids.size >= 200
      )
        throw new Error("Invalid or duplicate element ID");
      ids.add(id);
      const fields =
        config.components[node.type as keyof typeof config.components].fields!;
      validateFields(
        fields as unknown as Record<string, Field>,
        props,
        node.type,
      );
      for (const [key, field] of Object.entries(fields))
        if (field.type === "slot") {
          const children = props[key];
          if (!Array.isArray(children)) throw new Error("Invalid slot");
          if (
            children.some(
              (child) =>
                !object(child) ||
                (field.allow && !field.allow.includes(String(child.type))) ||
                field.disallow?.includes(String(child.type)),
            )
          )
            throw new Error("Invalid nested component");
          visit(children, depth + 1);
        }
    }
  }
  visit(value.content, 0);
  return value as Data<LabProps>;
}
export function serializeDocument(data: unknown) {
  const json = JSON.stringify({
    format: "ds-mart-builder-lab",
    version: 1,
    data: validateDocument(data),
  });
  if (json.length > 200000)
    throw new Error("Lab documents must be smaller than 200 KB");
  return json;
}
export function deserializeDocument(json: string): Data<LabProps> {
  if (json.length > 200000)
    throw new Error("Lab documents must be smaller than 200 KB");
  const envelope = JSON.parse(json);
  if (envelope?.format !== "ds-mart-builder-lab" || envelope.version !== 1)
    throw new Error("Unsupported lab document version");
  return validateDocument(envelope.data);
}
function block(
  type: keyof typeof labConfig.components,
  id: string,
  props = {},
) {
  return {
    type,
    props: { ...labConfig.components[type].defaultProps, id, ...props },
  };
}
export const initialDocument = validateDocument({
  root: { props: {} },
  content: [
    block("Section", "section-demo", {
      background: "#eef2ff",
      content: [
        block("Container", "container-demo", {
          background: "#eef2ff",
          content: [
            block("Columns", "columns-demo", {
              background: "#eef2ff",
              left: [
                block("Heading", "heading-demo", {
                  text: "Your storefront. Your canvas.",
                  background: "#eef2ff",
                }),
                block("Paragraph", "paragraph-demo", { background: "#eef2ff" }),
                block("Button", "button-demo"),
              ],
              right: [block("Image", "image-demo", { background: "#eef2ff" })],
            }),
          ],
        }),
      ],
    }),
  ],
});
