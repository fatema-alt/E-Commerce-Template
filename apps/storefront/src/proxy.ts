import { NextResponse, type NextRequest } from 'next/server';

const native = new Set(['account', 'cart', 'categories', 'checkout', 'contact', 'help', 'order-success', 'orders', 'search', 'shop', 'track', 'wishlist', 'api', 'uploads', '_next']);
const key = /^[a-z0-9][a-z0-9_-]{0,63}$/;

// Establish missing/withdrawn status before the streaming root layout flushes.
// This opt-in public preflight never accepts a draft version or an Admin cookie.
export async function proxy(request: NextRequest) {
  if (process.env.CMS_VISUAL_SITE_ENABLED !== 'true' && process.env.CMS_VISUAL_PAGES_ENABLED !== 'true') return NextResponse.next();
  if (!['GET', 'HEAD'].includes(request.method)) return NextResponse.next();
  const path = request.nextUrl.pathname;
  const missing = async () => {
    try {
    // A rewrite's status is replaced when App Router streams its 200 shell.
    // Return the public 404 presentation as a direct response instead. The
    // internal destination comes only from server configuration, never Host or
    // a caller URL, and receives no session cookies/authorization headers.
    const port = /^\d{1,5}$/.test(process.env.PORT ?? '') ? process.env.PORT : '3000';
    const origin = new URL(process.env.STOREFRONT_INTERNAL_ORIGIN || `http://127.0.0.1:${port}`);
    if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/' || (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname)))) throw Error('Configure a trusted internal Storefront origin');
    const upstream = await fetch(new URL('/cms/not-found', origin), { cache: 'no-store', signal: AbortSignal.timeout(8000), redirect: 'error', headers: { Accept: 'text/html' } });
    if (!upstream.ok) throw Error('Not-found presentation unavailable');
    return new NextResponse(upstream.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' } });
    } catch {
      return new NextResponse('<!doctype html><html lang="en"><head><meta name="robots" content="noindex"></head><body><main><h1>Store temporarily unavailable</h1><p>Please try again shortly.</p></main></body></html>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Retry-After': '30' } });
    }
  };
  // This public, noindex presentation route is only a render source; it must
  // bypass preflight to avoid a recursive fetch. It cannot expose draft data.
  if (path === '/cms/not-found') return NextResponse.next();
  const parts = path.split('/').filter(Boolean);
  if (native.has(parts[0]) || path.includes('.')) return NextResponse.next();
  const base = process.env.STOREFRONT_API_BASE_URL?.trim().replace(/\/$/, '') || (process.env.NODE_ENV === 'production' ? 'https://api.dsmart.digislashagency.com/api/v1' : 'http://localhost:4000/api/v1');
  let endpoint: string | null = null;
  const home = parts.length === 0;
  if (home) {
    try {
      const settings = await fetch(`${base}/storefront/cms/SITE_SETTINGS/${process.env.CMS_SETTINGS_KEY || 'default'}`, { cache: 'no-store', signal: AbortSignal.timeout(8000), redirect: 'error' });
      if (settings.ok || settings.status === 404) {
        const configured = settings.ok ? (await settings.json()).content?.homePageKey : undefined;
        const homeKey = configured || process.env.CMS_HOME_KEY || 'home';
        if (typeof homeKey === 'string' && key.test(homeKey)) endpoint = `/storefront/cms/PAGE/${homeKey}`;
      }
    } catch { /* The regular config reader handles outages. */ }
  }
  if (parts.length === 1 && key.test(parts[0])) endpoint = `/storefront/cms/PAGE/${parts[0]}`;
  if (parts.length === 2 && ['product', 'category'].includes(parts[0]) && /^[a-zA-Z0-9_-]{1,180}$/.test(parts[1])) endpoint = `/storefront/${parts[0] === 'product' ? 'products' : 'categories'}/${encodeURIComponent(parts[1])}`;
  if (!endpoint) return NextResponse.next();
  try {
    const response = await fetch(base + endpoint, { cache: 'no-store', signal: AbortSignal.timeout(8000), redirect: 'error' });
    // A CMS failure is not evidence that a document is absent. Let the normal
    // reader present its controlled unavailable state rather than inventing 404.
    if ((!home && response.status === 404) || response.status === 410) return await missing();
  } catch { /* Normal readers retain their existing outage handling. */ }
  return NextResponse.next();
}
export const config = { matcher: ['/((?!api|_next|uploads|favicon.ico|robots.txt|sitemap.xml).*)'] };
