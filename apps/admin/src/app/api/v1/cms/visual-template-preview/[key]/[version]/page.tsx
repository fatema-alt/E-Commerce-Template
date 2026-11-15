import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { NativeVisualPreview } from '@/lib/visual-commerce-preview';
import { loadVisualPreview } from '@/lib/visual-preview';
export const metadata = { title: 'Authenticated template preview', robots: { index: false, follow: false } };
export default async function Preview({ params, searchParams }: { params: Promise<{ key: string; version: string }>; searchParams: Promise<{ productId?: string }> }) {
  await connection();
  const { key, version } = await params;
  const row = await loadVisualPreview(key, Number(version), (await cookies()).toString(), 'templates').catch(() => null);
  if (!row) notFound();
  const { productId } = await searchParams;
  return <div style={{ position: 'fixed', inset: 0, overflow: 'auto', background: 'white', zIndex: 100 }}><NativeVisualPreview document={row.content} design={row.design} assets={row.assets} productId={productId} /></div>;
}
