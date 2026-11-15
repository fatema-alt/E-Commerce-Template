"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Render } from "@puckeditor/core";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "@/lib/auth-context";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { LabDocumentEditor } from "../builder-lab/editor";
import {
  AssetCatalog,
  checkedAssets,
  editorData,
  type VisualAsset,
} from "./editor-document";
import { productionConfig } from "./config";
import { UUID } from '@commerce/visual-document';
import { VisualDraftSession } from "./persistence";
import {
  historyResponse,
  loadResponse,
  versionResponse,
  visualApiBase,
  VisualApiError,
  visualRequest,
  type VersionItem,
} from "./visual-api";
import "./editor.css";
import { PersistentImageUpload } from "./media-upload";
import { usePublishedDesign } from './published-design';
import { serializeDesign } from '@commerce/visual-document/design';

export function VisualEditor({ pageKey }: { pageKey: string }) {
  const { user, loading } = useAdminAuth();
  if (loading) return <p>Checking admin session…</p>;
  if (!user || !["ADMIN", "SUPER_ADMIN"].includes(user.role))
    return (
      <p role="alert">
        Visual Editor requires an Admin or Super Admin session.
      </p>
    );
  return (
    <Workspace
      key={`${user.id}:${pageKey}`}
      pageKey={pageKey}
      owner={user.id}
      canPublish={user.role === "SUPER_ADMIN"}
    />
  );
}
function Workspace({ pageKey, owner, canPublish }: { pageKey: string; owner: string; canPublish: boolean }) {
  const [session, setSession] = useState<VisualDraftSession | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    visualRequest(encodeURIComponent(pageKey))
      .then(loadResponse)
      .then((loaded) => {
        if (active)
          setSession(
            new VisualDraftSession(
              pageKey,
              loaded,
              new AssetCatalog(visualApiBase, loaded.assets),
              visualRequest,
            ),
          );
      })
      .catch((error) => {
        if (active) {
          setMissing(error instanceof VisualApiError && error.status === 404);
          setError(error.message);
        }
      });
    return () => {
      active = false;
    };
  }, [pageKey, reload]);
  if (session)
    return (
      <Loaded
        key={reload}
        session={session}
        owner={owner}
        canPublish={canPublish}
        reload={() => {
          setSession(null);
          setMissing(false);
          setError("");
          setReload((v) => v + 1);
        }}
      />
    );
  return (
    <div className="visual-start">
      <h1>Visual CMS · {pageKey}</h1>
      {error ? <p role="alert">{error}</p> : <p>Loading visual draft…</p>}
      {missing && (
        <button
          onClick={() => {
            const loaded = {
              revision: 0,
              lifecycleEnabled: false,
              siteDesignEnabled: false,
                  commerceEnabled: false,
                  autosaveEnabled: false,
                  retrySafe: false,
                  previewSessionsEnabled: false,
              version: 0,
              versionId: "",
              contentHash: "",
              assets: [],
              content: {
                format: "ds-mart-page" as const,
                schemaVersion: 2 as const,
                registryVersion: 1 as const,
                title: pageKey,
                design: { source: "site" as const },
                tree: [],
              },
            };
            setSession(
              new VisualDraftSession(
                pageKey,
                loaded,
                new AssetCatalog(visualApiBase, []),
                visualRequest,
              ),
            );
          }}
        >
          Create a new visual draft
        </button>
      )}
      <a href="/cms/pages">Back to CMS</a>
    </div>
  );
}
export function Loaded({
  session,
  owner,
  reload,
  canPublish,
  request = visualRequest,
  previewBase = '/api/v1/cms/visual-preview',
  onExit,
}: {
  session: VisualDraftSession;
  owner: string;
  reload: () => void;
  canPublish: boolean;
  request?: typeof visualRequest;
  previewBase?: string | null;
  onExit?: () => void;
}) {
  const router = useRouter();
  const publishedDesign = usePublishedDesign(session.siteDesignEnabled);
  const sessionTick = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const [autosave, setAutosave] = useState(session.autosaveEnabled);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update(); window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  const [generation, setGeneration] = useState(0);
  const [publicationOpen, setPublicationOpen] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [previewVersion, setPreviewVersion] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [previewProductId, setPreviewProductId] = useState('');
  const [assets, setAssets] = useState<VisualAsset[]>([]);
  const [assetPage, setAssetPage] = useState(1);
  const [assetTotal, setAssetTotal] = useState(0);
  const [assetError, setAssetError] = useState("");
  const [history, setHistory] = useState<{
    items: VersionItem[];
    total: number;
  } | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyError, setHistoryError] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  useEffect(() => {
    if (!online || !autosave || !session.autosaveEnabled || session.busy || session.blocked || session.error || !session.dirty || history || publicationOpen || previewBusy || previewVersion !== null) return;
    const timer = window.setTimeout(() => { void session.save(session.data, 'autosave').catch(() => { /* Session preserves edits and exposes the failure. */ }); }, 2000);
    return () => window.clearTimeout(timer);
  }, [session, sessionTick, online, autosave, history, publicationOpen, previewBusy, previewVersion]);
  const [viewed, setViewed] = useState<ReturnType<
    typeof versionResponse
  > | null>(null);
  useEffect(() => {
    let active = true;
    authenticatedFetch(
      `${visualApiBase}/admin/cms/media?page=${assetPage}&limit=100`,
      { cache: "no-store", signal: AbortSignal.timeout(15000) },
    )
      .then(async (response) => {
        if (!response.ok)
          throw Error(
            "Persistent asset library unavailable. Existing references are retained.",
          );
        const result = await response.json();
        const items = checkedAssets(result.items);
        if (!Number.isSafeInteger(result.total) || result.total < 0)
          throw Error("Invalid asset library response");
        if (active) {
          session.assets.add(items);
          setAssets(items);
          setAssetTotal(result.total);
          setAssetError("");
        }
      })
      .catch((error) => {
        if (active) setAssetError(error.message);
      });
    return () => {
      active = false;
    };
  }, [session, assetPage]);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => {
      if (session.dirty || session.busy) event.preventDefault();
    };
    const navigate = (event: MouseEvent) => {
      if (
        (session.dirty || session.busy) &&
        (event.target as HTMLElement).closest("a[href]") &&
        !window.confirm("Leave this draft and discard local changes?")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", before);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", before);
      document.removeEventListener("click", navigate, true);
    };
  }, [session]);
  const config = useMemo(
    () => productionConfig(assets, session.assets, session.commerceEnabled || session.document.registryVersion === 2),
    [assets, session],
  );
  async function openSavedPreview() {
    setPreviewBusy(true); setPreviewError('');
    try {
      if (session.dirty) await session.save(session.data);
      if (session.dirty) throw Error('Changes arrived while saving. Save before previewing.');
      let url = `${previewBase}/${session.key}/${session.version}${UUID.test(previewProductId) ? `?productId=${encodeURIComponent(previewProductId)}` : ''}`;
      if (session.previewSessionsEnabled) {
        const response = await authenticatedFetch('/api/v1/cms/preview-session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: previewBase?.includes('template') ? 'BUILDER_TEMPLATE' : 'PAGE', key: session.key, version: session.version, expectedRevision: session.revision, ...(UUID.test(previewProductId) ? { productId: previewProductId } : {}) }) });
        const result = await response.json();
        if (!response.ok || typeof result.url !== 'string' || !result.url.startsWith(`${previewBase}/${session.key}/${session.version}?`)) throw Error('Preview unavailable. Save or reload before trying again.');
        url = result.url;
      }
      setPreviewUrl(url); setPreviewVersion(session.version);
    } catch (error) { setPreviewError((error as Error).message); }
    finally { setPreviewBusy(false); }
  }
  async function openPublication() {
    setPreviewBusy(true); setPreviewError('');
    try {
      if (session.dirty) await session.save(session.data);
      if (session.dirty) throw Error('Changes arrived while saving. Save before opening publication.');
      setPublicationOpen(true);
    } catch (error) { setPreviewError((error as Error).message); }
    finally { setPreviewBusy(false); }
  }
  async function showHistory(page = 1) {
    if (session.revision === 0) {
      setHistory({ items: [], total: 0 });
      return;
    }
    setHistoryBusy(true);
    setHistoryError("");
    try {
      setHistory(
        historyResponse(
          await request(`${session.key}/versions?page=${page}&limit=10`),
        ),
      );
      setHistoryPage(page);
    } catch (error) {
      setHistoryError((error as Error).message);
    } finally {
      setHistoryBusy(false);
    }
  }
  async function view(version: number) {
    setHistoryBusy(true);
    setHistoryError("");
    try {
      const row = versionResponse(
        await request(`${session.key}/versions/${version}`),
      );
      session.assets.add(row.assets);
      editorData(row.content, session.assets);
      setViewed(row);
    } catch (error) {
      setHistoryError((error as Error).message);
    } finally {
      setHistoryBusy(false);
    }
  }
  async function restore(version: number) {
    if (
      !window.confirm(
        "Restore this version as a new draft? Local edits will be replaced. Published content stays unchanged.",
      )
    )
      return;
    try {
      await session.restore(version);
      setGeneration((v) => v + 1);
      setViewed(null);
      await showHistory();
    } catch {
      /* The session retains the failed operation and local draft. */
    }
  }
  async function lifecycle(action: Parameters<typeof session.lifecycle>[0], version = session.version) {
    if (!window.confirm(`${action} saved version ${version}? This changes publication state.`)) return;
    try {
      await session.lifecycle(action, version, action === "schedule" ? new Date(scheduleDate).toISOString() : undefined);
      reload();
    } catch { /* Session keeps uncertain writes blocked until reconciliation. */ }
  }
  return (
    <div className="visual-editor">
      <LabDocumentEditor
        key={generation}
        owner={owner}
        options={{
          initial: session.data,
          config,
          metadata: { ...(publishedDesign.design ? { designSystem: serializeDesign(publishedDesign.design) } : {}), ...(UUID.test(previewProductId) ? { liveProductId: previewProductId } : {}) },
          title: `Draft · ${session.key} · revision ${session.revision}`,
          onSave: session.save,
          onRestore: () => session.data,
          onExit: () => {
            if (
              (!session.dirty && !session.busy) ||
              window.confirm("Discard local changes and return to CMS?")
            )
              if (onExit) onExit(); else router.push("/cms/pages");
          },
          renderPreview: async () => {
            throw Error("Server preview is not enabled for production drafts.");
          },
          production: {
            onChange: session.change,
            status: session.status,
            dirty: session.dirty,
            saveDisabled: !!session.busy || session.blocked,
            locked: !!history || publicationOpen || previewVersion !== null || session.busy === "restore" || session.busy === "lifecycle",
          },
          toolbar: (
            <>
              {session.autosaveEnabled && <label><input type="checkbox" checked={autosave} onChange={(event) => setAutosave(event.target.checked)} />Autosave</label>}
              {!online && <span role="status">Offline — local changes are retained</span>}
              {session.retryAvailable && <button disabled={!!session.busy} onClick={() => { void session.retry().catch(() => {}); }}>Retry same save</button>}
              <label>
                Page title
                <input
                  aria-label="Page title"
                  maxLength={200}
                  value={session.document.title}
                  onChange={(e) => session.title(e.target.value)}
                />
              </label>
              <button
                disabled={!!session.busy}
                onClick={() => {
                  if (
                    !session.dirty ||
                    window.confirm(
                      "Reload server draft and discard local changes?",
                    )
                  )
                    reload();
                }}
              >
                Reload server draft
              </button>
              <button
                disabled={!!session.busy}
                onClick={() => {
                  void showHistory();
                }}
              >
                Version history
              </button>
              <button disabled={!!session.busy} onClick={() => { if (!session.dirty || window.confirm('Discard local changes and open Site Manager?')) router.push('/cms/visual/site'); }}>Site manager</button>
              {(session.commerceEnabled || session.document.registryVersion === 2) && <label>Preview product UUID<input aria-label="Preview product UUID" maxLength={36} value={previewProductId} onChange={(event) => setPreviewProductId(event.target.value)} aria-invalid={Boolean(previewProductId && !UUID.test(previewProductId))} /></label>}
              <PersistentImageUpload
                disabled={!!session.busy || session.blocked}
                onUploaded={(asset) => {
                  session.assets.add([asset]);
                  setAssets((current) => [asset, ...current.filter((item) => item.id !== asset.id)]);
                  setAssetTotal((total) => total + 1);
                }}
              />
              {previewBase && <button disabled={!!session.busy || session.blocked || previewBusy || session.version < 1} onClick={() => void openSavedPreview()}>Preview saved version</button>}
              {previewError && <span role="alert">{previewError}</span>}
              {canPublish && session.lifecycleEnabled && <button disabled={!!session.busy || session.blocked || previewBusy} onClick={() => void openPublication()}>Publication</button>}
              {assetTotal > 100 && (
                <button
                  onClick={() =>
                    setAssetPage((page) =>
                      page * 100 < assetTotal ? page + 1 : 1,
                    )
                  }
                >
                  Media page {assetPage}
                </button>
              )}
            </>
          ),
        }}
      />
      {(session.error || assetError || historyError || publishedDesign.error) && (
        <div className="visual-error" role="alert">
          {session.error || assetError || historyError || publishedDesign.error}
        </div>
      )}
      {session.busy === "restore" && (
        <div
          className="visual-modal"
          role="dialog"
          aria-label="Restoring draft"
        >
          Restoring saved snapshot…
        </div>
      )}
      {publicationOpen && <div className="visual-history" role="dialog" aria-label="Publication controls">
        <h2>Saved version {session.version}</h2>
        <p>Only this immutable saved version is published or scheduled. Local edits must be saved first.</p>
        <button disabled={!!session.busy} onClick={() => setPublicationOpen(false)}>Close publication</button>
        <button disabled={!!session.busy || session.blocked} onClick={() => void lifecycle("publish")}>Publish saved version</button>
        <label>Publish at<input type="datetime-local" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} /></label>
        <button disabled={!scheduleDate || !!session.busy || session.blocked} onClick={() => void lifecycle("schedule")}>Schedule saved version</button>
        <button disabled={!!session.busy || session.blocked} onClick={() => void lifecycle("cancel-schedule")}>Cancel scheduled publication</button>
        <button disabled={!!session.busy || session.blocked} onClick={() => void lifecycle("unpublish")}>Unpublish page</button>
      </div>}
      {previewVersion !== null && <div className="visual-history visual-saved-preview" role="dialog" aria-label="Authenticated saved preview">
        <header><h2>Saved version {previewVersion}</h2><button onClick={() => setPreviewVersion(null)}>Close saved preview</button></header>
        <iframe title="Authenticated saved version" src={previewUrl} sandbox="allow-scripts allow-same-origin allow-presentation" />
      </div>}
      {history && (
        <div
          className="visual-history"
          role="dialog"
          aria-label="Version history"
        >
          <header>
            <h2>Immutable version history</h2>
            <button
              disabled={!!session.busy}
              onClick={() => {
                setHistory(null);
                setViewed(null);
              }}
            >
              Close history
            </button>
          </header>
          {history.items.map((item) => (
            <div key={item.versionId}>
              Version {item.version} ·{" "}
              {new Date(item.createdAt).toLocaleString()}
              <button
                disabled={historyBusy || !!session.busy}
                onClick={() => {
                  void view(item.version);
                }}
              >
                View version {item.version}
              </button>
              <button
                disabled={historyBusy || !!session.busy || session.blocked}
                onClick={() => {
                  void restore(item.version);
                }}
              >
                Restore version {item.version}
              </button>
              {canPublish && session.lifecycleEnabled && <button disabled={historyBusy || !!session.busy || session.blocked || session.dirty} onClick={() => void lifecycle("rollback", item.version)}>Rollback live to version {item.version}</button>}
            </div>
          ))}
          {!history.items.length && <p>No saved versions yet.</p>}
          <button
            disabled={historyBusy || historyPage === 1}
            onClick={() => {
              void showHistory(historyPage - 1);
            }}
          >
            Previous versions
          </button>
          <button
            disabled={historyBusy || historyPage * 10 >= history.total}
            onClick={() => {
              void showHistory(historyPage + 1);
            }}
          >
            Next versions
          </button>
          {viewed && (
            <section aria-label={`Version ${viewed.version} preview`}>
              <h3>{viewed.content.title}</h3>
              <Render
                config={config}
                data={editorData(viewed.content, session.assets).data}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
