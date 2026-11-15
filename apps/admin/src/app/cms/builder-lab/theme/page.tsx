import { notFound } from "next/navigation";
import { ThemeBuilderLab } from "@/components/builder-lab/theme-manager";
export const metadata = {
  title: "Theme Builder Lab",
  robots: { index: false, follow: false },
};
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ThemeBuilderLab />;
}
