export const widgetCatalog: Record<
  string,
  { description: string; aliases: string }
> = {
  Section: {
    description: "A full-width page section",
    aliases: "layout wrapper",
  },
  Container: {
    description: "A centered content wrapper",
    aliases: "layout width",
  },
  Columns: {
    description: "Two independent content columns",
    aliases: "layout split",
  },
  Grid: {
    description: "A simple grid that stacks on mobile",
    aliases: "layout rows",
  },
  Heading: {
    description: "A clear page or section heading",
    aliases: "title text",
  },
  Paragraph: { description: "A block of plain text", aliases: "body copy" },
  Image: {
    description: "An image with alternative text",
    aliases: "photo picture",
  },
  Button: { description: "A link with a clear action", aliases: "cta link" },
  Divider: {
    description: "A horizontal dividing line",
    aliases: "rule separator",
  },
  Spacer: {
    description: "Adjustable vertical space",
    aliases: "gap whitespace",
  },
  RichText: {
    description: "Bold, italic and code formatting",
    aliases: "markdown formatted copy prose",
  },
  HighlightText: {
    description: "Emphasize a phrase with color",
    aliases: "mark highlighted text",
  },
  Blockquote: {
    description: "A quotation and attribution",
    aliases: "quote citation",
  },
  IconList: {
    description: "Benefits with consistent icons",
    aliases: "checklist bullet list",
  },
  NumberedList: {
    description: "Ordered steps with a start number",
    aliases: "ordered list instructions",
  },
  Video: {
    description: "A file-based video player",
    aliases: "mp4 webm movie",
  },
  YouTubeEmbed: {
    description: "A validated YouTube video",
    aliases: "youtube embed player",
  },
  VimeoEmbed: {
    description: "A validated Vimeo video",
    aliases: "vimeo embed player",
  },
  ImageGallery: {
    description: "Responsive photos and captions",
    aliases: "gallery album pictures",
  },
  ImageCaption: {
    description: "An image with a visible caption",
    aliases: "figure photo caption",
  },
  Accordion: {
    description: "Expandable questions and answers",
    aliases: "collapse disclosure toggle",
  },
  Tabs: {
    description: "Keyboard-accessible content panels",
    aliases: "tabbed navigation switch",
  },
  IconBox: {
    description: "An icon, heading and description",
    aliases: "symbol benefit",
  },
  Counter: {
    description: "A number with context",
    aliases: "stat statistic metric",
  },
  Badge: {
    description: "A compact label and icon",
    aliases: "tag pill status",
  },
  FeatureCard: {
    description: "A benefit with a call to action",
    aliases: "feature service card",
  },
  Testimonial: {
    description: "A sample review and attribution",
    aliases: "review quote customer rating",
  },
  TestimonialGrid: {
    description: "A responsive collection of reviews",
    aliases: "reviews social proof",
  },
  CallToAction: {
    description: "A clear message and next step",
    aliases: "cta banner callout",
  },
  PricingCard: {
    description: "A display-only plan and benefits",
    aliases: "plan price features",
  },
  FAQSection: {
    description: "A titled question collection",
    aliases: "faq help answers",
  },
  TrustBadgeGroup: {
    description: "A wrapping row of trust signals",
    aliases: "trust security badges",
  },
  AdvancedContainer: {
    description: "Bounded width, height and alignment",
    aliases: "layout advanced wrapper",
  },
  ResponsiveGrid: {
    description: "Columns for each device breakpoint",
    aliases: "layout responsive grid breakpoint",
  },
  FlexLayout: {
    description: "Direction, wrapping and distribution",
    aliases: "layout flexbox row stack",
  },
};
export function matchesWidget(name: string, label: string, query: string) {
  const entry = widgetCatalog[name];
  return `${name} ${label} ${entry?.description ?? ""} ${entry?.aliases ?? ""}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}
