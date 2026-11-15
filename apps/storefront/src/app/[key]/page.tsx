import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { getCmsPage } from "../../lib/cms";
import { CmsPageContent } from "../../components/cms-page-content";
type Props = { params: Promise<{ key: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
  const page = await getCmsPage((await params).key);
  if (!page) return {};
  const { title, seo } = page.content;
  return {
    title: seo?.title || title,
    description: seo?.description,
    robots: { index: !seo?.noIndex },
    ...(seo?.canonicalUrl
      ? { alternates: { canonical: seo.canonicalUrl } }
      : {}),
  };
  } catch (error) {
    unstable_rethrow(error);
    return { robots: { index: false } };
  }
}
async function Content({ params }: Props) {
  const page = await getCmsPage((await params).key);
  if (!page) notFound();
  return (
    <main id="main" className="cms-page">
      <CmsPageContent content={page.content} assets={page.assets} showTitle context={{ route: 'customPage', pageKey: (await params).key }} />
    </main>
  );
}
export default function Page(props: Props) {
  return (
    <Suspense
      fallback={
        <main id="main" className="container main-content">
          Loading page…
        </main>
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
