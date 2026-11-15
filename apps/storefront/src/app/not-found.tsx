import Link from "next/link";
import { getSiteContext } from '../lib/cms-site';
import { PublishedVisualRegion } from '../components/site-region';
export default async function NotFound() {
  const site = await getSiteContext({ route: 'notFound' });
  if (site?.body) return <main id="main" className="cms-page"><PublishedVisualRegion site={site} region="body" /></main>;
  return (
    <main id="main" className="container main-content">
      <h1>Page not found</h1>
      <p>This page or product is no longer available.</p>
      <Link href="/shop" className="primary-button">
        Browse the store
      </Link>
    </main>
  );
}
