import { notFound } from "next/navigation";
import { DesignSystemLab } from "@/components/builder-lab/design-workspace";
export const metadata = {
  title: "DS Mart Design System Lab",
  robots: { index: false, follow: false },
};
export default function DesignPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <DesignSystemLab />;
}
