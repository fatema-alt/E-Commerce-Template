import { SiteRegion } from "../../../components/site-region";
export default async function Region({params}:{params:Promise<{key:string}>}) { return <SiteRegion region="footer" route={{ type: "customPage", key: (await params).key }} />; }
