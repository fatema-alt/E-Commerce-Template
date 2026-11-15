import { cookies } from "next/headers";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { NativeVisualPreview } from "@/lib/visual-commerce-preview";
import { loadVisualPreview } from "@/lib/visual-preview";

export const metadata = { title: "Authenticated visual draft preview", robots: { index: false, follow: false } };
export default async function Preview({ params, searchParams }: { params: Promise<{ key: string; version: string }>; searchParams: Promise<{ productId?: string; grant?: string }> }) {
  await connection();
  const { key, version } = await params;
  const { productId, grant } = await searchParams;
  const row = await loadVisualPreview(key, Number(version), (await cookies()).toString(), 'pages', grant, productId).catch(() => null);
  if (!row) notFound();

  return <div style={{ position: "fixed", inset: 0, background: "white", overflow: "auto", zIndex: 100 }}>
    <NativeVisualPreview document={row.content} design={row.design} assets={row.assets} productId={productId} />
  </div>;
}
