import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { expect } from '@playwright/test';
import { validateTemplate, validateSiteDesign, validateSiteRelease, resolveAssignments } from '@commerce/visual-document/site';

export function siteFixture() {
  const documents = new Map();
  const all = () => [...documents.values()];
  const version = (id) => all().flatMap((doc) => doc.versions.map((value) => ({ doc, value }))).find((entry) => entry.value.id === id);
  const targets = (content) => [...new Set([...content.assignments.map((entry) => entry.versionId), ...(content.designVersionId ? [content.designVersionId] : [])])].map((id) => { const entry = version(id); assert.ok(entry); return entry; });
  const deps = (content) => content.format === 'ds-mart-site-release' ? targets(content).map(({ doc, value }) => ({ documentId: doc.id, revision: doc.revision, versionId: value.id })) : [];
  const row = (doc, value) => ({ version: value.version, versionId: value.id, contentHash: value.hash, content: value.content, assets: [], dependencies: deps(value.content), createdAt: value.createdAt });
  const projection = () => {
    const release = documents.get('releases:default');
    if (!release?.published) return null;
    const snapshot = version(release.published).value, content = snapshot.content;
    const selected = resolveAssignments(content, { route: 'home' });
    return { releaseVersion: snapshot.version, design: content.designVersionId ? version(content.designVersionId).value.content.tokens : null, header: selected.header ? version(selected.header).value.content.document : null, footer: selected.footer ? version(selected.footer).value.content.document : null, body: null, assets: [] };
  };
  return (req, res) => {
    const url = new URL(req.url, 'http://fixture');
    if (url.pathname === '/api/v1/site-fixture/state') { res.end(JSON.stringify({ documents: all(), published: projection() })); return true; }
    if (url.pathname === '/api/v1/storefront/cms/site/render-context') { res.end(JSON.stringify(projection())); return true; }
    if (url.pathname === '/api/v1/admin/cms/media') { res.end(JSON.stringify({ items: [], total: 0 })); return true; }
    const match = /^\/api\/v1\/admin\/cms\/visual\/site\/(templates|designs|releases)(?:\/([a-z0-9_-]+))?(.*)$/.exec(url.pathname);
    if (!match) return false;
    void (async () => {
      const token = req.headers.cookie || '';
      if (!/commerce_admin_session=(admin|super)(;|$)/.test(token)) { res.statusCode = 403; res.end('{}'); return; }
      const [, kind, key, suffix] = match;
      const identity = `${kind}:${key}`;
      let doc = documents.get(identity);
      if (req.method === 'GET') {
        if (!key) { const items = all().filter((entry) => entry.kind === kind), page = Number(url.searchParams.get('page') || 1); res.end(JSON.stringify({ items: items.slice((page - 1) * 25, page * 25), total: items.length })); return; }
        if (!doc) { res.statusCode = 404; res.end('{}'); return; }
        if (suffix === '/versions') { const page = Number(url.searchParams.get('page') || 1); res.end(JSON.stringify({ items: [...doc.versions].reverse().slice((page - 1) * 25, page * 25).map((value) => row(doc, value)), total: doc.versions.length })); return; }
        if (suffix.startsWith('/versions/')) { const selected = doc.versions[Number(suffix.split('/').at(-1)) - 1]; if (!selected) { res.statusCode = 404; res.end('{}'); return; } res.end(JSON.stringify(row(doc, selected))); return; }
        const latest = doc.versions.at(-1);
        res.end(JSON.stringify({ documentId: doc.id, revision: doc.revision, latestVersion: { version: latest.version, versionId: latest.id, contentHash: latest.hash }, content: latest.content, assets: [], dependencies: deps(latest.content), publishedVersion: doc.published ? version(doc.published).value.version : null, scheduledAt: doc.scheduledAt })); return;
      }
      assert.equal(req.headers['x-commerce-admin'], '1');
      let text = ''; for await (const chunk of req) text += chunk;
      const body = JSON.parse(text);
      if (body.expectedRevision !== (doc?.revision ?? 0)) { res.statusCode = 409; res.end('{}'); return; }
      if (suffix === '/draft' || suffix === '/restore') {
        const incoming = suffix === '/restore' ? doc.versions[body.sourceVersion - 1].content : body.content;
        const content = kind === 'templates' ? validateTemplate(incoming) : kind === 'designs' ? validateSiteDesign(incoming) : validateSiteRelease(incoming);
        doc ??= { id: randomUUID(), kind, key, state: 'DRAFT', revision: 0, versions: [], published: null, scheduledAt: null };
        const value = { id: randomUUID(), version: doc.versions.length + 1, content: structuredClone(content), hash: createHash('sha256').update(JSON.stringify(content)).digest('hex'), createdAt: new Date().toISOString() };
        doc.versions.push(value); doc.revision++; documents.set(identity, doc);
        res.statusCode = suffix === '/restore' ? 201 : 200; res.end(JSON.stringify({ revision: doc.revision, version: value.version, versionId: value.id, contentHash: value.hash })); return;
      }
      if (!token.includes('commerce_admin_session=super')) { res.statusCode = 403; res.end('{}'); return; }
      const snapshot = doc.versions[body.version - 1];
      if (suffix === '/publish' || suffix === '/rollback' || suffix === '/schedule') {
        const pinned = targets(snapshot.content), expected = Object.fromEntries(pinned.map(({ doc }) => [doc.id, doc.revision]));
        assert.deepEqual(body.dependencies, expected);
        if (suffix === '/schedule') doc.scheduledAt = body.scheduledAt;
        else { for (const entry of pinned) { entry.doc.published = entry.value.id; entry.doc.state = 'PUBLISHED'; entry.doc.revision++; } doc.published = snapshot.id; doc.state = 'PUBLISHED'; doc.scheduledAt = null; }
      } else if (suffix === '/unpublish') { doc.published = null; doc.state = 'DRAFT'; doc.scheduledAt = null; }
      else if (suffix === '/cancel-schedule') doc.scheduledAt = null;
      else throw Error('Unexpected fixture route');
      doc.revision++;
      res.end(JSON.stringify({ revision: doc.revision, publishedVersion: snapshot?.version, version: snapshot?.version, scheduledAt: doc.scheduledAt }));
    })().catch((error) => { res.statusCode = 400; res.end(JSON.stringify({ message: error.message })); });
    return true;
  };
}

