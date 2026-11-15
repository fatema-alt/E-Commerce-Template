import { authenticatedFetch } from '@/lib/authenticated-fetch';
import { validateTemplate, validateSiteDesign, validateSiteRelease } from '@commerce/visual-document/site';
import { UUID } from '@commerce/visual-document';
import { visualApiBase, VisualApiError } from './visual-api';
import { checkedAssets } from './editor-document';

export type SiteKind = 'templates' | 'designs' | 'releases';
export async function siteRequest(path: string, method = 'GET', body?: unknown): Promise<unknown> {
  let response: Response;
  try { response = await authenticatedFetch(`${visualApiBase}/admin/cms/visual/site/${path}`, { method, cache: 'no-store', signal: AbortSignal.timeout(15000), headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); }
  catch { throw new VisualApiError(0, 'Connection interrupted. Reload and reconcile before retrying a write.'); }
  if (!response.ok) throw new VisualApiError(response.status, response.status === 409 ? 'Revision conflict. Local edits are retained; reload explicitly.' : `Site request failed (${response.status}). Site management requires an enabled API and Admin authorization.`);
  try { return await response.json(); } catch { throw new VisualApiError(0, 'Invalid acknowledgement. Reload before retrying a write.'); }
}
function record(value: unknown): Record<string, unknown> { if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid site response'); return value as Record<string, unknown>; }
export function siteDocument(kind: SiteKind, value: unknown) { return kind === 'templates' ? validateTemplate(value) : kind === 'designs' ? validateSiteDesign(value) : validateSiteRelease(value); }
export function siteLoaded(kind: SiteKind, value: unknown) {
  const result = record(value), latest = record(result.latestVersion);
  if (typeof result.documentId !== 'string' || !UUID.test(result.documentId) || !Number.isSafeInteger(result.revision) || Number(result.revision) < 1 || Number(result.revision) > 2147483646 || !Number.isSafeInteger(latest.version) || Number(latest.version) < 1 || typeof latest.versionId !== 'string' || !UUID.test(latest.versionId) || typeof latest.contentHash !== 'string' || !latest.contentHash) throw Error('Invalid site revision metadata');
  const dependencies: Record<string, number> = {};
  if (!Array.isArray(result.dependencies) || result.dependencies.length > 65) throw Error('Invalid dependency projection');
  for (const entry of result.dependencies) {
    const dependency = record(entry);
    if (typeof dependency.documentId !== 'string' || !UUID.test(dependency.documentId) || Object.hasOwn(dependencies, dependency.documentId) || !Number.isSafeInteger(dependency.revision) || Number(dependency.revision) < 1) throw Error('Invalid dependency revision');
    dependencies[dependency.documentId] = Number(dependency.revision);
  }
  return { previewSessionsEnabled: !!result.capabilities && record(result.capabilities).previewSessions === true, autosaveEnabled: !!result.capabilities && record(result.capabilities).autosave === true, retrySafe: !!result.capabilities && record(result.capabilities).retrySafe === true, commerceEnabled: !!result.capabilities && record(result.capabilities).commerce === true, documentId: result.documentId, revision: Number(result.revision), version: Number(latest.version), versionId: latest.versionId, contentHash: String(latest.contentHash), content: siteDocument(kind, result.content), assets: checkedAssets(result.assets), dependencies, publishedVersion: typeof result.publishedVersion === 'number' ? result.publishedVersion : null, scheduledAt: typeof result.scheduledAt === 'string' ? result.scheduledAt : null };
}
export type SiteLoaded = ReturnType<typeof siteLoaded>;
export function uncertainWrite(error: unknown) { return !(error instanceof VisualApiError) || error.status === 0 || error.status === 409 || error.status === 401 || error.status === 403 || error.status >= 500; }
