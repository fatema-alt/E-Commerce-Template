import { Suspense } from "react";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { CmsPageContent } from "../components/cms-page-content";
import { HomeSections } from "../components/home-sections";
import { getHomePage } from "../lib/cms";
import {
  fallbackConfig,
  getCategories,
  getFeaturedProducts,
} from "../lib/storefront";
export async function generateMetadata(): Promise<Metadata> {
  try {
  const page = await getHomePage();
  return page
    ? {
        title: page.content.seo?.title || page.content.title,
        description: page.content.seo?.description,
        robots: { index: !page.content.seo?.noIndex },
        ...(page.content.seo?.canonicalUrl
          ? { alternates: { canonical: page.content.seo.canonicalUrl } }
          : {}),
      }
    : {};
  } catch (error) {
    unstable_rethrow(error);
    return { robots: { index: false } };
  }
}
async function Home(props: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = (await props.searchParams) || {};
  const count = typeof sp.count === "string" ? Number(sp.count) : NaN;
  const requestedCount = Number.isSafeInteger(count) && count > 0 ? count : undefined;
  const page = await getHomePage();
  if (page) {
    return <main id="main" className="cms-page">
      <h1 className="sr-only">{page.content.title}</h1>
      <CmsPageContent content={page.content} assets={page.assets} context={{ route: 'home' }} />
    </main>;
  }

  const [allCategories, products] = await Promise.all([
    getCategories(undefined, { includeCounts: true }).catch(() => []),
    getFeaturedProducts().catch(() => []),
  ]);
  const categories = requestedCount
    ? allCategories.slice(0, requestedCount)
    : allCategories;
  return (
    <HomeSections
      blocks={fallbackConfig.home}
      categories={categories}
      products={products}
    />
  );
}
export default function Page(props: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <main id="main" className="container main-content">
          Loading collections…
        </main>
      }
    >
      <Home searchParams={props.searchParams} />
    </Suspense>
  );
}
