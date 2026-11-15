import { PublishedVisualDocument } from "./visual-commerce/document";
import type { CmsPage, Asset } from "../lib/cms";
import { CmsSections } from "./cms-sections";
import { getSiteContext } from "../lib/cms-site";
import type { SiteContext } from "@commerce/visual-document/site";
import { PublishedVisualRegion } from "./site-region";

export async function CmsPageContent({ content, assets, showTitle = false, context }: {
  content: CmsPage; assets: Asset[]; showTitle?: boolean; context?: SiteContext;
}) {
  const site = context ? await getSiteContext(context) : null;
  if (site?.body) return <PublishedVisualRegion site={site} region="body" context={context} />;
  if ("format" in content) {
    return <PublishedVisualDocument document={content} assets={assets} design={site?.design ?? undefined} context={context} />;
  }
  return <>
    {showTitle && <div className="container"><h1>{content.title}</h1></div>}
    <CmsSections sections={content.sections} assets={assets} />
  </>;
}
