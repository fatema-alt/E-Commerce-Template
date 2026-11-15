import type { Data } from "@puckeditor/core";
import { labConfig } from "./config";
import { validateDocument } from "./document";
import { themeConfig } from "./theme-config";
import { regenerateDocumentIds } from "./theme-document";

export const libraryKey = "ds-mart:builder-lab:library:v1";
export type LibraryItem = {
  id: string;
  name: string;
  description: string;
  kind: "page" | "section" | "theme";
  document: Data;
};
export type Library = {
  format: "ds-mart-template-library";
  version: 1;
  items: LibraryItem[];
};
export const emptyLibrary: Library = {
  format: "ds-mart-template-library",
  version: 1,
  items: [],
};
export function validateLibrary(value: unknown): Library {
  if (!value || typeof value !== "object") throw new Error("Invalid library");
  const v = value as Library;
  if (
    Object.keys(v).sort().join() !== "format,items,version" ||
    v.format !== emptyLibrary.format ||
    v.version !== 1 ||
    !Array.isArray(v.items) ||
    v.items.length > 40
  )
    throw new Error("Unsupported library version or limit");
  const ids = new Set<string>();
  for (const item of v.items) {
    if (
      !item ||
      Object.keys(item).sort().join() !== "description,document,id,kind,name" ||
      typeof item.id !== "string" ||
      !/^[\w-]{1,80}$/.test(item.id) ||
      ids.has(item.id) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      item.name.length > 80 ||
      typeof item.description !== "string" ||
      item.description.length > 240 ||
      !["page", "section", "theme"].includes(item.kind)
    )
      throw new Error("Invalid library template");
    ids.add(item.id);
    validateDocument(
      item.document,
      item.kind === "theme" ? themeConfig : labConfig,
    );
    if (JSON.stringify(item.document).length > 200000)
      throw new Error("Template too large");
  }
  if (JSON.stringify(v).length > 1000000)
    throw new Error("Library exceeds 1,000,000 characters");
  return v;
}
export function serializeLibrary(v: Library) {
  return JSON.stringify(validateLibrary(v));
}
export function deserializeLibrary(json: string) {
  if (json.length > 1000000) throw new Error("Library too large");
  return validateLibrary(JSON.parse(json));
}
function block(type: string, id: string, props: Record<string, unknown> = {}) {
  const c = labConfig.components[type as keyof typeof labConfig.components];
  return {
    type,
    props: {
      ...structuredClone(c.defaultProps),
      id,
      designMode: "global",
      ...props,
    },
  };
}
const titles = [
  "Hero",
  "Features",
  "Benefits",
  "Product Showcase",
  "Product Grid",
  "Testimonials",
  "Pricing",
  "FAQ",
  "CTA",
  "Promotional Banner",
];
const sections = titles.map((name, i): LibraryItem => {
  const heading = block("Heading", `starter-heading-${i}`, {
    text: [
      "Everyday essentials, thoughtfully chosen",
      "Small details. Better everyday living.",
      "Why shop with DS Mart?",
      "Meet your new everyday favourites",
      "Discover the DS Mart collection",
      "Loved by our community",
      "Find your perfect fit",
      "A little help before you shop",
      "Your next favourite is waiting",
      "Fresh finds for a fresh season",
    ][i],
  });
  const types = [
    "ImageCaption",
    "FeatureCard",
    "IconList",
    "ImageCaption",
    "ImageGallery",
    "TestimonialGrid",
    "PricingCard",
    "FAQSection",
    "CallToAction",
    "Paragraph",
  ];
  const content = [
    heading,
    block(
      types[i],
      `starter-body-${i}`,
      i === 9
        ? {
            text: "Explore the new season collection. Thoughtful choices, delivered with care.",
          }
        : [0, 3].includes(i)
          ? {
              src: "/brand/hero-banner-main.png",
              alt: "DS Mart seasonal collection",
              caption: "Discover thoughtful essentials for your everyday.",
              width: 1000,
            }
          : i === 1
            ? {
                title: "Quality you can feel",
                text: "Carefully selected materials, useful details and everyday value.",
              }
            : {},
    ),
  ];
  if (i === 4)
    content[1] = block("ResponsiveGrid", `starter-body-${i}`, {
      content: ["Linen essentials", "Canvas companions", "Home favourites"].map(
        (title, n) =>
          block("FeatureCard", `starter-product-${n}`, {
            title,
            text: "A sample collection for thoughtful everyday living. Explore details in the live store.",
            label: "Explore collection",
            href: "/shop",
          }),
      ),
    });
  return {
    id: `starter-section-${i}`,
    name,
    description: `DS Mart ${name.toLowerCase()} section. Sample content; no live commerce binding.`,
    kind: "section",
    document: {
      root: { props: {} },
      content: [
        block("Section", `starter-section-node-${i}`, { content, padding: 48 }),
      ],
    },
  };
});
const pageNames = [
  "Ecommerce Homepage",
  "Product Landing Page",
  "Campaign Landing Page",
  "About Us",
  "Contact Us",
  "Shop Page",
  "Category Page",
];
export const starterTemplates: LibraryItem[] = [
  ...sections,
  ...pageNames.map((name, i): LibraryItem => {
    const hero = structuredClone(sections[0].document.content[0]);
    hero.props.content[0].props.text = [
      "Thoughtful essentials. Everyday value.",
      "The everyday collection, made for you",
      "New season. Fresh possibilities.",
      "Good things, chosen with care",
      "Let's find the right answer together",
      "Explore the DS Mart collection",
      "Everyday style, naturally",
    ][i];
    const text = [
      "Discover useful finds for home, work and everything in between.",
      "Explore considered details, practical design and lasting comfort.",
      "Refresh your routine with our latest DS Mart arrivals.",
      "DS Mart is built around a simple idea: useful products and thoughtful service.",
      "Browse our FAQs for delivery and returns. This contact page is a design sample; no message is sent.",
      "Browse our sample collection. Product cards are presentation examples, not live stock or prices.",
      "Discover our curated clothing collection. Filter and product data will be connected in a later phase.",
    ][i];
    hero.props.content.push(block("Paragraph", `starter-copy-${i}`, { text }));
    const middle =
      sections[i === 4 ? 7 : i >= 5 ? 4 : (i + 1) % 8].document.content[0];
    return {
      id: `starter-page-${i}`,
      name,
      description: `A complete ${name.toLowerCase()} starting point. Edit sample copy before use.`,
      kind: "page",
      document: regenerateDocumentIds(
        {
          root: { props: {} },
          content: [hero, middle, sections[8].document.content[0]],
        },
        (() => {
          let n = 0;
          return () => `starter-page-${i}-${++n}`;
        })(),
      ),
    };
  }),
];

