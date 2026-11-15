import { VisualEditor } from "@/components/visual-builder/editor";
export const metadata = {
  title: "Visual CMS Editor",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  return <VisualEditor pageKey={key} />;
}
