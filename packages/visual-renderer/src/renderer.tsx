import { Fragment, type CSSProperties, type ReactNode } from "react";
import {
  registryForVersion, commerceRegistry, safeUrl, validateVisualDocument, type Rule, type RichText, type VisualNode,
} from "@commerce/visual-document";
import { labConfig } from "./config";
import { RichTextPresentation } from "./elements";
import { designElementCss } from "./design-rendering";
import { defaultDesign, deserializeDesign, serializeDesign, type DesignTokens } from "./design-tokens";
import { style, type Common } from "./foundation";

const presentationNames: Record<string, string> = {
  "layout.section": "Section", "layout.container": "Container", "layout.columns": "Columns", "layout.grid": "Grid",
  "layout.advanced-container": "AdvancedContainer", "layout.responsive-grid": "ResponsiveGrid", "layout.flex": "FlexLayout",
  "text.heading": "Heading", "text.paragraph": "Paragraph", "text.rich-text": "RichText", "text.highlight": "HighlightText",
  "text.blockquote": "Blockquote", "text.icon-list": "IconList", "text.numbered-list": "NumberedList",
  "media.image": "Image", "media.video": "Video", "media.youtube": "YouTubeEmbed", "media.vimeo": "VimeoEmbed",
  "media.gallery": "ImageGallery", "media.captioned-image": "ImageCaption",
  "basic.button": "Button", "basic.divider": "Divider", "basic.spacer": "Spacer",
  "interactive.accordion": "Accordion", "interactive.tabs": "Tabs", "interactive.icon-box": "IconBox",
  "interactive.counter": "Counter", "interactive.badge": "Badge",
  "marketing.feature-card": "FeatureCard", "marketing.testimonial": "Testimonial", "marketing.testimonials": "TestimonialGrid",
  "marketing.cta": "CallToAction", "marketing.pricing-card": "PricingCard", "marketing.faq": "FAQSection", "marketing.trust-badges": "TrustBadgeGroup",
};
type RenderProps = Record<string, unknown>;
type Definition = { render: (props: RenderProps) => ReactNode };
const components = labConfig.components as unknown as Record<string, Definition>;
const root = labConfig.root as unknown as Definition;

function richText(value: RichText) {
  return value.runs.map((run, index) => {
    let child: ReactNode = run.text;
    for (const mark of run.marks) child = mark === "bold" ? <strong>{child}</strong> : mark === "italic" ? <em>{child}</em> : <code>{child}</code>;
    return <Fragment key={index}>{child}</Fragment>;
  });
}

/** Canonical input only. No Puck Data, adapter, Admin module or storage access. */
export function VisualDocumentRenderer({ document, assetUrlForId, design, trustedMediaUrl, region = 'page', renderDynamic, idPrefix = '' }: {
  document: unknown;
  assetUrlForId?: (id: string) => string;
  design?: DesignTokens;
  trustedMediaUrl?: (url: string) => boolean;
  region?: 'page' | 'section';
  renderDynamic?: (node: VisualNode, renderId: string) => ReactNode;
  idPrefix?: string;
}) {
  if (!/^[a-zA-Z0-9-]{0,128}$/.test(idPrefix)) throw Error('Invalid rendering scope');
  const page = validateVisualDocument(document);
  const registry = registryForVersion(page.registryVersion);
  // Validate even server-provided tokens before generating style declarations.
  const tokens = design ? deserializeDesign(serializeDesign(design)) : defaultDesign;
  const metadata = design ? { designSystem: serializeDesign(tokens) } : {};
  function property(rule: Rule, value: unknown): unknown {
    if (rule.type === "asset") {
      if (value === null && rule.nullable) return "";
      const url = assetUrlForId?.((value as { assetId: string }).assetId);
      let trusted = false;
      if (url && !safeUrl(url)) {
        try {
          const parsed = new URL(url);
          trusted = parsed.protocol === "http:" && !parsed.username && !parsed.password && !/[\s\\]|builder-lab/i.test(url) && trustedMediaUrl?.(url) === true;
        } catch { /* Invalid delivery URL fails closed. */ }
      }
      if (!url || (!safeUrl(url) && !trusted)) throw Error("Persistent visual media is unavailable");
      return url;
    }
    if (rule.type === "embed") {
      const embed = value as { provider: string; videoId: string };
      return embed.provider === "youtube" ? `https://www.youtube.com/watch?v=${embed.videoId}` : `https://vimeo.com/${embed.videoId}`;
    }
    if (rule.type === "array") return (value as Record<string, unknown>[]).map((item) => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, property(rule.fields![key], value)])));
    return value;
  }
  function nodes(items: VisualNode[]): ReactNode {
    return items.map((node) => {
      const definition = registry[node.type];
      const dynamic = Object.hasOwn(commerceRegistry, node.type);
      const name = presentationNames[node.type] ?? (node.type === 'commerce.product-title' ? 'Heading' : 'Paragraph');
      if (definition.designOnly || (dynamic && !renderDynamic)) throw Error("Unsupported production visual component");
      const props: RenderProps = {
        id: idPrefix + node.id,
        ...Object.fromEntries(Object.entries(node.props).map(([key, value]) => [key, property(definition.props[key], value)])),
        ...node.styles.values,
        designMode: node.styles.source,
        ...Object.fromEntries(Object.entries(node.styles.bindings).map(([key, value]) => [`design${key[0].toUpperCase()}${key.slice(1)}`, value])),
        puck: { metadata },
      };
      for (const [slot, children] of Object.entries(node.slots)) {
        props[slot] = function Slot({ className, style }: { className?: string; style?: CSSProperties }) {
          return <div className={className} style={style}>{nodes(children)}</div>;
        };
      }
      const result = dynamic ? <><style>{designElementCss(name, props, tokens)}</style><div data-lab-id={String(props.id)} data-lab-visibility={props.visibility ?? 'all'} style={style(props as Common)}>{renderDynamic!(node, String(props.id))}</div></> : node.type === "text.rich-text"
        ? <><style>{designElementCss(name, props, tokens)}</style><RichTextPresentation p={props as Common & { id: string; size: number; lineHeight: number }}>{richText(node.props.text as RichText)}</RichTextPresentation></>
        : components[name].render(props);
      return <Fragment key={node.id}>{result}</Fragment>;
    });
  }
  const rendered = root.render({ puck: { metadata }, children: nodes(page.tree) });
  return region === 'section' ? <div className="visual-site-region"><style>{'.visual-site-region .lab-document{min-height:0}'}</style>{rendered}</div> : rendered;
}
