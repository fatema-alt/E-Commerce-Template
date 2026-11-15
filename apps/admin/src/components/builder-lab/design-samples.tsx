import { createElement } from "react";
import {
  defaultDesign,
  fontFamilies,
  type DesignTokens,
} from "./design-tokens";
import { designElementCss, designScopeCss } from "./design-rendering";
export function DesignSamples({
  tokens = defaultDesign,
}: {
  tokens?: DesignTokens;
}) {
  const binding = {
    designMode: "global",
    designColor: "auto",
    designBackground: "auto",
    designTypography: "auto",
    designSpacing: "global",
  };
  const css = (id: string, type: string, extra: Record<string, unknown> = {}) =>
    designElementCss(type, { id, ...binding, ...extra }, tokens);
  let layoutCss = "";
  for (const device of ["desktop", "tablet", "mobile"] as const) {
    const l = tokens.layout[device];
    const rules =
      `.ds-samples{padding:${l.sectionPadding}px;gap:${l.gap}px}.ds-samples .ds-container{max-width:${l.container}px}.ds-samples .ds-narrow{max-width:${l.narrow}px}.ds-samples .ds-wide{max-width:${l.wide}px}` +
      [1, 2, 3, 4, 5, 6]
        .map(
          (n) =>
            `.ds-samples .ds-space-${n}{width:${l[`space${n}` as keyof typeof l]}px}`,
        )
        .join("");
    layoutCss +=
      device === "desktop"
        ? rules
        : `@media(max-width:${device === "tablet" ? tokens.responsive.tablet : tokens.responsive.mobile}px){${rules}}`;
  }
  return (
    <div className="lab-design-scope" data-design-active="true">
      <style>
        {designScopeCss(tokens)}
        {layoutCss}
        {`.ds-samples{display:grid;background:${tokens.colors.background};color:${tokens.colors.body};font-family:system-ui;box-sizing:border-box}.ds-samples *{box-sizing:border-box}.ds-samples h1,.ds-samples h2,.ds-samples h3,.ds-samples h4,.ds-samples h5,.ds-samples h6,.ds-samples p{margin:0}.ds-row{display:flex;flex-wrap:wrap;gap:12px;align-items:center}.ds-swatch{padding:12px;width:140px;border:1px solid #cbd5e1;border-radius:8px;background:white;color:#334155;font:12px system-ui}.ds-swatch i{display:block;height:42px;border-radius:4px;margin-bottom:8px}.ds-samples button{cursor:pointer}.ds-card{max-width:360px;min-width:0}.ds-card img{width:100%;height:100px;object-fit:cover;background:#e2e8f0}.ds-space{height:14px;background:${tokens.colors.primary}}.ds-width{width:100%;padding:12px;border:1px dashed ${tokens.colors.border};margin:8px auto}.ds-border-sample{padding:20px;border:${tokens.borders.width}px solid ${tokens.colors[tokens.borders.color as keyof typeof tokens.colors] ?? tokens.custom[tokens.borders.color]};border-radius:${tokens.borders.radius}px;box-shadow:${tokens.borders.shadow === "none" ? "none" : tokens.borders.shadow === "soft" ? "0 4px 14px #0f172a14" : "0 12px 32px #0f172a26"}}`}
      </style>
      <main className="ds-samples" id="tokens-preview">
        <p>DS Mart design samples - no commerce actions</p>
        <section aria-label="Font families">
          <p style={{ fontFamily: fontFamilies[tokens.fonts.primary] }}>
            Primary font: the quick brown fox
          </p>
          <p style={{ fontFamily: fontFamilies[tokens.fonts.secondary] }}>
            Secondary font: the quick brown fox
          </p>
        </section>
        <section aria-label="Color samples" className="ds-row">
          {Object.entries({ ...tokens.colors, ...tokens.custom }).map(
            ([name, color]) => (
              <div className="ds-swatch" key={name}>
                <i style={{ background: color }} />
                {name}
                <br />
                {color}
              </div>
            ),
          )}
        </section>
        <section aria-label="Typography samples">
          {[1, 2, 3, 4, 5, 6].map((level) => (
            <div key={level}>
              <style>
                {css(`sample-h${level}`, "Heading", {
                  level: `h${level}`,
                  designSpacing: "local",
                })}
              </style>
              {createElement(
                `h${level}`,
                { "data-lab-id": `sample-h${level}` },
                `Heading ${level} - Design your storefront`,
              )}
            </div>
          ))}
          {["body", "small"].map((name) => (
            <div key={name}>
              <style>
                {css(`sample-${name}`, "Paragraph", {
                  designTypography: name,
                  designSpacing: "local",
                })}
              </style>
              <p data-lab-id={`sample-${name}`}>
                {name}: Consistent design, across every template.
              </p>
            </div>
          ))}
        </section>
        <section aria-label="Button samples" className="ds-row">
          {Object.keys(tokens.buttons).map((variant) => (
            <span key={variant}>
              <style>
                {css(`sample-button-${variant}`, "Button", {
                  designVariant: variant,
                })}
              </style>
              <button type="button" data-lab-id={`sample-button-${variant}`}>
                {variant} button
              </button>
            </span>
          ))}
        </section>
        <section aria-label="Card samples" className="ds-row">
          {Object.keys(tokens.cards).map((variant) => (
            <article
              key={variant}
              className="ds-card"
              data-lab-id={`sample-card-${variant}`}
            >
              <style>
                {css(`sample-card-${variant}`, "FeatureCard", {
                  designVariant: variant,
                })}
              </style>
              <svg
                role="img"
                aria-label="Sample card illustration"
                viewBox="0 0 240 100"
                style={{
                  width: "100%",
                  height: 100,
                  background: tokens.colors.border,
                  borderRadius:
                    tokens.cards[variant as keyof typeof tokens.cards]
                      .imageRadius,
                }}
              >
                <circle cx="120" cy="50" r="28" fill={tokens.colors.primary} />
              </svg>
              <h3>{variant} card</h3>
              <p>Presentation sample. No product data.</p>
            </article>
          ))}
        </section>
        <section aria-label="Form samples">
          <label className="ds-label" htmlFor="sample-input">
            Sample label
          </label>
          <br />
          <input
            className="ds-input"
            id="sample-input"
            defaultValue="Editable sample input"
          />
        </section>
        <section aria-label="Layout samples">
          <div className="ds-width ds-narrow">Narrow container</div>
          <div className="ds-width ds-container">Global container</div>
          <div className="ds-width ds-wide">Wide container</div>
          <div className="ds-row">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n}>
                Space {n}
                <div className={`ds-space ds-space-${n}`} />
              </div>
            ))}
          </div>
        </section>
        <section className="ds-border-sample">
          Global border, radius and shadow
        </section>
      </main>
    </div>
  );
}