export async function verifySiteManager(page, context, origin, apiOrigin) {
  const state = async () => (await context.request.get(`${apiOrigin}/site-fixture/state`)).json();
  const calls = []; page.on('request', (request) => { if (request.url().includes('/builder-lab/')) calls.push(request.url()); });
  await page.getByLabel('Template name', { exact: true }).fill('Live header');
  await page.getByRole('button', { name: 'Create template draft', exact: true }).click();
  await expect(page.locator('.visual-editor')).toBeVisible();
  await page.getByLabel('Search elements', { exact: true }).fill('heading');
  const tile = page.getByTestId('drawer-item:Heading').locator('.lab-widget');
  await tile.focus(); await tile.press('Enter');
  await expect(page.getByRole('heading', { name: 'Heading settings', exact: true })).toBeVisible();
  await page.getByLabel('text', { exact: true }).fill('Published header design');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByLabel('Save status', { exact: true })).toHaveText('Saved to CMS');
  const created = (await state()).documents.find((doc) => doc.kind === 'templates');
  const guest = await fetch(`${origin}/api/v1/cms/visual-template-preview/${created.key}/2`); assert.equal(guest.status, 404);
  const native = await context.newPage();
  await native.goto(`${origin}/api/v1/cms/visual-template-preview/${created.key}/2`);
  await expect(native.locator('.lab-document')).toContainText('Published header design');
  await native.close();
  // A newly compiled RSC graph can refresh the old editor. Continue in a fresh
  // page rather than racing that refresh with a second navigation on the old one.
  await page.close();
  page = await context.newPage();
  const continuedErrors = [];
  page.on('pageerror', (error) => continuedErrors.push(error.message));
  page.on('request', (request) => { if (request.url().includes('/builder-lab/')) calls.push(request.url()); });
  const navigation = await page.goto(`${origin}/cms/visual/site`, { waitUntil: 'domcontentloaded' });
  assert.equal(navigation.status(), 200);
  await page.getByRole('button', { name: 'Global Design', exact: true }).click();
  await page.getByRole('button', { name: 'Create global design draft', exact: true }).click();
  await expect(page.locator('.design-workspace')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Server design preview', exact: true })).toHaveCount(0);
  await page.getByLabel('primary hex', { exact: true }).fill('#224488');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(page.locator('.design-notice')).toContainText('Global design draft saved');
  await page.getByRole('button', { name: 'Back to site manager', exact: true }).click();
  const design = (await state()).documents.find((doc) => doc.kind === 'designs');
  await page.getByRole('button', { name: 'Site Releases', exact: true }).click();
  await page.getByRole('button', { name: 'Create site release draft', exact: true }).click();
  await page.getByLabel('Release template key', { exact: true }).fill(created.key);
  await page.getByRole('button', { name: 'Pin latest saved template version', exact: true }).click();
  await expect(page.locator('.site-manager li')).toHaveCount(1);
  await page.getByLabel('Release design key', { exact: true }).fill(design.key);
  await page.getByRole('button', { name: 'Pin latest saved design version', exact: true }).click();
  await expect(page.getByText('Design version pinned. Save the release draft.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save release draft', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save release draft', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Publish saved site release', exact: true })).toHaveCount(0);
  assert.equal((await state()).published, null, 'all Admin edits remain private drafts');
  await context.addCookies([{ name: 'commerce_admin_session', value: 'super', domain: '127.0.0.1', path: '/api/v1' }]);
  await page.goto(`${origin}/cms/visual/site`);
  await page.getByRole('button', { name: 'Site Releases', exact: true }).click();
  await page.getByRole('button', { name: 'Edit default', exact: true }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Publish saved site release', exact: true }).click();
  await expect.poll(async () => (await state()).published?.header?.tree?.[0]?.props?.text).toBe('Published header design');
  assert.equal((await state()).published.design.colors.primary, '#224488');
  await page.getByLabel('Publish at', { exact: true }).fill('2027-01-01T12:00');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Schedule saved site release', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancel site schedule', exact: true })).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Cancel site schedule', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancel site schedule', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Release template key', { exact: true })).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.getByLabel('Release design key', { exact: true })).toHaveCSS('color', 'rgb(15, 23, 42)');
  await page.screenshot({ path: '.next-builder-lab/site-manager.png' });
  await page.getByRole('button', { name: 'Release version history', exact: true }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Roll back live site to version 1', exact: true }).click();
  await expect.poll(async () => (await state()).published.releaseVersion).toBe(1);
  assert.equal((await state()).published.header, null);
  assert.equal((await state()).published.design, null);
  assert.deepEqual(continuedErrors, []);
  assert.deepEqual(calls, []);
  assert.equal(await page.evaluate(() => window.__labStorageAccess), 0);
  console.log('PASS: production template editing/native preview, global design persistence, release pins, Admin/Super Admin separation, atomic publication and scheduling UI without Lab storage.');
}
