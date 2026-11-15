import type { Data } from "@puckeditor/core";
import type { VisualDocument } from "@commerce/visual-document";
import { AssetCatalog, editorCanonical, editorData } from "./editor-document";
import {
  loadResponse,
  saveResponse,
  versionResponse,
  VisualApiError,
} from "./visual-api";

type Request = (
  path: string,
  method?: string,
  body?: unknown,
) => Promise<unknown>;
function fingerprint(document: VisualDocument) {
  return JSON.stringify(document, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
        )
      : value,
  );
}
export class VisualDraftSession {
  data: Data;
  document: VisualDocument;
  revision: number;
  version: number;
  readonly lifecycleEnabled: boolean;
  readonly siteDesignEnabled: boolean;
  readonly commerceEnabled: boolean;
  readonly autosaveEnabled: boolean;
  readonly retrySafe: boolean;
  readonly previewSessionsEnabled: boolean;
  private pending: { submitted: VisualDocument; revision: number; id: string; reason: 'manual' | 'autosave' } | null = null;
  retryAvailable = false;
  private saved: string;
  busy: "save" | "restore" | "lifecycle" | null = null;
  blocked = false;
  error = "";
  tick = 0;
  private listeners = new Set<() => void>();
  constructor(
    readonly key: string,
    loaded: ReturnType<typeof loadResponse>,
    readonly assets: AssetCatalog,
    private request: Request,
  ) {
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(key))
      throw Error("Invalid visual page key");
    const initial = editorData(loaded.content, assets);
    this.document = initial.canonical;
    this.data = initial.data;
    this.revision = loaded.revision;
    this.version = loaded.version;
    this.lifecycleEnabled = loaded.lifecycleEnabled === true;
    this.siteDesignEnabled = loaded.siteDesignEnabled === true;
    this.commerceEnabled = loaded.commerceEnabled === true;
    this.autosaveEnabled = loaded.autosaveEnabled === true;
    this.retrySafe = loaded.retrySafe === true;
    this.previewSessionsEnabled = loaded.previewSessionsEnabled === true;
    this.saved = loaded.revision === 0 ? "" : fingerprint(this.document);
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.tick;
  private emit() {
    this.tick++;
    for (const listener of this.listeners) listener();
  }
  private canonical() {
    return editorCanonical(this.data, this.document, this.assets);
  }
  get dirty() {
    try {
      return fingerprint(this.canonical()) !== this.saved;
    } catch {
      return true;
    }
  }
  get status() {
    return this.busy === "save"
      ? "Saving…"
      : this.busy === "restore"
        ? "Restoring…"
        : this.busy === "lifecycle"
          ? "Updating publication…"
        : this.blocked
          ? "Reload required"
          : this.dirty
            ? "Unsaved changes"
            : "Saved to CMS";
  }
  change = (data: Data) => {
    this.data = data;
    if (!this.blocked) this.error = '';
    this.emit();
  };
  title = (title: string) => {
    this.document = { ...this.document, title };
    if (!this.blocked) this.error = '';
    this.emit();
  };
  private fail(error: unknown, writeAttempted: boolean) {
    this.error =
      error instanceof Error ? error.message : "Visual CMS operation failed";
    if (this.error === "Explicit persistent media mapping required")
      this.error =
        "Select a persistent CMS asset for every required media field.";
    // A failed write acknowledgement or conflict never triggers a blind retry.
    this.blocked =
      writeAttempted &&
      (!(error instanceof VisualApiError) ||
        error.status === 0 ||
        error.status === 409 ||
        error.status >= 500 ||
        error.status === 401 ||
        error.status === 403);
  }
  save = async (data: Data, reason: 'manual' | 'autosave' = 'manual') => {
    if (this.busy || this.blocked)
      throw Error("Finish the current operation or reload first.");
    this.data = data;
    let attempted = false;
    try {
      const submitted = this.canonical();
      if (reason === 'autosave' && !this.dirty) return;
      this.pending = { submitted, revision: this.revision, id: this.retrySafe ? crypto.randomUUID() : '', reason };
      this.busy = "save";
      this.error = "";
      this.emit();
      attempted = true;
      const ack = saveResponse(
        await this.request(`${this.key}/draft`, "PUT", {
          content: submitted,
          expectedRevision: this.revision,
          ...(this.retrySafe ? { operationId: this.pending.id, reason } : {}),
        }),
        this.revision,
      );
      this.revision = ack.revision;
      this.version = ack.version;
      this.saved = fingerprint(submitted);
      this.pending = null;
      this.retryAvailable = false;
    } catch (error) {
      this.fail(error, attempted);
      this.retryAvailable = !!this.pending && this.retrySafe && attempted && (error instanceof VisualApiError ? error.status === 0 || error.status >= 500 : true);
      if (!this.retryAvailable) this.pending = null;
      throw error;
    } finally {
      this.busy = null;
      this.emit();
    }
  };
  retry = async () => {
    if (!this.retryAvailable || !this.pending || this.busy) throw Error('No retryable save');
    const operation = this.pending;
    this.busy = 'save'; this.emit();
    try {
      const ack = saveResponse(await this.request(`${this.key}/draft`, 'PUT', { content: operation.submitted, expectedRevision: operation.revision, operationId: operation.id, reason: operation.reason }), operation.revision);
      this.revision = ack.revision; this.version = ack.version; this.saved = fingerprint(operation.submitted);
      this.pending = null; this.retryAvailable = false; this.blocked = false; this.error = '';
    } catch (error) {
      this.fail(error, true);
      this.retryAvailable = error instanceof VisualApiError ? error.status === 0 || error.status >= 500 : true;
      if (!this.retryAvailable) this.pending = null;
      throw error;
    } finally { this.busy = null; this.emit(); }
  };
  restore = async (sourceVersion: number) => {
    if (this.busy || this.blocked)
      throw Error("Finish the current operation or reload first.");
    this.busy = "restore";
    this.error = "";
    this.emit();
    let acknowledged = false;
    try {
      const ack = saveResponse(
        await this.request(`${this.key}/restore`, "POST", {
          sourceVersion,
          expectedRevision: this.revision,
        }),
        this.revision,
      );
      acknowledged = true;
      const row = versionResponse(
        await this.request(`${this.key}/versions/${ack.version}`),
      );
      if (row.versionId !== ack.versionId)
        throw Error("Restored snapshot changed unexpectedly. Reload required.");
      this.assets.add(row.assets);
      const restored = editorData(row.content, this.assets);
      this.data = restored.data;
      this.document = restored.canonical;
      this.revision = ack.revision;
      this.version = ack.version;
      this.saved = fingerprint(row.content);
    } catch (error) {
      this.fail(error, true);
      if (acknowledged) this.blocked = true;
      throw error;
    } finally {
      this.busy = null;
      this.emit();
    }
  };
  lifecycle = async (action: "publish" | "rollback" | "schedule" | "unpublish" | "cancel-schedule", version = this.version, scheduledAt?: string) => {
    if (this.busy || this.blocked || this.dirty || !this.lifecycleEnabled)
      throw Error("Save and reconcile the draft before changing publication.");
    this.busy = "lifecycle";
    this.error = "";
    this.emit();
    try {
      const result = await this.request(`${this.key}/${action}`, "POST", {
        expectedRevision: this.revision,
        ...(["publish", "rollback", "schedule"].includes(action) ? { version } : {}),
        ...(action === "schedule" ? { scheduledAt } : {}),
      }) as Record<string, unknown>;
      if (!result || result.revision !== this.revision + 1 ||
        (["publish", "rollback"].includes(action) && result.publishedVersion !== version) ||
        (action === "schedule" && result.version !== version))
        throw new VisualApiError(0, "Invalid publication acknowledgement. Reload before retrying.");
      this.revision++;
    } catch (error) {
      this.fail(error, true);
      throw error;
    } finally {
      this.busy = null;
      this.emit();
    }
  };
}
