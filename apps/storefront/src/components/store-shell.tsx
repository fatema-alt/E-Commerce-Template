"use client";

import Link from "next/link";
import { SearchCombobox } from "./search-combobox";
import { AnnouncementRibbon } from "./store-engagement";
import { ThemeSwitcher } from "./theme-switcher";
import { ShoppingLinks } from "./shopping-actions";
import { BrandLogo } from "./brand-logo";
import { assetSource, safeHref, type CmsConfig, type MenuItem } from "../lib/cms";
import { useLanguage } from "../lib/i18n";

function Menu({ items }: { items: MenuItem[] }) {
  return (
    <ul className="cms-menu">
      {items.map((item) => (
        <li key={item.id}>
          {safeHref(item.href) && (
            <Link href={safeHref(item.href)!}>{item.label}</Link>
          )}
          {item.children?.length ? (
            <details>
              <summary>More: {item.label}</summary>
              <Menu items={item.children} />
            </details>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function Header({ config }: { config: CmsConfig }) {
  const { settings } = config;
  const { t } = useLanguage();
  const menu = config.menus[settings.header?.menuKey || "main"] || [];
  const categoryMenu = settings.header?.categoryMenuKey
    ? config.menus[settings.header.categoryMenuKey]
    : [];

  return (
    <>
      <AnnouncementRibbon
        initial={{
          ...settings,
          announcement:
            settings.announcement ||
            (config.announcement
              ? { enabled: true, text: config.announcement }
              : undefined),
        }}
        initialNow={config.renderedAt || 0}
      />
      <header
        className={`site-header header-${settings.header?.layout || "classic"} tone-${config.tokens.headerStyle || "light"}`}
      >
        <div className="container header-row">
          <Link
            href="/"
            className="wordmark"
            aria-label={`${config.siteName}, homepage`}
          >
            <BrandLogo src={assetSource(config.assets, settings.logoAssetId)} name={config.siteName} />
          </Link>
          {(!settings.header ||
            settings.header.searchPlacement === "header") && <SearchCombobox />}
          <ShoppingLinks />
          <ThemeSwitcher />
        </div>
        {settings.header?.searchPlacement === "below" && (
          <div className="container search-below">
            <SearchCombobox />
          </div>
        )}
        <nav className="container category-nav" aria-label="Store navigation">
          {menu.length ? (
            <Menu items={menu} />
          ) : (
            <>
              <Link href="/shop">{t("nav_shop_all")}</Link>
              <Link href="/categories">{t("nav_categories")}</Link>
              <Link href="/wishlist">{t("nav_wishlist")}</Link>
              <Link href="/track">{t("nav_track")}</Link>
              <Link href="/help">{t("nav_help")}</Link>
            </>
          )}
        </nav>
        {categoryMenu?.length ? (
          <nav
            className="container category-nav"
            aria-label="Product departments"
          >
            <Menu items={categoryMenu} />
          </nav>
        ) : null}
      </header>
    </>
  );
}

export function Footer({ config }: { config: CmsConfig }) {
  const { settings } = config;
  const { t, formatNumber } = useLanguage();
  const phone = settings.contact?.phone || settings.contactWidget?.phone?.number;
  const email = settings.contact?.email || settings.contactWidget?.email?.address;
  const address = settings.contact?.address || "Dhaka, Bangladesh";
  const whatsappRaw = settings.contactWidget?.whatsapp?.enabled
    ? settings.contactWidget.whatsapp.number
    : undefined;
  const whatsappHref = whatsappRaw
    ? `https://wa.me/${whatsappRaw.replace(/[^\d]/g, "")}`
    : undefined;
  const socialAndLegal = [
    ...(settings.socialLinks || []),
    ...(whatsappHref &&
    !(settings.socialLinks || []).some((s) =>
      s.label.toLowerCase().includes("whatsapp"),
    )
      ? [{ label: "WhatsApp Support", href: whatsappHref }]
      : []),
    ...(settings.legalLinks || []),
  ];

  return (
    <footer className={`footer tone-${config.tokens.footerStyle || "light"}`}>
      <div className="container footer-layout">
        <div className="footer-brand-col">
          <Link href="/" className="wordmark footer-wordmark" aria-label={`${config.siteName} homepage`}>
            <BrandLogo src={assetSource(config.assets, settings.logoAssetId)} name={config.siteName} />
          </Link>
          <p className="footer-tagline">{settings.tagline ?? (config.siteName === "DS Mart" ? t("footer_tagline") : config.siteName)}</p>
          <p className="footer-desc">{settings.description ?? (config.siteName === "DS Mart" ? t("footer_desc") : `Shop the latest at ${config.siteName}.`)}</p>
          <div className="footer-contact-list">
            {address && <p>{address}</p>}
            {phone && (
              <p>
                <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>
              </p>
            )}
            {email && (
              <p>
                <a href={`mailto:${email}`}>{email}</a>
              </p>
            )}
          </div>
          <div className="footer-payments" aria-label="Accepted payment methods">
            <span className="footer-pay-pill">bKash</span>
            <span className="footer-pay-pill">Bank Transfer</span>
            <span className="footer-pay-pill">5% Off Prepaid</span>
          </div>
        </div>
        {settings.footer?.columns.map((column, i) => (
          <nav key={i} aria-label={column.title}>
            <h2>{column.title}</h2>
            <Menu items={config.menus[column.menuKey] || []} />
          </nav>
        ))}
        <nav aria-label="Shopping help">
          <h2>{t("footer_customer_care")}</h2>
          <Link href="/help">{t("footer_shopping_help")}</Link>
          <Link href="/contact">{t("footer_contact_us")}</Link>
          <Link href="/track">{t("footer_track_order")}</Link>
          <Link href="/account">{t("footer_your_account")}</Link>
        </nav>
        <nav aria-label={`Explore ${config.siteName}`}>
          <h2>{t("footer_explore")}</h2>
          <Link href="/shop">{t("footer_all_products")}</Link>
          <Link href="/categories">{t("footer_by_category")}</Link>
          <Link href="/wishlist">{t("footer_saved")}</Link>
          <Link href="/cart">{t("footer_bag")}</Link>
        </nav>
        <nav aria-label="Social and legal links">
          <h2>Connect &amp; Policies</h2>
          {socialAndLegal.map((item, i) =>
            safeHref(item.href) ? (
              <Link
                key={i}
                href={safeHref(item.href)!}
                {...(item.href.startsWith("http")
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                {item.label}
              </Link>
            ) : null,
          )}
          <Link href="/policies/returns">Return Policy</Link>
        </nav>
      </div>
      <div className="container footer-bottom">
        <span>
          {settings.footer?.copyright ?? `© ${formatNumber(new Date().getUTCFullYear())} ${config.siteName}. ${t("footer_rights")}`}
        </span>
        <span>{settings.tagline ?? (config.siteName === "DS Mart" ? t("footer_tagline") : config.siteName)}</span>
      </div>
    </footer>
  );
}
