/* eslint-disable @next/next/no-img-element -- Isolated editor accepts validated local/HTTPS image URLs without Next image host configuration. */
import type { Config, Slot } from "@puckeditor/core";
import type { CSSProperties } from "react";
import { withDesignSystem } from "./design-rendering";

import {
  common,
  alignment,
  base,
  style,
  safeLabUrl,
  safePresentationMediaUrl,
  type Common,
} from "./foundation";
import {
  extendedComponents,
  extendedCss,
  type ExtendedProps,
} from "./elements";
export { safeLabUrl } from "./foundation";
export type LabProps = BaseLabProps & ExtendedProps;
type BaseLabProps = {
  Section: Common & { content: Slot };
  Container: Common & { content: Slot; maxWidth: number };
  Columns: Common & { left: Slot; right: Slot; gap: number };
  Grid: Common & { content: Slot; columns: number; gap: number };
  Heading: Common & { text: string; size: number; level: "h1" | "h2" | "h3" };
  Paragraph: Common & { text: string; size: number };
  Image: Common & { src: string; alt: string; width: number; caption?: string };
  Button: Common & { text: string; href: string };
  Divider: Common & { thickness: number };
  Spacer: Common & { height: number };
};
export const canvasCss = `${extendedCss}

.lab-document{font:16px/1.6 system-ui,sans-serif;color:#0f172a;background:white;min-height:max(600px,100vh)}
.lab-document *{box-sizing:border-box}.lab-document h1,.lab-document h2,.lab-document h3,.lab-document p{margin:0;line-height:1.3;white-space:pre-wrap}
.lab-document img{display:block;max-width:100%;height:auto}.lab-document a{display:inline-block;text-decoration:none}
.lab-columns,.lab-grid{display:grid;grid-template-columns:repeat(var(--lab-columns,2),minmax(0,1fr))}
.lab-columns>* ,.lab-grid>*{min-width:0}
@media(max-width:640px){.lab-columns,.lab-grid{grid-template-columns:minmax(0,1fr)!important}}
@media(max-width:640px){.lab-document [data-lab-visibility="desktop"]{display:none!important}}
@media(min-width:641px){.lab-document [data-lab-visibility="mobile"]{display:none!important}}
`;
export const labConfig: Config<LabProps> = withDesignSystem<Config<LabProps>>({
  root: {
    fields: {},
    render: ({ children }) => (
      <div className="lab-document">
        <style>{canvasCss}</style>
        {children}
      </div>
    ),
  },
  categories: {
    layout: {
      title: "Layout",
      components: [
        "Section",
        "Container",
        "Columns",
        "Grid",
        "AdvancedContainer",
        "ResponsiveGrid",
        "FlexLayout",
      ],
    },
    basic: {
      title: "Basic Widgets",
      components: [
        "Heading",
        "Paragraph",
        "Image",
        "Button",
        "Divider",
        "Spacer",
      ],
    },
    text: {
      title: "Text",
      components: [
        "RichText",
        "HighlightText",
        "Blockquote",
        "IconList",
        "NumberedList",
      ],
    },
    media: {
      title: "Media",
      components: [
        "Video",
        "YouTubeEmbed",
        "VimeoEmbed",
        "ImageGallery",
        "ImageCaption",
      ],
    },
    interactive: {
      title: "Interactive",
      components: ["Accordion", "Tabs", "IconBox", "Counter", "Badge"],
    },
    marketing: {
      title: "Marketing",
      components: [
        "FeatureCard",
        "Testimonial",
        "TestimonialGrid",
        "CallToAction",
        "PricingCard",
        "FAQSection",
        "TrustBadgeGroup",
      ],
    },
  },
  components: {
    ...extendedComponents,
    Section: {
      fields: { ...common, content: { type: "slot" } },
      defaultProps: { ...base, padding: 32, content: [] },
      render: ({ content: Content, ...p }) => (
        <section
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          style={style(p)}
        >
          <Content />
        </section>
      ),
    },
    Container: {
      fields: {
        ...common,
        maxWidth: { type: "number", min: 240, max: 1600 },
        content: { type: "slot" },
      },
      defaultProps: { ...base, maxWidth: 1120, content: [] },
      render: ({ content: Content, ...p }) => (
        <div
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          style={{ ...style(p), maxWidth: p.maxWidth, marginInline: "auto" }}
        >
          <Content />
        </div>
      ),
    },
    Columns: {
      fields: {
        ...common,
        gap: { type: "number", min: 0, max: 80 },
        left: { type: "slot" },
        right: { type: "slot" },
      },
      defaultProps: { ...base, gap: 24, left: [], right: [] },
      render: ({ left: Left, right: Right, ...p }) => (
        <div
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          className="lab-columns"
          style={{ ...style(p), gap: p.gap }}
        >
          <Left />
          <Right />
        </div>
      ),
    },
    Grid: {
      fields: {
        ...common,
        columns: { type: "number", min: 1, max: 4 },
        gap: { type: "number", min: 0, max: 80 },
        content: { type: "slot" },
      },
      defaultProps: { ...base, columns: 3, gap: 24, content: [] },
      render: ({ content: Content, ...p }) => (
        <div
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          style={style(p)}
        >
          <Content
            className="lab-grid"
            style={{ "--lab-columns": p.columns, gap: p.gap } as CSSProperties}
          />
        </div>
      ),
    },
    Heading: {
      fields: {
        ...common,
        alignment,
        text: { type: "text" },
        size: { type: "number", min: 12, max: 96 },
        level: {
          type: "select",
          options: ["h1", "h2", "h3"].map((value) => ({ label: value, value })),
        },
      },
      defaultProps: {
        ...base,
        text: "Build something remarkable",
        size: 40,
        level: "h2",
      },
      render: ({ level: Tag, ...p }) => (
        <Tag
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          style={{ ...style(p), fontSize: p.size }}
        >
          {p.text}
        </Tag>
      ),
    },
    Paragraph: {
      fields: {
        ...common,
        alignment,
        text: { type: "textarea" },
        size: { type: "number", min: 12, max: 40 },
      },
      defaultProps: {
        ...base,
        text: "Your next idea starts here. Edit this paragraph on the right.",
        size: 16,
      },
      render: (p) => (
        <p
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          style={{ ...style(p), fontSize: p.size }}
        >
          {p.text}
        </p>
      ),
    },
    Image: {
      fields: {
        ...common,
        src: { type: "text", label: "Image URL (HTTPS or local path)" },
        alt: { type: "text" },
        caption: { type: "text", label: "Image caption (optional)" },
        width: { type: "number", min: 32, max: 1600 },
      },
      defaultProps: {
        ...base,
        src: "/globe.svg",
        alt: "Globe illustration",
        caption: "",
        width: 240,
      },
      render: (p) => (
        <div
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          style={style(p)}
        >
          {safePresentationMediaUrl(p.src) ? (
            <img
              src={p.src}
              alt={p.alt}
              width={p.width}
              style={{ width: p.width }}
            />
          ) : (
            <span>Choose a valid image URL</span>
          )}
          {p.caption && <p>{p.caption}</p>}
        </div>
      ),
    },
    Button: {
      fields: {
        ...common,
        alignment,
        text: { type: "text" },
        href: { type: "text" },
      },
      defaultProps: {
        ...base,
        background: "#4f46e5",
        color: "#ffffff",
        radius: 8,
        text: "Explore the collection",
        href: "/shop",
      },
      render: (p) => (
        <div
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          style={{ textAlign: p.alignment ?? "left" }}
        >
          <a href={safeLabUrl(p.href) ? p.href : undefined} style={style(p)}>
            {p.text}
          </a>
        </div>
      ),
    },
    Divider: {
      fields: { ...common, thickness: { type: "number", min: 1, max: 12 } },
      defaultProps: { ...base, padding: 0, thickness: 1 },
      render: (p) => (
        <div
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          style={style(p)}
        >
          <hr
            style={{
              border: 0,
              borderTop: `${p.thickness}px solid ${p.color}`,
              margin: 0,
            }}
          />
        </div>
      ),
    },
    Spacer: {
      fields: { ...common, height: { type: "number", min: 0, max: 320 } },
      defaultProps: { ...base, padding: 0, height: 32 },
      render: (p) => (
        <div
          data-lab-id={p.id}
          data-lab-visibility={p.visibility ?? "all"}
          aria-hidden="true"
          style={{
            ...style(p),
            height: p.height,
          }}
        />
      ),
    },
  },
});
