import { notFound } from "next/navigation";
import { BuilderLab } from "@/components/builder-lab/editor";

export const metadata = {
  title: "Builder Lab",
  robots: { index: false, follow: false },
};
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <BuilderLab />;
}