// Operate on a clone and validate the complete result before the caller dispatches.
export function insertLibraryItem(
  current: Data,
  item: LibraryItem,
  mode: "replace" | "append" | "above" | "below" | "slot",
  selectedId: string | undefined,
  slot: string | undefined,
  nextId: () => string,
  config = labConfig,
): Data {
  const incoming = regenerateDocumentIds(item.document, nextId);
  let result = structuredClone(current);
  if (mode === "replace") result = incoming;
  else if (mode === "append") result.content.push(...incoming.content);
  else {
    let found = false;
    const visit = (nodes: Data["content"]) => {
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (node.props.id === selectedId) {
          if (mode === "slot") {
            const field = config.components[
              node.type as keyof typeof config.components
            ]?.fields?.[slot as never] as { type: string } | undefined;
            if (field?.type !== "slot" || !Array.isArray(node.props[slot!]))
              throw new Error("Choose a compatible slot");
            node.props[slot!].push(...incoming.content);
          } else
            nodes.splice(
              i + (mode === "below" ? 1 : 0),
              0,
              ...incoming.content,
            );
          found = true;
          return;
        }
        for (const [key, field] of Object.entries(
          config.components[node.type as keyof typeof config.components]
            ?.fields || {},
        ))
          if (field.type === "slot") visit(node.props[key]);
        if (found) return;
      }
    };
    visit(result.content);
    if (!found) throw new Error("Select an element first");
  }
  return validateDocument(result, config);
}
