import Link from "next/link";
import type { Metadata } from "next";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { Hanken_Grotesk, Hind_Siliguri } from "next/font/google";
import { assetSource, getCmsConfig, type CmsConfig } from "../lib/cms";
import { fallbackConfig } from "../lib/storefront";
import { unstable_rethrow } from "next/navigation";
import { Footer, Header } from "../components/store-shell";
import { CartDrawer } from "../components/cart-drawer";
import { StoreBenefits } from "../components/store-benefits";
import { themeScript } from "../lib/theme-init";
import { connection } from "next/server";
import { FloatingContact } from "../components/store-engagement";
import { StoreAnalytics } from "../components/store-analytics";
import { GtmHeadScript, GtmNoScript } from "../components/gtm-scripts";
import { resolveTrackingConfig } from "../lib/tracking";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const config = await getCmsConfig();
    const { settings, siteName } = config;
    const description = settings.description ?? settings.tagline ?? (siteName === "DS Mart" ? "Shop electronics, fashion, home essentials and more at DS Mart. Shop smart. Live smart." : `Shop the latest at ${siteName}.`);
    const favicon = assetSource(config.assets, settings.faviconAssetId);
    return {
      title: { default: settings.tagline ? `${siteName} | ${settings.tagline}` : siteName, template: `%s | ${siteName}` },
      description, applicationName: siteName,
      openGraph: { siteName, description },
      icons: { icon: favicon || "/brand/icon.svg", apple: favicon || "/brand/ds-symbol.png" },
    };
  } catch (error) {
    unstable_rethrow(error);
    return { title: "Store temporarily unavailable", robots: { index: false } };
  }
}

const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken", display: "swap" });
const hindSiliguri = Hind_Siliguri({
  weight: ["400", "500", "600", "700"],
  subsets: ["bengali", "latin"],
  variable: "--font-hind",
  display: "swap",
});
const fonts: Record<string, string> = {
  system: "system-ui, sans-serif",
  sans: "Arial, sans-serif",
  serif: "Georgia, serif",
};
function contrastingInk(hex: string): string {
  const clean = hex.trim().replace(/^#/, "");
  const full = clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return "#10140a";
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.42 ? "#10140a" : "#ffffff";
}
async function StoreFrame({ children, siteHeader, siteFooter }: { children: ReactNode; siteHeader?: ReactNode; siteFooter?: ReactNode }) {
  await connection();
  let config: CmsConfig;
  let unavailable = false;
  try {
    config = await getCmsConfig();
  } catch (error) {
    unstable_rethrow(error);
    unavailable = true;
    config = { ...fallbackConfig, settings: {}, tokens: {}, menus: {}, assets: [] };
  }
  const t = config.tokens;
  const vars = {
    "--cms-ink": config.theme.foreground,
    "--cms-ink-2": t.text || config.theme.foreground,
    "--cms-muted": t.muted || "#60738A",
    "--lime": config.theme.primary,
    "--cms-lime-ink": contrastingInk(config.theme.primary),
    "--cms-bg-a": t.accent || config.theme.background,
    "--cms-bg-b": config.theme.surface,
    "--cms-bg-c": config.theme.background,
    "--cms-glass-solid": config.theme.surface,
    "--cms-glass": config.theme.surface,
    "--cms-line": config.theme.border,
    "--r-md": `${t.radius ?? 16}px`,
    "--r-lg": `${Number(t.radius ?? 16) * 1.5}px`,
    "--r-xl": `${Number(t.radius ?? 16) * 2}px`,
    "--gap": `${Number(t.spacing ?? 8) * 2}px`,
    "--body-size": `${t.bodyFontSize ?? 16}px`,
    "--heading-size": `${t.headingFontSize ?? 40}px`,
    "--font-sans": fonts[String(t.fontFamily)] || "var(--font-hanken), var(--font-hind), system-ui, sans-serif",
    "--heading-font": fonts[String(t.headingFontFamily)] || "inherit",
    "--secondary": t.secondary || config.theme.primary,
  } as CSSProperties;
  const trackingConfig = resolveTrackingConfig(config.settings.tracking);
  return (
    <div
      lang="en"
      style={vars}
      className={`storefront button-${t.buttonStyle || "solid"} card-${t.productCardStyle || "bordered"} layout-${t.layoutPreset || "balanced"}`}
    >
      <GtmHeadScript config={trackingConfig} />
      <GtmNoScript config={trackingConfig} />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {unavailable ? <Header config={config} /> : siteHeader ?? <Header config={config} />}
      <CartDrawer />
      <StoreAnalytics tracking={trackingConfig} />
      {unavailable ? <main id="main" className="container main-content"><div className="shop-panel store-unavailable"><p className="eyebrow">{config.siteName}</p><h1>We’ll be right back.</h1><p>Our store is temporarily unavailable. Please try again shortly.</p><Link className="primary-button" href="/">Try again</Link><Link className="secondary-button" href="/help">Shopping help</Link></div></main> : children}
      <StoreBenefits />
      {unavailable ? <Footer config={config} /> : siteFooter ?? <Footer config={config} />}
      <FloatingContact initial={config.settings} />
    </div>
  );
}
export default function RootLayout({ children, siteHeader, siteFooter }: { children: ReactNode; siteHeader: ReactNode; siteFooter: ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${hindSiliguri.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Suspense
          fallback={
            <main className="container main-content" role="status">
              Loading store…
            </main>
          }
        >
          <StoreFrame siteHeader={siteHeader} siteFooter={siteFooter}>{children}</StoreFrame>
        </Suspense>
      </body>
    </html>
  );
}
