import { revalidatePath } from 'next/cache';
import { validateRevalidation } from '../../../lib/cms-revalidation';
const recent = new Map<string, number>();

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!process.env.CMS_REVALIDATION_SECRET || process.env.CMS_REVALIDATION_SECRET.length < 32) return new Response(null, { status: 404, headers });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400, headers });
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength; if (size > 8192) { await reader.cancel(); return new Response(null, { status: 413, headers }); } chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  let event;
  try { event = validateRevalidation(new TextDecoder('utf-8', { fatal: true }).decode(bytes), request.headers.get('x-cms-timestamp'), request.headers.get('x-cms-signature'), process.env.CMS_REVALIDATION_SECRET); }
  catch { return new Response(null, { status: 401, headers }); }
  const now = Date.now();
  for (const [key, expires] of recent) if (expires <= now) recent.delete(key);
  const identity = `${event.sequence}:${event.kind}:${event.key}:${event.action}`;
  if (recent.has(identity)) return Response.json({ sequence: event.sequence, invalidated: true }, { headers });
  if (recent.size >= 60) return new Response(null, { status: 429, headers: { ...headers, 'Retry-After': '60' } });
  // Conservative dependency invalidation: a page may be the configured homepage;
  // global/release changes also affect metadata, layouts and every route.
  if (event.kind === 'PAGE') { revalidatePath('/' + event.key); revalidatePath('/'); revalidatePath('/sitemap.xml'); }
  else revalidatePath('/', 'layout');
  recent.set(identity, now + 60000);
  return Response.json({ sequence: event.sequence, invalidated: true }, { headers });
}
