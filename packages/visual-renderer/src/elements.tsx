/* eslint-disable @next/next/no-img-element -- Isolated URL-based media, validated before persistence and again at render. */
import { Check, Star, Heart, ArrowRight, ShieldCheck } from "lucide-react";
import type { Config, Fields, Slot } from "@puckeditor/core";
import type { CSSProperties, ReactNode } from "react";
import {
  common,
  base,
  alignment,
  style,
  safeLabUrl,
  safePresentationMediaUrl,
  safePresentationVideoUrl,
  embedUrl,
  type Common,
} from "./foundation";
import {
  AccessibleTabs,
  InteractiveSurface,
  type TextItem,
} from "./interactive";

type ImageItem = { src: string; alt: string; caption: string };
type ListItem = { text: string };
type Review = {
  name: string;
  text: string;
  avatar: string;
  rating: number;
  avatarAlt?: string;
};
type Card = { title: string; text: string; icon: string };
type Link = { label: string; href: string };
type Layout = Common & { content: Slot; gap: number };
export type ExtendedProps = {
  RichText: Common & { text: string; size: number; lineHeight: number };
  HighlightText: Common & {
    before: string;
    highlight: string;
    after: string;
    highlightColor: string;
    size: number;
  };
  Blockquote: Common & { text: string; attribution: string; size: number };
  IconList: Common & { items: ListItem[]; icon: string; gap: number };
  NumberedList: Common & { items: ListItem[]; start: number; gap: number };
  Video: Common & {
    src: string;
    poster: string;
    aspectRatio: string;
    controls: string;
    autoplay: string;
    caption?: string;
  };
  YouTubeEmbed: Common & {
    url: string;
    title: string;
    aspectRatio: string;
    poster?: string;
  };
  VimeoEmbed: Common & {
    url: string;
    title: string;
    aspectRatio: string;
    poster?: string;
  };
  ImageGallery: Common & {
    items: ImageItem[];
    columns: number;
    gap: number;
    fit: string;
  };
  ImageCaption: Common & ImageItem & { width: number };
  Accordion: Common & {
    items: TextItem[];
    defaultExpanded: number;
    iconPosition: string;
  };
  Tabs: Common & { items: TextItem[]; initialTab: number };
  IconBox: Common & Card & { iconSize: number };
  Counter: Common & {
    value: number;
    prefix: string;
    suffix: string;
    label: string;
    size: number;
  };
  Badge: Common & { text: string; icon: string };
  FeatureCard: Common & Card & Link;
  Testimonial: Common & Review & { design: string };
  TestimonialGrid: Common & {
    items: Review[];
    columns: number;
    gap: number;
    design: string;
  };
  CallToAction: Common & { title: string; text: string; layout: string } & Link;
  PricingCard: Common & {
    title: string;
    text: string;
    price: string;
    features: ListItem[];
  } & Link;
  FAQSection: Common & {
    title: string;
    items: TextItem[];
    defaultExpanded: number;
    iconPosition: string;
  };
  TrustBadgeGroup: Common & {
    items: { text: string; icon: string }[];
    gap: number;
  };
  AdvancedContainer: Layout & {
    maxWidth: number;
    minHeight: number;
    align: string;
  };
  ResponsiveGrid: Layout & {
    desktopColumns: number;
    tabletColumns: number;
    mobileColumns: number;
  };
  FlexLayout: Layout & {
    direction: string;
    justify: string;
    align: string;
    wrap: string;
  };
};
const text = { type: "text" as const };
const area = { type: "textarea" as const };
const number = (min: number, max: number, label?: string) => ({
  type: "number" as const,
  min,
  max,
  ...(label ? { label } : {}),
});
const select = (values: string[], label?: string) => ({
  type: "select" as const,
  options: values.map((value) => ({ label: value, value })),
  ...(label ? { label } : {}),
});
const collection = <T extends Record<string, unknown>>(
  label: string,
  arrayFields: Fields<T>,
  defaultItemProps: T,
) => ({
  type: "array" as const,
  label,
  arrayFields,
  defaultItemProps,
  min: 0,
  max: 20,
  getItemSummary: (item: T, index?: number) =>
    String(
      item.title ||
        item.name ||
        item.caption ||
        item.text ||
        `Item ${(index ?? 0) + 1}`,
    ).slice(0, 60),
});
const listDefault = { text: "A useful benefit" };
const imageDefault = {
  src: "/globe.svg",
  alt: "Globe illustration",
  caption: "Image caption",
};
const reviewDefault: Review = {
  name: "Sample customer",
  text: "A thoughtful experience from start to finish.",
  avatar: "/globe.svg",
  rating: 5,
};
const questionDefault = {
  title: "What should I know?",
  body: "Add a clear and helpful answer here.",
};
const listFields = collection("Items", { text: area }, listDefault);
const questionFields = collection(
  "Items",
  { title: { ...text, label: "Question" }, body: { ...area, label: "Answer" } },
  questionDefault,
);
const tabFields = collection(
  "Tabs",
  {
    title: { ...text, label: "Tab title" },
    body: { ...area, label: "Tab content" },
  },
  { title: "New tab", body: "Add the details for this tab." },
);
const reviewFields = {
  name: text,
  text: area,
  avatar: { ...text, label: "Avatar URL (optional)" },
  avatarAlt: { ...text, label: "Avatar alternative text (optional)" },
  rating: number(1, 5),
};
const icon = select(["check", "star", "heart", "arrow", "shield"], "Icon");
const cardFields = { title: text, text: area, icon };
const linkFields = {
  label: { ...text, label: "CTA label" },
  href: { ...text, label: "CTA link" },
};
const cardDefault: Card = {
  title: "Made for your next idea",
  text: "Describe a meaningful benefit for your visitors.",
  icon: "star",
};
const linkDefault = { label: "Learn more", href: "/shop" };
const design = select(["plain", "card"], "Design style");
const ratio = select(["16 / 9", "4 / 3", "1 / 1"], "Aspect ratio");
const slot = { type: "slot" as const };
const gap = number(0, 80);
function Glyph({ name, size = 24 }: { name: string; size?: number }) {
  const Icon =
    (
      {
        check: Check,
        star: Star,
        heart: Heart,
        arrow: ArrowRight,
        shield: ShieldCheck,
      } as Record<string, typeof Check>
    )[name] ?? Check;
  return (
    <span className="lab-glyph" aria-hidden="true">
      <Icon size={size} />
    </span>
  );
}

