import { NextRequest, NextResponse } from 'next/server';
import { visualApiBase } from '@/components/visual-builder/visual-api';
import { UUID } from '@commerce/visual-document';

export async function POST(request: NextRequest) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  if (process.env.CMS_VISUAL_PREVIEW_SESSIONS_ENABLED !== 'true') return NextResponse.json({ message: 'Preview sessions disabled' }, { status: 404, headers });
  const origin = request.headers.get('origin');
  // Next's internal URL may use localhost behind a proxy. Compare the browser's
  // actual origin with configured public origins (or the actual request Host).
  const configured = process.env.ADMIN_ORIGINS?.split(',').map((value) => value.trim()).filter(Boolean);
  let sameOrigin = false;
  try { const url = new URL(origin || ''); sameOrigin = url.origin === origin && ['http:', 'https:'].includes(url.protocol) && (configured?.length ? configured.includes(origin!) : url.host === request.headers.get('host')); } catch { /* Invalid origins fail closed. */ }
  if (!sameOrigin || request.headers.get('x-commerce-admin') !== '1' || request.headers.get('sec-fetch-site') === 'cross-site') return NextResponse.json({ message: 'Forbidden' }, { status: 403, headers });
  const session = request.cookies.get('commerce_admin_session')?.value;
  if (!session) return NextResponse.json({ message: 'Authentication required' }, { status: 401, headers });
  try {
    const reader = request.body?.getReader();
    if (!reader) throw Error('Body required');
    const chunks: Uint8Array[] = []; let size = 0;
    for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > 4096) { await reader.cancel(); return NextResponse.json({ message: 'Request too large' }, { status: 413, headers }); } chunks.push(part.value); }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const response = await fetch(`${visualApiBase}/admin/cms/visual/preview-sessions`, { method: 'POST', headers: { Cookie: `commerce_admin_session=${session}`, 'Content-Type': 'application/json', 'X-Commerce-Admin': '1', Origin: origin! }, body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return NextResponse.json({ message: 'Preview unavailable; save or reload before trying again' }, { status: response.status, headers });
    const grant = await response.json();
    if (!UUID.test(grant.id) || !/^[a-f0-9]{64}$/.test(grant.token) || !['PAGE', 'BUILDER_TEMPLATE'].includes(grant.kind) || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(grant.key) || !Number.isSafeInteger(grant.version)) throw Error('Invalid preview response');
    const query = new URLSearchParams({ grant: grant.id });
    if (body.productId) query.set('productId', body.productId);
    const result = NextResponse.json({ url: `/api/v1/cms/visual-${grant.kind === 'BUILDER_TEMPLATE' ? 'template-' : ''}preview/${grant.key}/${grant.version}?${query}` }, { headers });
    result.cookies.set(`cms_preview_${grant.id}`, grant.token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/v1/cms/', maxAge: 300 });
    return result;
  } catch { return NextResponse.json({ message: 'Preview unavailable' }, { status: 400, headers }); }
}
