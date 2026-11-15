"use client";
import { useEffect, useRef, useState } from 'react';
import { useAdminAuth } from '@/lib/auth-context';
import { templateTypes, validateTemplate, validateSiteDesign, validateSiteRelease, type SiteRelease, type TemplateType, type Condition } from '@commerce/visual-document/site';
import { defaultDesign } from '@commerce/visual-document/design';
import { DesignWorkspace } from '../builder-lab/design-workspace';
import { Loaded } from './editor';
import { VisualDraftSession } from './persistence';
import { AssetCatalog, editorData } from './editor-document';
import { UUID } from '@commerce/visual-document';
import { visualApiBase, loadResponse, saveResponse, historyResponse, type VersionItem } from './visual-api';
import { siteRequest, siteLoaded, uncertainWrite, type SiteKind, type SiteLoaded } from './site-api';
import './site-manager.css';

type Selection = { kind: SiteKind; key: string; loaded: SiteLoaded; generation: number };
type Summary = { id: string; key: string; revision: number; state: string };
export function SiteWorkspace() {
  const { user, loading } = useAdminAuth();
  if (loading) return <p>Checking admin session…</p>;
  if (!user || !['ADMIN', 'SUPER_ADMIN'].includes(user.role)) return <p role="alert">Site Manager requires ADMIN or SUPER_ADMIN.</p>;
  return <SiteManager key={user.id} owner={user.id} superAdmin={user.role === 'SUPER_ADMIN'} />;
}
function SiteManager({ owner, superAdmin }: { owner: string; superAdmin: boolean }) {
  const [kind, setKind] = useState<SiteKind>('templates'), [page, setPage] = useState(1), [refresh, setRefresh] = useState(0);
  const [items, setItems] = useState<Summary[]>([]), [total, setTotal] = useState(0), [available, setAvailable] = useState(false);
  const [selected, setSelected] = useState<Selection | null>(null), [busy, setBusy] = useState(false), [blocked, setBlocked] = useState(false), [notice, setNotice] = useState('');
  const [name, setName] = useState(''), [type, setType] = useState<TemplateType>('header');
  const [history, setHistory] = useState<{ items: VersionItem[]; total: number; page: number } | null>(null);
  useEffect(() => {
    let active = true;
    siteRequest(`${kind}?page=${page}`).then((value) => {
      const result = value as { items: Summary[]; total: number };
      if (!Array.isArray(result.items) || result.items.length > 25 || !Number.isSafeInteger(result.total) || result.total < 0 || result.items.some((item) => !item || typeof item.id !== 'string' || !UUID.test(item.id) || !Number.isSafeInteger(item.revision) || !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(item.state) || typeof item.key !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(item.key))) throw Error('Invalid site listing');
      if (active) { setItems(result.items); setTotal(result.total); setAvailable(true); }
    }).catch((error) => { if (active) { setAvailable(false); setNotice(error.message); } });
    return () => { active = false; };
  }, [kind, page, refresh]);
  async function open(resource: SiteKind, key: string) {
    setBusy(true); setNotice('');
    try { const loaded = siteLoaded(resource, await siteRequest(`${resource}/${key}`)); if (resource === 'templates') editorData(validateTemplate(loaded.content).document, new AssetCatalog(visualApiBase, loaded.assets)); setSelected((current) => ({ kind: resource, key, loaded, generation: (current?.generation ?? 0) + 1 })); setBlocked(false); setHistory(null); return loaded; }
    catch (error) { setNotice((error as Error).message); return null; }
    finally { setBusy(false); }
  }
  async function create() {
    if (busy || !available) return;
    setBusy(true); setNotice('');
    const key = kind === 'releases' ? 'default' : `${kind === 'templates' ? 'template' : 'design'}-${crypto.randomUUID()}`;
    try {
      const content = kind === 'templates' ? { format: 'ds-mart-template', schemaVersion: 1, type, name: name.trim(), document: { format: 'ds-mart-page', schemaVersion: 2, registryVersion: 1, title: name.trim(), design: { source: 'site' }, tree: [] } } : kind === 'designs' ? { format: 'ds-mart-site-design', schemaVersion: 1, tokens: structuredClone(defaultDesign) } : { format: 'ds-mart-site-release', schemaVersion: 1, designVersionId: null, assignments: [] };
      saveResponse(await siteRequest(`${kind}/${key}/draft`, 'PUT', { content, expectedRevision: 0 }), 0);
      setRefresh((value) => value + 1);
      await open(kind, key);
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }
  async function save(content: unknown) {
    if (!selected || busy || blocked) throw Error('Reload before saving');
    setBusy(true);
    try {
      const ack = saveResponse(await siteRequest(`${selected.kind}/${selected.key}/draft`, 'PUT', { content, expectedRevision: selected.loaded.revision }), selected.loaded.revision);
      const fresh = siteLoaded(selected.kind, await siteRequest(`${selected.kind}/${selected.key}`));
      if (fresh.revision !== ack.revision || fresh.versionId !== ack.versionId) throw Error('The saved snapshot changed concurrently. Reload explicitly before retrying.');
      setSelected({ ...selected, loaded: fresh });
      setRefresh((value) => value + 1);
    } catch (error) { setBlocked(uncertainWrite(error)); setNotice((error as Error).message); throw error; }
    finally { setBusy(false); }
  }
  async function versions(number = 1) {
    if (!selected) return;
    setBusy(true);
    try { setHistory({ ...historyResponse(await siteRequest(`${selected.kind}/${selected.key}/versions?page=${number}`)), page: number }); }
    catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }
  async function restore(version: number) {
    if (!selected || blocked || !window.confirm('Restore this immutable version as a new draft? Publication stays unchanged.')) return;
    setBusy(true);
    try { saveResponse(await siteRequest(`${selected.kind}/${selected.key}/restore`, 'POST', { sourceVersion: version, expectedRevision: selected.loaded.revision }), selected.loaded.revision); if (!await open(selected.kind, selected.key)) setBlocked(true); }
    catch (error) { setBlocked(uncertainWrite(error)); setNotice((error as Error).message); }
    finally { setBusy(false); }
  }
  async function rollback(version: number) {
    if (!selected || selected.kind !== 'releases' || !superAdmin || busy || blocked || !window.confirm(`Roll back the public website to release version ${version}? This atomically restores its pinned template and design publications.`)) return;
    setBusy(true);
    try {
      const raw = await siteRequest(`releases/default/versions/${version}`) as Record<string, unknown>;
      const snapshot = siteLoaded('releases', { ...raw, documentId: selected.loaded.documentId, revision: selected.loaded.revision, latestVersion: { version: raw.version, versionId: raw.versionId, contentHash: raw.contentHash } });
      const result = await siteRequest('releases/default/rollback', 'POST', { version: snapshot.version, expectedRevision: selected.loaded.revision, dependencies: snapshot.dependencies }) as { revision: number };
      if (result.revision !== selected.loaded.revision + 1) throw Error('Invalid rollback acknowledgement. Reload before retrying.');
      window.dispatchEvent(new Event('cms-site-release-published'));
      if (!await open('releases', 'default')) setBlocked(true);
    } catch (error) { setBlocked(uncertainWrite(error)); setNotice((error as Error).message); }
    finally { setBusy(false); }
  }
  if (selected?.kind === 'templates') return <TemplateEditor key={`${selected.key}:${selected.generation}`} selection={selected} owner={owner} reload={() => void open('templates', selected.key)} exit={() => { setSelected(null); setRefresh((value) => value + 1); }} />;
  if (selected?.kind === 'designs') {
    const design = validateSiteDesign(selected.loaded.content);
    return <><DesignWorkspace key={`${selected.key}:${selected.generation}`} owner={owner} production={{ initial: design.tokens, disabled: blocked, save: (tokens) => save({ format: 'ds-mart-site-design', schemaVersion: 1, tokens }), restore: async () => { const fresh = siteLoaded('designs', await siteRequest(`designs/${selected.key}`)); setSelected({ ...selected, loaded: fresh }); setBlocked(false); return validateSiteDesign(fresh.content).tokens; }, exit: () => { if (!busy) setSelected(null); } }} /><div className="site-history-tools"><button disabled={busy} onClick={() => void versions()}>Design version history</button>{notice && <p role="alert">{notice}</p>}{history && <History history={history} busy={busy || blocked} restore={restore} page={versions} close={() => setHistory(null)} />}</div></>;
  }
  if (selected) return <ReleaseEditor key={`${selected.key}:${selected.generation}`} selection={selected} superAdmin={superAdmin} save={save} reload={() => void open('releases', 'default')} exit={() => setSelected(null)} busy={busy} blocked={blocked} fail={(error) => { setBlocked(uncertainWrite(error)); setNotice((error as Error).message); }} notice={notice} history={() => void versions()} historyPanel={history && <History rollback={superAdmin ? rollback : undefined} history={history} busy={busy || blocked} restore={restore} page={versions} close={() => setHistory(null)} />} />;
  return <section className="site-manager">
    <header><div><p>DS Mart Visual CMS</p><h1>Site Manager</h1><p>Immutable drafts, reusable theme templates and pinned site releases.</p></div><a href="/cms/pages">Back to pages</a></header>
    <nav aria-label="Site workspaces">{(['templates', 'designs', 'releases'] as const).map((value) => <button key={value} aria-pressed={value === kind} onClick={() => { setKind(value); setPage(1); setAvailable(false); }}>{value === 'designs' ? 'Global Design' : value === 'templates' ? 'Theme Templates' : 'Site Releases'}</button>)}</nav>
    <div className="site-create">{kind === 'templates' && <><label>Template name<input aria-label="Template name" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label><label>Template type<select aria-label="Template type" value={type} onChange={(event) => setType(event.target.value as TemplateType)}>{templateTypes.map((value) => <option key={value}>{value}</option>)}</select></label></>}<button disabled={busy || !available || (kind === 'templates' && !name.trim()) || (kind === 'releases' && total > 0)} onClick={() => void create()}>Create {kind === 'templates' ? 'template' : kind === 'designs' ? 'global design' : 'site release'} draft</button></div>
    {notice && <p role="alert">{notice}</p>}{!available && !notice && <p>Loading authorized site drafts…</p>}
    <div className="site-list">{items.map((item) => <article key={item.id}><h2>{item.key}</h2><p>{item.state} · revision {item.revision}</p><button disabled={busy} onClick={() => void open(kind, item.key)}>Edit {item.key}</button></article>)}{available && !items.length && <p>No {kind} yet. Create an explicit draft to begin.</p>}</div>
    <footer><button disabled={page <= 1 || busy} onClick={() => setPage((value) => value - 1)}>Previous page</button><span>Page {page}</span><button disabled={page * 25 >= total || busy} onClick={() => setPage((value) => value + 1)}>Next page</button></footer>
  </section>;
}
function History({ history, busy, restore, rollback, page, close }: { history: { items: VersionItem[]; total: number; page: number }; busy: boolean; restore: (version: number) => Promise<void>; rollback?: (version: number) => Promise<void>; page: (number: number) => Promise<void>; close: () => void }) {
  return <section className="site-manager-history" aria-label="Site version history"><h2>Immutable version history</h2><button onClick={close}>Close history</button>{history.items.map((item) => <div key={item.versionId}>Version {item.version} · {new Date(item.createdAt).toLocaleString()}<button disabled={busy} onClick={() => void restore(item.version)}>Restore version {item.version} to draft</button>{rollback && <button disabled={busy} onClick={() => void rollback(item.version)}>Roll back live site to version {item.version}</button>}</div>)}<button disabled={busy || history.page <= 1} onClick={() => void page(history.page - 1)}>Previous versions</button><button disabled={busy || history.page * 25 >= history.total} onClick={() => void page(history.page + 1)}>Next versions</button></section>;
}
function TemplateEditor({ selection, owner, reload, exit }: { selection: Selection; owner: string; reload: () => void; exit: () => void }) {
  const [bundle] = useState(() => {
    let template = validateTemplate(selection.loaded.content), pendingRestore: number | null = null;
    const request = async (path: string, method = 'GET', body?: unknown) => {
      const value = method === 'PUT' ? { ...(body as Record<string, unknown>), content: { ...template, document: (body as { content: unknown }).content } } : body;
      const raw = await siteRequest(`templates/${path}`, method, value) as Record<string, unknown>;
      if (method === 'POST' && path.endsWith('/restore')) pendingRestore = Number(raw.version);
      if (method === 'GET' && /\/versions\/\d+$/.test(path)) {
        const content = validateTemplate(raw.content);
        if (pendingRestore === raw.version) { template = content; pendingRestore = null; }
        return { ...raw, content: content.document };
      }
      return raw;
    };
    const loaded = loadResponse({ ...selection.loaded, content: template.document, latestVersion: { version: selection.loaded.version, versionId: selection.loaded.versionId, contentHash: selection.loaded.contentHash }, capabilities: { siteDesign: true, commerce: selection.loaded.commerceEnabled, autosave: selection.loaded.autosaveEnabled, retrySafe: selection.loaded.retrySafe, previewSessions: selection.loaded.previewSessionsEnabled } });
    return { request, session: new VisualDraftSession(selection.key, loaded, new AssetCatalog(visualApiBase, loaded.assets), request) };
  });
  return <Loaded session={bundle.session} owner={owner} canPublish={false} request={bundle.request} previewBase="/api/v1/cms/visual-template-preview" reload={reload} onExit={exit} />;
}

function ReleaseEditor({ selection, superAdmin, save, reload, exit, busy, blocked, fail, notice, history, historyPanel }: {
  selection: Selection; superAdmin: boolean; save: (value: unknown) => Promise<void>; reload: () => void; exit: () => void; busy: boolean; blocked: boolean; fail: (error: unknown) => void; notice: string; history: () => void; historyPanel: React.ReactNode;
}) {
  const [draft, setDraft] = useState<SiteRelease>(() => validateSiteRelease(selection.loaded.content));
  const [pin, setPin] = useState(''), [scope, setScope] = useState('global'), [resource, setResource] = useState(''), [route, setRoute] = useState('customPage');
  const [designKey, setDesignKey] = useState(''), [date, setDate] = useState(''), [message, setMessage] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const actionLock = useRef(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(selection.loaded.content);
  useEffect(() => { const before = (event: BeforeUnloadEvent) => { if (dirty || actionBusy) event.preventDefault(); }; window.addEventListener('beforeunload', before); return () => window.removeEventListener('beforeunload', before); }, [dirty, actionBusy]);
  async function add() {
    if (actionLock.current) return; actionLock.current = true; setActionBusy(true);
    try {
      const template = siteLoaded('templates', await siteRequest(`templates/${encodeURIComponent(pin)}`));
      const content = validateTemplate(template.content);
      const condition: Condition = scope === 'global' ? { scope: 'global' } : scope === 'route' ? { scope: 'route', route: route as 'customPage' } : scope === 'page' ? { scope: 'page', key: resource } : { scope: scope as 'product' | 'category', id: resource };
      setDraft(validateSiteRelease({ ...draft, assignments: [...draft.assignments, { type: content.type, versionId: template.versionId, condition }] }));
      setMessage('Template version pinned. Save the release draft.');
    } catch (error) { setMessage((error as Error).message); }
    finally { actionLock.current = false; setActionBusy(false); }
  }
  async function chooseDesign() {
    if (actionLock.current) return; actionLock.current = true; setActionBusy(true);
    try {
      const loaded = siteLoaded('designs', await siteRequest(`designs/${encodeURIComponent(designKey)}`));
      setDraft({ ...draft, designVersionId: loaded.versionId }); setMessage('Design version pinned. Save the release draft.');
    } catch (error) { setMessage((error as Error).message); }
    finally { actionLock.current = false; setActionBusy(false); }
  }
  async function publish(action: 'publish' | 'schedule' | 'unpublish' | 'cancel-schedule') {
    if (dirty || busy || blocked || actionLock.current || !window.confirm(`${action} this saved site release? This changes public site composition.`)) return;
    actionLock.current = true; setActionBusy(true);
    try {
      const body = { expectedRevision: selection.loaded.revision, ...(['publish', 'schedule'].includes(action) ? { version: selection.loaded.version, dependencies: selection.loaded.dependencies } : {}), ...(action === 'schedule' ? { scheduledAt: new Date(date).toISOString() } : {}) };
      const result = await siteRequest(`releases/default/${action}`, 'POST', body) as { revision: number };
      if (result.revision !== selection.loaded.revision + 1) throw Error('Invalid publication acknowledgement. Reload before retrying.');
      window.dispatchEvent(new Event('cms-site-release-published')); reload();
    } catch (error) { fail(error); }
    finally { actionLock.current = false; setActionBusy(false); }
  }
  return <section className="site-manager"><header><h1>Site release · version {selection.loaded.version}</h1><button disabled={busy || actionBusy} onClick={() => { if (!dirty || window.confirm('Discard local release changes?')) exit(); }}>Back to manager</button></header>
    <p>Revision {selection.loaded.revision} · Published version {selection.loaded.publishedVersion ?? 'none'}{selection.loaded.scheduledAt && ` · Scheduled ${new Date(selection.loaded.scheduledAt).toLocaleString()}`}</p>
    <p>Assignments pin immutable versions. Template/design updates become public only through an atomic release. Empty templates intentionally hide their assigned region.</p>
    <fieldset disabled={busy || blocked || actionBusy}><legend>Template assignment</legend><label>Template key<input aria-label="Release template key" value={pin} onChange={(event) => setPin(event.target.value)} maxLength={64} /></label><label>Condition<select aria-label="Assignment condition" value={scope} onChange={(event) => setScope(event.target.value)}>{['global', 'route', 'product', 'category', 'page'].map((value) => <option key={value}>{value}</option>)}</select></label>{scope === 'route' ? <label>Route<select value={route} onChange={(event) => setRoute(event.target.value)}>{['home', 'product', 'shop', 'category', 'search', 'notFound', 'customPage'].map((value) => <option key={value}>{value}</option>)}</select></label> : scope !== 'global' && <label>{scope === 'page' ? 'Page key' : 'Visible resource UUID'}<input value={resource} onChange={(event) => setResource(event.target.value)} maxLength={64} /></label>}<button disabled={!pin} onClick={() => void add()}>Pin latest saved template version</button></fieldset>
    <ol>{draft.assignments.map((assignment, index) => <li key={`${assignment.versionId}:${index}`}>{assignment.type} · {assignment.condition.scope} · version {assignment.versionId}<button disabled={busy || blocked || actionBusy} onClick={() => setDraft({ ...draft, assignments: draft.assignments.filter((_, offset) => offset !== index) })}>Remove assignment {index + 1}</button></li>)}</ol>
    <fieldset disabled={busy || blocked || actionBusy}><legend>Global design</legend><p>Pinned design: {draft.designVersionId ?? 'shared defaults'}</p><label>Design key<input aria-label="Release design key" value={designKey} onChange={(event) => setDesignKey(event.target.value)} maxLength={64} /></label><button disabled={!designKey} onClick={() => void chooseDesign()}>Pin latest saved design version</button><button onClick={() => setDraft({ ...draft, designVersionId: null })}>Use default design</button></fieldset>
    {(notice || message) && <p role="alert">{notice || message}</p>}
    <div className="site-actions"><button disabled={busy || blocked || !dirty || actionBusy} onClick={() => { void save(validateSiteRelease(draft)).then(() => setMessage('Release draft saved. Reload dependency revisions before publishing.')).catch(() => {}); }}>Save release draft</button><button disabled={busy || actionBusy} onClick={() => { if (!dirty || window.confirm('Discard local changes and reload release/dependency revisions?')) reload(); }}>Reload release and dependencies</button><button disabled={busy} onClick={history}>Release version history</button></div>
    {superAdmin && <fieldset disabled={busy || blocked || dirty || actionBusy}><legend>SUPER_ADMIN publication</legend><button onClick={() => void publish('publish')}>Publish saved site release</button><label>Publish at<input type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)} /></label><button disabled={!date} onClick={() => void publish('schedule')}>Schedule saved site release</button>{selection.loaded.scheduledAt && <button onClick={() => void publish('cancel-schedule')}>Cancel site schedule</button>}<button disabled={selection.loaded.publishedVersion === null} onClick={() => void publish('unpublish')}>Unpublish site release</button></fieldset>}
    {historyPanel}
  </section>;
}
