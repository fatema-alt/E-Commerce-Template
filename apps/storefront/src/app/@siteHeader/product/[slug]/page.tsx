import { SiteRegion } from "../../../../components/site-region";
export default async function Region({params}:{params:Promise<{slug:string}>}) { return <SiteRegion region="header" route={{ type: "product", slug: (await params).slug }} />; }