function Empty({ kind }: { kind: string }) {
  return (
    <p className="lab-collection-empty">
      No {kind} yet. Add an item in Content.
    </p>
  );
}
function Frame({
  p,
  children,
  className = "",
}: {
  p: Common & { id: string };
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-lab-id={p.id}
      data-lab-visibility={p.visibility ?? "all"}
      className={`lab-element ${className}`}
      style={style(p)}
    >
      {children}
    </div>
  );
}
export function RichTextPresentation({ p, children }: {
  p: Common & { id: string; size: number; lineHeight: number };
  children: ReactNode;
}) {
  return <Frame p={p}><div className="lab-rich-text" style={{ fontSize: p.size, lineHeight: p.lineHeight / 100 }}>{children}</div></Frame>;
}
function SafeImage({
  src,
  alt,
  ...props
}: {
  src: string;
  alt: string;
  style?: CSSProperties;
}) {
  return safePresentationMediaUrl(src) ? (
    <img src={src} alt={alt} loading="lazy" {...props} />
  ) : (
    <span>Choose a valid image URL.</span>
  );
}
function CtaLink({ label, href }: Link) {
  return (
    <a className="lab-cta-link" href={safeLabUrl(href) ? href : undefined}>
      {label}
    </a>
  );
}
function ReviewCard({ p, design }: { p: Review; design: string }) {
  return (
    <figure className={`lab-review lab-review-${design}`}>
      <div
        role="img"
        aria-label={`${p.rating} out of 5 stars`}
        className="lab-rating"
      >
        {"★".repeat(Math.max(1, Math.min(5, p.rating)))}
      </div>
      <blockquote>{p.text}</blockquote>
      <figcaption>
        {p.avatar && <SafeImage src={p.avatar} alt={p.avatarAlt || ""} />}
        <strong>{p.name}</strong>
      </figcaption>
    </figure>
  );
}
function Questions({
  items,
  defaultExpanded,
  iconPosition,
}: {
  items: TextItem[];
  defaultExpanded: number;
  iconPosition: string;
}) {
  return items.length ? (
    <InteractiveSurface className={`lab-questions lab-icon-${iconPosition}`}>
      {items.map((item, index) => (
        <details key={index} open={index === defaultExpanded}>
          <summary>
            <span>{item.title}</span>
            <span aria-hidden="true">+</span>
          </summary>
          <p>{item.body}</p>
        </details>
      ))}
    </InteractiveSurface>
  ) : (
    <Empty kind="questions" />
  );
}
// A deliberately small, non-HTML rich-text grammar. React escapes all input;
// there is no raw HTML, arbitrary URL, CSS, script or editor-generated markup.
function RichContent({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g)
        .map((part, index) =>
          /^\*\*[^*]+\*\*$/.test(part) ? (
            <strong key={index}>{part.slice(2, -2)}</strong>
          ) : /^\*[^*]+\*$/.test(part) ? (
            <em key={index}>{part.slice(1, -1)}</em>
          ) : /^`[^`]+`$/.test(part) ? (
            <code key={index}>{part.slice(1, -1)}</code>
          ) : (
            part
          ),
        )}
    </>
  );
}
function Embed({
  p,
  provider,
}: {
  p: ExtendedProps["YouTubeEmbed"] & { id: string };
  provider: "youtube" | "vimeo";
}) {
  const src = embedUrl(p.url, provider);
  return (
    <Frame p={p}>
      {p.poster && safePresentationMediaUrl(p.poster) && (
        <img className="lab-media" src={p.poster} alt={`${p.title} poster`} />
      )}
      {src ? (
        <iframe
          className="lab-media"
          title={
            p.title.trim() ||
            `${provider === "youtube" ? "YouTube" : "Vimeo"} video`
          }
          src={src}
          style={{ aspectRatio: p.aspectRatio }}
          loading="lazy"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          allow="fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <p>Choose a valid {provider} video URL.</p>
      )}
    </Frame>
  );
}

export const extendedComponents: Config<ExtendedProps>["components"] = {
  RichText: {
    label: "Rich Text",
    fields: {
      ...common,
      alignment,
      text: { ...area, label: "Text (**bold**, *italic*, `code`)" },
      size: number(12, 48, "Font size"),
      lineHeight: number(100, 240, "Line height (%)"),
    },
    defaultProps: {
      ...base,
      text: "Write **bold ideas**, *thoughtful details* and `clear examples`.",
      size: 18,
      lineHeight: 160,
      alignment: "left",
    },
    render: (p) => (
      <RichTextPresentation p={p}><RichContent text={p.text} /></RichTextPresentation>
    ),
  },
  HighlightText: {
    label: "Highlight Text",
    fields: {
      ...common,
      alignment,
      before: text,
      highlight: text,
      after: text,
      highlightColor: { ...text, label: "Highlight color (hex)" },
      size: number(12, 72),
    },
    defaultProps: {
      ...base,
      before: "Make your ",
      highlight: "best idea",
      after: " stand out.",
      highlightColor: "#fef08a",
      size: 32,
      alignment: "left",
    },
    render: (p) => (
      <Frame p={p}>
        <p style={{ fontSize: p.size }}>
          {p.before}
          <mark style={{ backgroundColor: p.highlightColor, color: p.color }}>
            {p.highlight}
          </mark>
          {p.after}
        </p>
      </Frame>
    ),
  },
  Blockquote: {
    fields: { ...common, text: area, attribution: text, size: number(12, 40) },
    defaultProps: {
      ...base,
      text: "Good design makes room for a clear message.",
      attribution: "Your team",
      size: 24,
    },
    render: (p) => (
      <Frame p={p}>
        <figure className="lab-quote">
          <blockquote style={{ fontSize: p.size }}>{p.text}</blockquote>
          <figcaption>— {p.attribution}</figcaption>
        </figure>
      </Frame>
    ),
  },
  IconList: {
    label: "Icon List",
    fields: { ...common, items: listFields, icon, gap },
    defaultProps: {
      ...base,
      items: [listDefault, { text: "Another thoughtful detail" }],
      icon: "check",
      gap: 12,
    },
    render: (p) => (
      <Frame p={p}>
        {p.items.length ? (
          <ul className="lab-icon-list" style={{ gap: p.gap }}>
            {p.items.map((item, index) => (
              <li key={index}>
                <Glyph name={p.icon} />
                {item.text}
              </li>
            ))}
          </ul>
        ) : (
          <Empty kind="list items" />
        )}
      </Frame>
    ),
  },
  NumberedList: {
    label: "Numbered List",
    fields: { ...common, items: listFields, start: number(1, 100), gap },
    defaultProps: {
      ...base,
      items: [listDefault, { text: "Take the next step" }],
      start: 1,
      gap: 12,
    },
    render: (p) => (
      <Frame p={p}>
        {p.items.length ? (
          <ol
            className="lab-number-list"
            start={p.start}
            style={{ gap: p.gap }}
          >
            {p.items.map((item, index) => (
              <li key={index}>{item.text}</li>
            ))}
          </ol>
        ) : (
          <Empty kind="list items" />
        )}
      </Frame>
    ),
  },
  Video: {
    fields: {
      ...common,
      src: { ...text, label: "Video URL (.mp4, .webm or .ogg)" },
      poster: { ...text, label: "Poster image URL (optional)" },
      caption: { ...text, label: "Video caption (optional)" },
      aspectRatio: ratio,
      controls: select(["yes", "no"], "Show controls"),
      autoplay: select(["no", "muted"], "Autoplay"),
    },
    defaultProps: {
      ...base,
      src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
      poster: "",
      aspectRatio: "16 / 9",
      controls: "yes",
      autoplay: "no",
      caption: "",
    },
    render: (p) => (
      <Frame p={p}>
        {safePresentationVideoUrl(p.src) ? (
          <video
            className="lab-media"
            src={p.src}
            poster={p.poster && safePresentationMediaUrl(p.poster) ? p.poster : undefined}
            controls={p.controls === "yes"}
            autoPlay={p.autoplay === "muted"}
            muted={p.autoplay === "muted"}
            playsInline
            disableRemotePlayback
            preload="none"
            style={{ aspectRatio: p.aspectRatio }}
            aria-label="Video player"
          />
        ) : (
          <p>Choose a valid MP4, WebM or Ogg URL.</p>
        )}
        {p.caption && <p>{p.caption}</p>}
      </Frame>
    ),
  },
  YouTubeEmbed: {
    label: "YouTube Embed",
    fields: {
      ...common,
      url: { ...text, label: "YouTube URL" },
      poster: { ...text, label: "Poster image URL (optional)" },
      title: text,
      aspectRatio: ratio,
    },
    defaultProps: {
      ...base,
      url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
      title: "YouTube video",
      poster: "",
      aspectRatio: "16 / 9",
    },
    render: (p) => <Embed p={p} provider="youtube" />,
  },
  VimeoEmbed: {
    label: "Vimeo Embed",
    fields: {
      ...common,
      url: { ...text, label: "Vimeo URL" },
      poster: { ...text, label: "Poster image URL (optional)" },
      title: text,
      aspectRatio: ratio,
    },
    defaultProps: {
      ...base,
      url: "https://vimeo.com/76979871",
      title: "Vimeo video",
      poster: "",
      aspectRatio: "16 / 9",
    },
    render: (p) => <Embed p={p} provider="vimeo" />,
  },
  ImageGallery: {
    label: "Image Gallery",
    fields: {
      ...common,
      items: collection(
        "Images",
        { src: text, alt: text, caption: text },
        imageDefault,
      ),
      columns: number(1, 6),
      gap,
      fit: select(["cover", "contain"], "Image fit"),
    },
    defaultProps: {
      ...base,
      items: [
        imageDefault,
        { ...imageDefault, caption: "Another perspective" },
      ],
      columns: 3,
      gap: 16,
      fit: "cover",
    },
    render: (p) => (
      <Frame p={p}>
        {p.items.length ? (
          <div
            className="lab-responsive-cards"
            style={
              {
                "--lab-card-columns": p.columns,
                "--lab-card-tablet": Math.min(p.columns, 2),
                gap: p.gap,
              } as CSSProperties
            }
          >
            {p.items.map((item, index) => (
              <figure key={index}>
                <SafeImage
                  src={item.src}
                  alt={item.alt}
                  style={{
                    width: "100%",
                    aspectRatio: "4 / 3",
                    objectFit: p.fit as "cover" | "contain",
                  }}
                />
                <figcaption>{item.caption}</figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <Empty kind="images" />
        )}
      </Frame>
    ),
  },
  ImageCaption: {
    label: "Image with Caption",
    fields: {
      ...common,
      src: text,
      alt: text,
      caption: text,
      width: number(32, 1600),
    },
    defaultProps: { ...base, ...imageDefault, width: 480 },
    render: (p) => (
      <Frame p={p}>
        <figure style={{ maxWidth: p.width }}>
          <SafeImage src={p.src} alt={p.alt} style={{ width: "100%" }} />
          <figcaption>{p.caption}</figcaption>
        </figure>
      </Frame>
    ),
  },
  Accordion: {
    fields: {
      ...common,
      items: questionFields,
      defaultExpanded: number(-1, 19, "Expanded item index (-1 = closed)"),
      iconPosition: select(["left", "right"], "Icon position"),
    },
    defaultProps: {
      ...base,
      items: [
        questionDefault,
        {
          title: "How do I get started?",
          body: "Choose the option that works for you.",
        },
      ],
      defaultExpanded: 0,
      iconPosition: "right",
    },
    render: (p) => (
      <Frame p={p}>
        <Questions {...p} />
      </Frame>
    ),
  },
  Tabs: {
    fields: {
      ...common,
      items: tabFields,
      initialTab: number(0, 19, "Initial tab index"),
    },
    defaultProps: {
      ...base,
      items: [
        { title: "Overview", body: "A clear introduction to your idea." },
        { title: "Details", body: "The details your visitors need." },
      ],
      initialTab: 0,
    },
    render: (p) => (
      <Frame p={p}>
        <AccessibleTabs
          key={p.initialTab}
          items={p.items}
          initialTab={p.initialTab}
        />
      </Frame>
    ),
  },
  IconBox: {
    label: "Icon Box",
    fields: { ...common, ...cardFields, iconSize: number(16, 80, "Icon size") },
    defaultProps: { ...base, ...cardDefault, iconSize: 40 },
    render: (p) => (
      <Frame p={p}>
        <Glyph name={p.icon} size={p.iconSize} />
        <h3>{p.title}</h3>
        <p>{p.text}</p>
      </Frame>
    ),
  },
  Counter: {
    fields: {
      ...common,
      value: number(0, 1000000),
      prefix: text,
      suffix: text,
      label: text,
      size: number(16, 96),
    },
    defaultProps: {
      ...base,
      value: 100,
      prefix: "",
      suffix: "+",
      label: "Ideas brought to life",
      size: 48,
    },
    render: (p) => (
      <Frame p={p}>
        <strong className="lab-counter" style={{ fontSize: p.size }}>
          {p.prefix}
          {p.value.toLocaleString("en-US")}
          {p.suffix}
        </strong>
        <p>{p.label}</p>
      </Frame>
    ),
  },
  Badge: {
    fields: { ...common, text, icon },
    defaultProps: {
      ...base,
      text: "New collection",
      icon: "star",
      background: "#eef2ff",
      radius: 24,
    },
    render: (p) => (
      <Frame p={p}>
        <span className="lab-badge">
          <Glyph name={p.icon} />
          {p.text}
        </span>
      </Frame>
    ),
  },
  FeatureCard: {
    label: "Feature Card",
    fields: { ...common, ...cardFields, ...linkFields },
    defaultProps: {
      ...base,
      ...cardDefault,
      ...linkDefault,
      borderWidth: 1,
      radius: 12,
    },
    render: (p) => (
      <Frame p={p}>
        <Glyph name={p.icon} />
        <h3>{p.title}</h3>
        <p>{p.text}</p>
        <CtaLink {...p} />
      </Frame>
    ),
  },
  Testimonial: {
    fields: { ...common, ...reviewFields, design },
    defaultProps: { ...base, ...reviewDefault, design: "card" },
    render: (p) => (
      <Frame p={p}>
        <ReviewCard p={p} design={p.design} />
      </Frame>
    ),
  },
  TestimonialGrid: {
    label: "Testimonial Grid",
    fields: {
      ...common,
      items: collection("Testimonials", reviewFields, reviewDefault),
      columns: number(1, 4),
      gap,
      design,
    },
    defaultProps: {
      ...base,
      items: [
        reviewDefault,
        { ...reviewDefault, name: "Another sample customer" },
      ],
      columns: 2,
      gap: 24,
      design: "card",
    },
    render: (p) => (
      <Frame p={p}>
        {p.items.length ? (
          <div
            className="lab-responsive-cards"
            style={
              {
                "--lab-card-columns": p.columns,
                "--lab-card-tablet": Math.min(p.columns, 2),
                gap: p.gap,
              } as CSSProperties
            }
          >
            {p.items.map((item, index) => (
              <ReviewCard key={index} p={item} design={p.design} />
            ))}
          </div>
        ) : (
          <Empty kind="testimonials" />
        )}
      </Frame>
    ),
  },
  CallToAction: {
    label: "Call to Action",
    fields: {
      ...common,
      title: text,
      text: area,
      ...linkFields,
      layout: select(["stacked", "inline"], "Layout"),
    },
    defaultProps: {
      ...base,
      title: "Ready for your next chapter?",
      text: "Make the next step simple and clear.",
      ...linkDefault,
      layout: "inline",
      background: "#eef2ff",
      padding: 32,
      radius: 12,
    },
    render: (p) => (
      <Frame p={p}>
        <div className={`lab-callout lab-callout-${p.layout}`}>
          <div>
            <h2>{p.title}</h2>
            <p>{p.text}</p>
          </div>
          <CtaLink {...p} />
        </div>
      </Frame>
    ),
  },
  PricingCard: {
    label: "Pricing Card",
    fields: {
      ...common,
      title: text,
      text: area,
      price: { ...text, label: "Display price (test content only)" },
      features: { ...listFields, label: "Features" },
      ...linkFields,
    },
    defaultProps: {
      ...base,
      title: "Starter",
      text: "A simple plan for your next idea.",
      price: "$19 / month",
      features: [listDefault, { text: "Friendly support" }],
      ...linkDefault,
      radius: 12,
      borderWidth: 1,
    },
    render: (p) => (
      <Frame p={p}>
        <h3>{p.title}</h3>
        <p>{p.text}</p>
        <strong className="lab-price">{p.price}</strong>
        {p.features.length ? (
          <ul className="lab-price-features">
            {p.features.map((item, index) => (
              <li key={index}>{item.text}</li>
            ))}
          </ul>
        ) : (
          <Empty kind="features" />
        )}
        <CtaLink {...p} />
      </Frame>
    ),
  },
  FAQSection: {
    label: "FAQ Section",
    fields: {
      ...common,
      title: text,
      items: questionFields,
      defaultExpanded: number(-1, 19, "Expanded item index (-1 = closed)"),
      iconPosition: select(["left", "right"], "Icon position"),
    },
    defaultProps: {
      ...base,
      title: "Frequently asked questions",
      items: [questionDefault],
      defaultExpanded: -1,
      iconPosition: "right",
    },
    render: (p) => (
      <Frame p={p}>
        <h2>{p.title}</h2>
        <Questions {...p} />
      </Frame>
    ),
  },
  TrustBadgeGroup: {
    label: "Trust Badge Group",
    fields: {
      ...common,
      items: collection(
        "Badges",
        { text, icon },
        { text: "Secure experience", icon: "shield" },
      ),
      gap,
    },
    defaultProps: {
      ...base,
      items: [
        { text: "Secure experience", icon: "shield" },
        { text: "Thoughtful service", icon: "check" },
      ],
      gap: 24,
    },
    render: (p) => (
      <Frame p={p}>
        {p.items.length ? (
          <ul className="lab-trust-badges" style={{ gap: p.gap }}>
            {p.items.map((item, index) => (
              <li key={index}>
                <Glyph name={item.icon} />
                {item.text}
              </li>
            ))}
          </ul>
        ) : (
          <Empty kind="badges" />
        )}
      </Frame>
    ),
  },
  AdvancedContainer: {
    label: "Advanced Container",
    fields: {
      ...common,
      content: slot,
      maxWidth: number(240, 1600),
      minHeight: number(0, 1000),
      gap,
      align: select(["start", "center", "end", "stretch"], "Content alignment"),
    },
    defaultProps: {
      ...base,
      content: [],
      maxWidth: 1120,
      minHeight: 120,
      gap: 16,
      align: "stretch",
    },
    render: ({ content: Content, ...p }) => (
      <Frame p={p}>
        <Content
          className="lab-advanced-container"
          style={{
            maxWidth: p.maxWidth,
            minHeight: p.minHeight,
            gap: p.gap,
            alignItems: p.align,
          }}
        />
      </Frame>
    ),
  },
  ResponsiveGrid: {
    label: "Responsive Grid",
    fields: {
      ...common,
      content: slot,
      gap,
      desktopColumns: number(1, 6, "Desktop columns"),
      tabletColumns: number(1, 4, "Tablet columns"),
      mobileColumns: number(1, 2, "Mobile columns"),
    },
    defaultProps: {
      ...base,
      content: [],
      gap: 24,
      desktopColumns: 3,
      tabletColumns: 2,
      mobileColumns: 1,
    },
    render: ({ content: Content, ...p }) => (
      <Frame p={p}>
        <Content
          className="lab-breakpoint-grid"
          style={
            {
              "--lab-desktop": p.desktopColumns,
              "--lab-tablet": p.tabletColumns,
              "--lab-mobile": p.mobileColumns,
              gap: p.gap,
            } as CSSProperties
          }
        />
      </Frame>
    ),
  },
  FlexLayout: {
    label: "Flex Layout",
    fields: {
      ...common,
      content: slot,
      gap,
      direction: select(["row", "column"], "Direction"),
      justify: select(
        ["flex-start", "center", "flex-end", "space-between"],
        "Justify content",
      ),
      align: select(
        ["stretch", "flex-start", "center", "flex-end"],
        "Align items",
      ),
      wrap: select(["wrap", "nowrap"], "Wrap"),
    },
    defaultProps: {
      ...base,
      content: [],
      gap: 16,
      direction: "row",
      justify: "flex-start",
      align: "stretch",
      wrap: "wrap",
    },
    render: ({ content: Content, ...p }) => (
      <Frame p={p}>
        <Content
          className="lab-flex-layout"
          style={{
            display: "flex",
            gap: p.gap,
            flexDirection: p.direction as "row" | "column",
            justifyContent: p.justify,
            alignItems: p.align,
            flexWrap: p.wrap as "wrap" | "nowrap",
          }}
        />
      </Frame>
    ),
  },
};

export const extendedCss = `
.lab-element{min-width:0;overflow-wrap:anywhere}.lab-element figure,.lab-element blockquote{margin:0}.lab-element h2,.lab-element h3{font-weight:650}.lab-element p,.lab-element blockquote,.lab-element [role=tabpanel]{white-space:pre-wrap}.lab-element h2,.lab-element h3{margin-bottom:12px}.lab-element figcaption{font-size:14px;margin-top:10px;opacity:.8}.lab-element mark{padding:0 .15em;border-radius:4px}.lab-rich-text{white-space:pre-wrap}.lab-rich-text code{background:#eef2ff;color:#3730a3;padding:2px 5px;border-radius:4px}
.lab-collection-empty{padding:20px;border:1px dashed #94a3b8;border-radius:8px;font-size:14px;color:#64748b}.lab-glyph{display:inline-flex;align-items:center;justify-content:center;line-height:1.2}.lab-icon-list,.lab-trust-badges{padding:0;list-style:none;display:flex;flex-direction:column;margin:0}.lab-icon-list li,.lab-trust-badges li{display:flex;align-items:center;gap:10px}.lab-number-list{padding-left:1.5em;display:grid;margin:0}.lab-quote{border-inline-start:4px solid currentColor;padding-inline-start:20px}.lab-media{width:100%;display:block;border:0;background:#0f172a;max-width:100%;object-fit:contain}.lab-responsive-cards{display:grid;grid-template-columns:repeat(var(--lab-card-columns,3),minmax(0,1fr))}.lab-responsive-cards>*{min-width:0}.lab-review-card{border:1px solid #e2e8f0;padding:24px;border-radius:12px}.lab-review blockquote{margin:14px 0}.lab-review figcaption{display:flex;gap:12px;align-items:center}.lab-review img{width:40px;height:40px;border-radius:50%;object-fit:cover}.lab-rating{color:#b45309;letter-spacing:3px}.lab-counter,.lab-price{display:block;line-height:1.2}.lab-price{font-size:36px;margin:20px 0}.lab-price-features{padding-inline-start:20px;line-height:2}.lab-cta-link{padding:10px 18px;background:#4f46e5;color:white!important;border-radius:7px;margin-top:16px;font-weight:600}.lab-callout{display:flex;gap:24px;align-items:center;justify-content:space-between}.lab-callout-stacked{flex-direction:column;align-items:flex-start}.lab-callout a{flex-shrink:0}.lab-trust-badges{flex-direction:row;flex-wrap:wrap}.lab-badge{display:inline-flex;gap:8px;align-items:center}
.lab-questions details{border-bottom:1px solid #cbd5e1;padding:16px 0}.lab-questions summary{display:flex;gap:12px;align-items:center;justify-content:space-between;cursor:pointer;font-weight:600;list-style:none}.lab-questions summary::-webkit-details-marker{display:none}.lab-questions details[open] summary>span:last-child{transform:rotate(45deg)}.lab-questions p{padding-top:14px}.lab-icon-left summary{flex-direction:row-reverse;justify-content:flex-end}.lab-tabs [role=tablist]{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid #cbd5e1;padding-bottom:8px}.lab-tabs button{font:inherit;padding:10px 16px;border:1px solid #cbd5e1;border-radius:6px;background:white;color:#334155;cursor:pointer}.lab-tabs button[aria-selected=true]{background:#4f46e5;color:white;border-color:#4f46e5}.lab-tabs [role=tabpanel]{padding:20px 0}.lab-tabs [hidden]{display:none!important}.lab-element :is(a,button,summary,[tabindex]):focus-visible{outline:2px solid #6366f1;outline-offset:3px}
.lab-advanced-container{display:flex;flex-direction:column;margin-inline:auto}.lab-breakpoint-grid{display:grid;grid-template-columns:repeat(var(--lab-desktop,3),minmax(0,1fr))}.lab-breakpoint-grid>*,.lab-flex-layout>*{min-width:0}.lab-flex-layout>*{flex:0 1 auto}
@media(min-width:641px) and (max-width:1024px){.lab-breakpoint-grid{grid-template-columns:repeat(var(--lab-tablet,2),minmax(0,1fr))}.lab-responsive-cards{grid-template-columns:repeat(var(--lab-card-tablet,2),minmax(0,1fr))}}
@media(max-width:640px){.lab-breakpoint-grid{grid-template-columns:repeat(var(--lab-mobile,1),minmax(0,1fr))}.lab-responsive-cards{grid-template-columns:minmax(0,1fr)}.lab-flex-layout{flex-direction:column!important}.lab-callout{flex-direction:column;align-items:flex-start}.lab-media{max-width:100%}}
`;
