import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Render } from "@puckeditor/core/rsc";
import { labConfig } from "@/components/builder-lab/config";
import { deserializeDesignPreview } from "@/components/builder-lab/design-preview";
import { DesignSamples } from "@/components/builder-lab/design-samples";
import { serializeDesign } from "@/components/builder-lab/design-tokens";
import { themeConfig } from "@/components/builder-lab/theme-config";
import {
  composeThemeDocument,
  deserializeThemePreview,
} from "@/components/builder-lab/theme-document";
import { fixtureContexts } from "@/components/builder-lab/theme-config";
import { deserializeDocument } from "@/components/builder-lab/document";
import { labSession, readLabPreview } from "@/lib/builder-lab-server";

export const metadata = {
  title: "Builder Lab server preview",
  robots: { index: false, follow: false },
};
export default async function Preview({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  await connection();
  const user = await labSession((await cookies()).toString()).catch(() => null);
  if (!user) notFound();
  const document = readLabPreview((await params).token, user.id);
  if (!document) notFound();
  const design =
    JSON.parse(document).format === "ds-mart-design-preview"
      ? deserializeDesignPreview(document)
      : null;
  if (design) {
    const theme =
      design.kind === "theme" ? deserializeThemePreview(design.content) : null;
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          overflow: "auto",
          background: "white",
          zIndex: 100,
        }}
      >
        {theme && (
          <div className="lab-theme-context">
            {fixtureContexts[theme.context].label} · Conditions applied · Global
            design preview
          </div>
        )}
        {design.kind === "samples" ? (
          <DesignSamples tokens={design.tokens} />
        ) : (
          <Render
            config={theme ? themeConfig : labConfig}
            data={
              theme
                ? composeThemeDocument(
                    theme.workspace,
                    theme.activeId,
                    theme.context,
                  )
                : deserializeDocument(design.content)
            }
            metadata={{
              designSystem: serializeDesign(design.tokens),
              ...(theme ? { themeContext: theme.context } : {}),
            }}
          />
        )}
      </div>
    );
  }
  const theme =
    JSON.parse(document).format === "ds-mart-theme-preview"
      ? deserializeThemePreview(document)
      : null;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        overflow: "auto",
        background: "white",
      }}
    >
      {theme ? (
        <>
          <div className="lab-theme-context">
            {fixtureContexts[theme.context].label} · Conditions applied · Design
            placeholders only
          </div>
          <div className="lab-theme-region">
            <Render
              config={themeConfig}
              data={composeThemeDocument(
                theme.workspace,
                theme.activeId,
                theme.context,
              )}
              metadata={{ themeContext: theme.context }}
            />
          </div>
        </>
      ) : (
        <Render config={labConfig} data={deserializeDocument(document)} />
      )}
    </div>
  );
}
