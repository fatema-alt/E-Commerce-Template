import { versionResponse, visualApiBase } from "@/components/visual-builder/visual-api";
import { validateTemplate } from '@commerce/visual-document/site';
import { validateDesign } from '@commerce/visual-document/design';

export const visualPreviewPrefix = "/api/v1/cms/visual-preview/";
export const templatePreviewPrefix = "/api/v1/cms/visual-template-preview/";
export function previewIdentity(path: string) {
  const match = /^\/api\/v1\/cms\/visual-(?:template-)?preview\/([a-z0-9][a-z0-9_-]{0,63})\/([1-9]\d{0,9})$/.exec(path);
  if (!match || Number(match[2]) > 2147483646) throw Error("Invalid preview address");
  return { key: match[1], version: Number(match[2]), kind: path.startsWith(templatePreviewPrefix) ? 'templates' as const : 'pages' as const };
}
export async function loadVisualPreview(key: string, version: number, cookie: string, kind: 'pages' | 'templates' = 'pages', grant?: string, productId?: string) {
  previewIdentity(`${visualPreviewPrefix}${key}/${version}`);
  const session = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("commerce_admin_session="));
  if (!session) throw Error("Preview requires an authenticated session");
  let pinnedDesign: unknown = undefined;
  if (process.env.CMS_VISUAL_PREVIEW_SESSIONS_ENABLED === 'true') {
    if (!grant || !/^[a-f0-9-]{36}$/i.test(grant)) throw Error('Preview grant required');
    const token = cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith(`cms_preview_${grant}=`))?.split('=')[1];
    if (!token || !/^[a-f0-9]{64}$/.test(token)) throw Error('Preview grant required');
    const access = await fetch(`${visualApiBase}/admin/cms/visual/preview-sessions/${grant}`, { headers: { Cookie: session, 'X-CMS-Preview-Token': token }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!access.ok) throw Error('Preview expired or unavailable');
    const scope = await access.json();
    if (scope.kind !== (kind === 'pages' ? 'PAGE' : 'BUILDER_TEMPLATE') || scope.key !== key || scope.version !== version || (scope.productId || undefined) !== (productId || undefined)) throw Error('Preview scope mismatch');
    pinnedDesign = scope.design;
  }
  const response = await fetch(`${visualApiBase}/admin/cms/visual/${kind === 'templates' ? 'site/templates' : 'pages'}/${key}/versions/${version}`, {
    headers: { Cookie: session }, cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error("Preview unavailable");
  const value = await response.json();
  const row = versionResponse({ ...value, content: kind === 'templates' ? validateTemplate(value.content).document : value.content });
  let design = null;
  if (pinnedDesign !== undefined) {
    design = pinnedDesign === null ? null : validateDesign(pinnedDesign);
  } else if (kind === 'templates' || value.siteDesignEnabled === true) {
    const current = await fetch(`${visualApiBase}/storefront/cms/site/render-context?route=home`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!current.ok) throw Error('Published design unavailable');
    const projection = await current.json();
    if (projection !== null && projection.design !== null) design = validateDesign(projection.design);
  }
  return { ...row, design };
}
