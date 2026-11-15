import { SiteRegion } from "../../../../components/site-region";
export default async function Region({params}:{params:Promise<{slug:string}>}) { return <SiteRegion region="footer" route={{ type: "category", slug: (await params).slug }} />; }
