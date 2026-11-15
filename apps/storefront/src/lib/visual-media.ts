import { UUID } from '@commerce/visual-document';
import { imageUrl, resolveApiBaseUrl } from './storefront';

export function visualMediaDelivery(id: string, value: string | null | undefined) {
  if (!UUID.test(id)) throw Error('Invalid persistent media identity');
  const url = imageUrl(value); if (!url) throw Error('Published visual media unavailable');
  if (url.startsWith('http://')) {
    if (process.env.NODE_ENV === 'production') throw Error('HTTPS media delivery is required');
    const parsed = new URL(url), api = new URL(resolveApiBaseUrl());
    if (parsed.origin !== api.origin || !parsed.pathname.startsWith('/uploads/cms/') || parsed.username || parsed.password || parsed.search || parsed.hash) throw Error('Untrusted development media delivery');
    parsed.hash = `cms-asset=${id}`; return parsed.toString();
  }
  return url;
}
export function trustedDevelopmentMedia(url: string) {
  if (process.env.NODE_ENV === 'production') return false;
  try { const parsed = new URL(url); return parsed.protocol === 'http:' && parsed.origin === new URL(resolveApiBaseUrl()).origin && parsed.pathname.startsWith('/uploads/cms/') && !parsed.username && !parsed.password && !parsed.search && /^#cms-asset=([a-f0-9-]{36})$/i.test(parsed.hash) && UUID.test(parsed.hash.slice(11)); }
  catch { return false; }
}
