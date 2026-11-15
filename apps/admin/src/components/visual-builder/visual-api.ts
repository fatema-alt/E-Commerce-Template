import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { validateVisualDocument } from "@commerce/visual-document";
import { checkedAssets } from "./editor-document";
export const visualApiBase = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"
).replace(/\/$/, "");
export class VisualApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function visualRequest(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await authenticatedFetch(
      `${visualApiBase}/admin/cms/visual/pages/${path}`,
      {
        method,
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers:
          body === undefined ? {} : { "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
    );
  } catch {
    throw new VisualApiError(
      0,
      "Connection interrupted. Reload and reconcile before retrying a write.",
    );
  }
  if (!response.ok)
    throw new VisualApiError(
      response.status,
      response.status === 409
        ? "Revision or format conflict. Local edits are retained. Reload explicitly before saving again."
        : response.status === 401 || response.status === 403
          ? "Your session does not permit visual editing."
          : response.status === 413
            ? "The document request is too large."
            : `Visual CMS request failed (${response.status}).`,
    );
  try {
    return await response.json();
  } catch {
    throw new VisualApiError(
      0,
      "Invalid server acknowledgement. Reload before retrying a write.",
    );
  }
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Invalid Visual CMS response");
  return value as Record<string, unknown>;
}
export function versionResponse(value: unknown) {
  const result = object(value);
  if (
    !Number.isSafeInteger(result.version) ||
    Number(result.version) < 1 ||
    typeof result.versionId !== "string" ||
    typeof result.contentHash !== "string"
  )
    throw Error("Invalid version response");
  return {
    version: Number(result.version),
    versionId: result.versionId,
    contentHash: result.contentHash,
    content: validateVisualDocument(result.content),
    assets: checkedAssets(result.assets),
  };
}
export function loadResponse(value: unknown) {
  const result = object(value),
    latest = object(result.latestVersion);
  if (!Number.isSafeInteger(result.revision) || Number(result.revision) < 0)
    throw Error("Invalid document revision");
  return {
    ...versionResponse({
      ...latest,
      content: result.content,
      assets: result.assets,
    }),
    revision: Number(result.revision),
    lifecycleEnabled: !!result.capabilities && object(result.capabilities).publish === true,
    siteDesignEnabled: !!result.capabilities && object(result.capabilities).siteDesign === true,
    commerceEnabled: !!result.capabilities && object(result.capabilities).commerce === true,
    autosaveEnabled: !!result.capabilities && object(result.capabilities).autosave === true,
    retrySafe: !!result.capabilities && object(result.capabilities).retrySafe === true,
      previewSessionsEnabled: !!result.capabilities && object(result.capabilities).previewSessions === true,
  };
}
export function saveResponse(value: unknown, expected: number) {
  const result = object(value);
  if (
    result.revision !== expected + 1 ||
    !Number.isSafeInteger(result.version) ||
    Number(result.version) < 1 ||
    typeof result.versionId !== "string" ||
    typeof result.contentHash !== "string"
  )
    throw new VisualApiError(
      0,
      "Invalid save acknowledgement. Reload before retrying.",
    );
  return {
    revision: expected + 1,
    version: Number(result.version),
    versionId: result.versionId,
  };
}
export type VersionItem = {
  version: number;
  versionId: string;
  createdAt: string;
};
export function historyResponse(value: unknown) {
  const result = object(value);
  if (
    !Array.isArray(result.items) ||
    result.items.length > 100 ||
    !Number.isSafeInteger(result.total) ||
    Number(result.total) < 0
  )
    throw Error("Invalid history response");
  const items = result.items.map((item) => {
    const row = object(item);
    if (
      !Number.isSafeInteger(row.version) ||
      Number(row.version) < 1 ||
      typeof row.versionId !== "string" ||
      typeof row.createdAt !== "string"
    )
      throw Error("Invalid history item");
    return {
      version: Number(row.version),
      versionId: row.versionId,
      createdAt: row.createdAt,
    };
  });
  return { items, total: Number(result.total) };
}
