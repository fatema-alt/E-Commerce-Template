"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '@/lib/auth-context';
import { visualRequest } from './visual-api';
import './site-manager.css';
type Item = { id: string; key: string; state: string; revision: number; version: number };
export function VisualPageManager() {
  const { user, loading } = useAdminAuth();
  if (loading) return <p>Checking admin session…</p>;
  if (!user || !['ADMIN', 'SUPER_ADMIN'].includes(user.role)) return <p role="alert">Visual Pages requires an Admin or Super Admin session.</p>;
  return <Pages key={user.id} />;
}
function Pages() {
  const router = useRouter(), [items, setItems] = useState<Item[]>([]), [page, setPage] = useState(1), [total, setTotal] = useState(0), [key, setKey] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    visualRequest(`?page=${page}&limit=25`).then((value) => {
      const response = value as { items: Item[]; total: number };
      if (!Array.isArray(response.items) || response.items.length > 25 || !Number.isSafeInteger(response.total) || response.total < 0 || response.items.some((item) => !item || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(item.key) || !Number.isSafeInteger(item.revision) || !Number.isSafeInteger(item.version))) throw Error('Invalid visual page listing');
      if (active) { setItems(response.items); setTotal(response.total); setError(''); }
    }).catch((error) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [page]);
  return <section className="site-manager"><header><h1>Visual Pages</h1><Link href="/cms/pages">Legacy pages remain available</Link><Link href="/cms/visual/site">Site Manager</Link></header><form onSubmit={(event) => { event.preventDefault(); if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(key)) { setError('Use 1–64 lowercase letters, numbers, underscores or hyphens.'); return; } router.push(`/cms/visual/pages/${key}`); }}><label>New page key<input aria-label="New visual page key" value={key} maxLength={64} onChange={(event) => setKey(event.target.value)} /></label><button type="submit">Open new visual draft</button><p>Opening a missing key does not save content. Existing legacy pages are never converted.</p></form>{error && <p role="alert">{error}</p>}<div className="site-list">{items.map((item) => <article key={item.id}><h2>{item.key}</h2><p>{item.state} · version {item.version} · revision {item.revision}</p><Link href={`/cms/visual/pages/${item.key}`}>Edit visual page</Link></article>)}{!items.length && !error && <p>No canonical visual pages on this page.</p>}</div><footer><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous page</button><span>Page {page}</span><button disabled={page * 25 >= total} onClick={() => setPage((value) => value + 1)}>Next page</button></footer></section>;
}
