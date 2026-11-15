/* eslint-disable @next/next/no-img-element -- Authenticated CMS library previews. */
"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAdminAuth } from '@/lib/auth-context';
import { authenticatedFetch } from '@/lib/authenticated-fetch';
import { checkedAssets, type VisualAsset } from './editor-document';
import { visualApiBase } from './visual-api';
import { PersistentImageUpload } from './media-upload';
import './site-manager.css';

export function VisualMediaManager() {
  const { user, loading } = useAdminAuth();
  if (loading) return <p>Checking admin session…</p>;
  if (!user || !['ADMIN', 'SUPER_ADMIN'].includes(user.role)) return <p role="alert">Media management requires ADMIN or SUPER_ADMIN.</p>;
  return <MediaManager key={user.id} />;
}
function MediaManager() {
  const [caption, setCaption] = useState('');
  const [assets, setAssets] = useState<VisualAsset[]>([]), [page, setPage] = useState(1), [total, setTotal] = useState(0);
  const [refresh, setRefresh] = useState(0), [error, setError] = useState(''), [busy, setBusy] = useState(false), [selected, setSelected] = useState<VisualAsset | null>(null), [alt, setAlt] = useState('');
  const previewUrl = selected && !selected.url.includes('builder-lab') ? selected.url.startsWith('/') ? new URL(visualApiBase).origin + selected.url : selected.url : null;
  useEffect(() => {
    const controller = new AbortController();
    authenticatedFetch(`${visualApiBase}/admin/cms/media?page=${page}&limit=25`, { cache: 'no-store', signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw Error('Media library unavailable or session unauthorized');
      const value = await response.json();
      if (!Number.isSafeInteger(value.total) || value.total < 0) throw Error('Invalid media response');
      const assets = checkedAssets(value.items); if (assets.length > 25) throw Error('Invalid media page');
      if (!controller.signal.aborted) { setAssets(assets); setTotal(value.total); setError(''); }
    }).catch((error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [page, refresh]);
  async function mutate(method: 'PATCH' | 'DELETE') {
    if (!selected || busy || (method === 'DELETE' && !window.confirm('Delete this unreferenced media asset? Retained draft, published, scheduled and historical versions prevent deletion.'))) return;
    setBusy(true); setError('');
    try {
      const response = await authenticatedFetch(`${visualApiBase}/admin/cms/media/${selected.id}`, { method, cache: 'no-store', headers: { 'Content-Type': 'application/json' }, ...(method === 'PATCH' ? { body: JSON.stringify({ altText: alt, caption }) } : {}), signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw Error(method === 'DELETE' && response.status === 400 ? 'Cannot delete media retained by a CMS version.' : 'Media update failed. Reload the library before retrying.');
      setSelected(null); setRefresh((value) => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : 'Media update failed'); }
    finally { setBusy(false); }
  }
  return <section className="site-manager"><header><h1>Persistent CMS Media</h1><Link href="/cms/visual/pages">Back to Visual Pages</Link></header>
    <p>Shared store assets. Library alt text does not overwrite explicit text in immutable page versions. Video uploads require the separately provisioned production processing pipeline.</p>
    <PersistentImageUpload disabled={busy} onUploaded={() => { setPage(1); setRefresh((value) => value + 1); }} />
    {error && <p role="alert">{error}</p>}
    <div className="site-list">{assets.map((asset) => <article key={asset.id}><h2>{asset.altText || asset.id}</h2><p>{asset.mimeType}</p><button disabled={busy} onClick={() => { setSelected(asset); setAlt(asset.altText ?? ''); setCaption(asset.caption ?? ''); }}>Manage {asset.altText || asset.id}</button></article>)}</div>
    {!error && !assets.length && <p>No assets on this page.</p>}
    <button disabled={page <= 1 || busy} onClick={() => setPage(page - 1)}>Previous assets</button><span>Page {page}</span><button disabled={page * 25 >= total || busy} onClick={() => setPage(page + 1)}>Next assets</button><button disabled={busy} onClick={() => setRefresh((value) => value + 1)}>Reload library</button>
    {selected && <section aria-label="Selected media metadata"><h2>{selected.id}</h2>{previewUrl && (selected.mimeType === 'video/mp4' ? <video src={previewUrl} controls preload="metadata" style={{ maxWidth: '100%', maxHeight: 320 }} /> : selected.mimeType?.startsWith('image/') ? <img src={previewUrl} alt={alt} style={{ maxWidth: '100%', maxHeight: 320 }} /> : null)}<p>{selected.originalFilename}</p><label>Caption<textarea maxLength={2000} value={caption} onChange={(event) => setCaption(event.target.value)} /></label><label>Alternative text<input maxLength={500} value={alt} onChange={(event) => setAlt(event.target.value)} /></label><button disabled={busy} onClick={() => void mutate('PATCH')}>Save library alternative text</button><button disabled={busy} onClick={() => void mutate('DELETE')}>Delete unreferenced asset</button><button disabled={busy} onClick={() => setSelected(null)}>Close asset</button></section>}
  </section>;
}
