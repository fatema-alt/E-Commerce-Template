import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createWriteStream, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { PrismaClient } from '../dist/generated/prisma/client.js';
import { defaultDesign } from '@commerce/visual-document/design';

// This runner deliberately refuses normal development/production databases.
const database = new URL(process.env.CMS_E2E_DATABASE_URL || 'http://invalid');
assert(['127.0.0.1', 'localhost'].includes(database.hostname));
assert(database.pathname.startsWith('/commerce_cms_validation_e2e'));
const db = new PrismaClient({ datasourceUrl: database.href });
const root = fileURLToPath(new URL('../../../', import.meta.url));
const adminRequire = createRequire(new URL('../../admin/package.json', import.meta.url));
const { chromium, expect } = adminRequire('@playwright/test');
const api = 'http://127.0.0.1:4000/api/v1', admin = 'http://127.0.0.1:4001', store = 'http://127.0.0.1:4002';
const output = new URL('../../admin/.next-step8/e2e/', import.meta.url);
mkdirSync(output, { recursive: true });
const children = [], streams = [];
let browser;
function start(name, cwd, args, extra = {}) {
  const log = createWriteStream(new URL(`${name}.log`, output)); streams.push(log);
  const child = spawn(process.execPath, args, { cwd, windowsHide: true, env: { ...process.env,
    NODE_OPTIONS: '--max-old-space-size=256 --max-semi-space-size=2', NODE_ENV: 'production',
    DATABASE_URL: database.href, ADMIN_ORIGINS: admin, CMS_VISUAL_PAGES_ENABLED: 'true',
    CMS_VISUAL_SITE_ENABLED: 'true', CMS_VISUAL_COMMERCE_ENABLED: 'true', CMS_SCHEDULER_ENABLED: 'false',
    CMS_VISUAL_AUTOSAVE_ENABLED: 'true', CMS_VISUAL_PREVIEW_SESSIONS_ENABLED: 'true',
    CMS_CACHE_WORKER_ENABLED: 'false', CMS_MEDIA_CLEANUP_ENABLED: 'false', COURIER_TRACKING_POLLING: 'false', ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(log); child.stderr.pipe(log); children.push(child);
  return child;
}
async function ready(url, child) {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw Error(`Server exited ${child.exitCode}: ${url}`);
    try { await fetch(url, { signal: AbortSignal.timeout(1000) }); return; } catch { /* startup */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error(`Server did not start: ${url}`);
}
const tokens = {};
async function request(path, { role = 'SUPER_ADMIN', method = 'GET', body, status = 200, raw } = {}) {
  const options = { method, headers: {
    ...(role ? { Cookie: `commerce_admin_session=${tokens[role]}` } : {}),
    Origin: admin, 'X-Commerce-Admin': '1', ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
  }, signal: AbortSignal.timeout(15000) };
  if (body !== undefined || raw !== undefined) { assert(!['GET', 'HEAD'].includes(method)); options.body = raw ?? JSON.stringify(body); }
  const response = await fetch(api + path, options);
  const text = await response.text(); assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}
const node = (type, props) => ({ id: randomUUID(), type, props, styles: { source: 'local', values: { background: '#ffffff', color: '#123456', padding: 8, margin: 0, radius: 0 }, bindings: {} }, slots: {} });
const document = (text) => ({ format: 'ds-mart-page', schemaVersion: 2, registryVersion: 2, title: 'Isolated real CMS journey', design: { source: 'site' }, tree: [node('text.heading', { text, level: 'h1', alignment: 'left', size: 36 })] });
try {
  for (const port of [4000, 4001, 4002]) await new Promise((resolve, reject) => {
    const probe = createServer(); probe.once('error', reject);
    probe.listen(port, '127.0.0.1', () => probe.close(resolve));
  });
  await db.$connect();
  assert.equal(await db.cmsDocument.count(), 0, 'Use a fresh disposable database; this runner never clears an existing database');
  for (const role of ['SUPER_ADMIN', 'ADMIN', 'STAFF']) {
    const user = await db.adminUser.create({ data: { email: `${randomUUID()}@isolated.invalid`, passwordHash: 'non-login-fixture', role } });
    const token = randomUUID() + randomUUID(); tokens[role] = token;
    await db.adminSession.create({ data: { userId: user.id, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 3600000) } });
  }
  const category = await db.category.create({ data: { name: 'Real isolated category', slug: 'isolated-category', isActive: true, isVisible: true } });
  const product = await db.product.create({ data: { name: 'Authoritative isolated product', sku: randomUUID(), slug: 'isolated-product', price: '129.00', categoryId: category.id, status: 'ACTIVE', isActive: true, isVisible: true, inventory: { create: { quantity: 8, reserved: 1 } } } });
  const apiChild = start('api', `${root}apps/api`, ['dist/main.js'], { PORT: '4000', MEDIA_STORAGE: 'local', MEDIA_ROOT: fileURLToPath(new URL('media/', output)), STOREFRONT_CHECKOUT_SECRET: randomUUID() + randomUUID() });
  await ready(api + '/storefront/cms/PAGE/isolated-e2e', apiChild);
  const next = adminRequire.resolve('next/dist/bin/next');
  const adminChild = start('admin', `${root}apps/admin`, [next, 'start', '-p', '4001'], { NEXT_DIST_DIR: '.next-builder-lab-build', NEXT_PUBLIC_API_URL: api });
  await ready(admin + '/cms/visual/pages/isolated-e2e', adminChild);
  const storefrontChild = start('storefront', `${root}apps/storefront`, [next, 'start', '-p', '4002'], { PORT: '4002', STOREFRONT_INTERNAL_ORIGIN: store, STOREFRONT_API_BASE_URL: api, NEXT_PUBLIC_SITE_URL: store, STOREFRONT_ORIGIN: store });
  await ready(store + '/shop', storefrontChild);
  await request('/admin/cms/visual/pages/isolated-e2e', { role: null, status: 401 });
  await request('/admin/cms/visual/pages/isolated-e2e', { role: 'STAFF', status: 403 });
  await request('/admin/cms/visual/preview-sessions', { method: 'POST', role: null, body: {}, status: 401 });
  await request('/admin/cms/visual/preview-sessions', { method: 'POST', role: 'STAFF', body: {}, status: 403 });
  const sharp = createRequire(import.meta.url)('sharp');
  const image = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#123456' } }).png().toBuffer();
  const form = new FormData(); form.set('file', new Blob([image], { type: 'image/png' }), 'Original CMS image.png');
  const upload = await fetch(api + '/admin/cms/media', { method: 'POST', headers: { Cookie: `commerce_admin_session=${tokens.ADMIN}`, Origin: admin, 'X-Commerce-Admin': '1' }, body: form });
  assert.equal(upload.status, 201); const uploaded = await upload.json();
  assert.equal(uploaded.mimeType, 'image/webp'); assert.equal(uploaded.originalFilename, 'Original CMS image.png');
  await request(`/admin/cms/media/${uploaded.id}`, { role: 'ADMIN', method: 'PATCH', body: { altText: 'Persistent image alternative', caption: 'Persistent image caption' } });
  assert.equal((await request('/admin/cms/media?limit=100')).items.find((asset) => asset.id === uploaded.id).caption, 'Persistent image caption');
  const first = document('First published database snapshot');
  const purchase = node('commerce.product-add-to-cart', { source: 'selected', productId: product.id });
  first.tree.push(node('commerce.product-title', { source: 'selected', productId: product.id, level: 'h2' }), node('commerce.product-price', { source: 'selected', productId: product.id }), purchase);
  await request('/admin/cms/visual/pages/isolated-e2e/draft', { role: 'ADMIN', method: 'PUT', body: { content: first, expectedRevision: 0 } });
  await request('/storefront/cms/PAGE/isolated-e2e', { role: null, status: 404 });
  await request('/admin/cms/visual/pages/isolated-e2e/publish', { role: 'ADMIN', method: 'POST', body: { version: 1, expectedRevision: 1 }, status: 403 });
  await request('/admin/cms/visual/pages/isolated-e2e/draft', { method: 'PUT', body: { content: first, expectedRevision: 0 }, status: 409 });
  await request('/admin/cms/visual/pages/isolated-e2e/draft', { method: 'PUT', raw: JSON.stringify({ oversized: 'x'.repeat(230000) }), status: 413 });
  browser = await chromium.launch({ headless: true, executablePath: process.env.BUILDER_LAB_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--disable-gpu', '--renderer-process-limit=1'] });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await context.route('https://**', (route) => route.abort());
  await context.addCookies([{ name: 'commerce_admin_session', value: tokens.SUPER_ADMIN, domain: '127.0.0.1', path: '/api/v1' }]);
  const page = await context.newPage(); page.setDefaultTimeout(45000);
  const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(admin + '/cms/visual/pages/isolated-e2e');
  assert.equal((await context.request.post(admin + '/api/v1/cms/preview-session', { data: {}, headers: { Origin: 'https://untrusted.invalid', 'X-Commerce-Admin': '1' } })).status(), 403);
  assert.equal((await context.request.post(admin + '/api/v1/cms/preview-session', { data: {}, headers: { Origin: admin } })).status(), 403);
  await page.getByRole('checkbox', { name: 'Autosave', exact: true }).uncheck();
  const canvas = page.frameLocator('.lab-viewport iframe');
  await expect(canvas.locator('.lab-document')).toContainText('Authoritative isolated product');
  await canvas.getByRole('heading', { name: 'First published database snapshot' }).click();
  await page.getByRole('tab', { name: 'Content', exact: true }).click();
  await page.getByLabel('text', { exact: true }).fill('Edited through real Admin and PostgreSQL');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByLabel('Save status', { exact: true })).toHaveText('Saved to CMS');
  assert.equal((await request('/admin/cms/visual/pages/isolated-e2e')).revision, 2);
  await request('/storefront/cms/PAGE/isolated-e2e', { role: null, status: 404 });
  await page.getByRole('button', { name: 'Publication', exact: true }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Publish saved version', exact: true }).click();
  await expect.poll(async () => (await request('/admin/cms/visual/pages/isolated-e2e')).publication?.version, { timeout: 45000 }).toBe(2);
  const publicPage = await context.newPage();
  publicPage.on('pageerror', (error) => errors.push(error.message));
  const response = await publicPage.goto(store + '/isolated-e2e'); assert.equal(response.status(), 200);
  await expect(publicPage.getByRole('heading', { name: 'Edited through real Admin and PostgreSQL' })).toBeVisible();
  await expect(publicPage.getByRole('heading', { name: 'Authoritative isolated product' })).toBeVisible();
  await publicPage.locator(`[data-lab-id="${purchase.id}"] .pdp-primary-actions button`).first().click();
  await expect.poll(() => publicPage.evaluate(() => JSON.parse(localStorage.getItem('commerce-cart-v1') || '[]').length)).toBe(1);
  const cart = await publicPage.evaluate(() => JSON.parse(localStorage.getItem('commerce-cart-v1')));
  assert.equal(cart[0].productId, product.id); assert.equal(cart[0].price, 129); assert.equal(cart[0].quantity, 1);
  const template = (type, text) => ({ format: 'ds-mart-template', schemaVersion: 1, type, name: text, document: { ...document(text), registryVersion: 1, tree: [{ ...first.tree[0], props: { ...first.tree[0].props, text } }] } });
  const header = await request('/admin/cms/visual/site/templates/e2e-header/draft', { method: 'PUT', body: { content: template('header', 'Real released header'), expectedRevision: 0 } });
  const footer = await request('/admin/cms/visual/site/templates/e2e-footer/draft', { method: 'PUT', body: { content: template('footer', 'Real released footer'), expectedRevision: 0 } });
  const design = await request('/admin/cms/visual/site/designs/e2e-design/draft', { method: 'PUT', body: { content: { format: 'ds-mart-site-design', schemaVersion: 1, tokens: defaultDesign }, expectedRevision: 0 } });
  const release = await request('/admin/cms/visual/site/releases/default/draft', { method: 'PUT', body: { content: { format: 'ds-mart-site-release', schemaVersion: 1, designVersionId: design.versionId, assignments: [{ type: 'header', versionId: header.versionId, condition: { scope: 'global' } }, { type: 'footer', versionId: footer.versionId, condition: { scope: 'global' } }] }, expectedRevision: 0 } });
  await request('/admin/cms/visual/site/releases/default/publish', { method: 'POST', body: { version: release.version, expectedRevision: release.revision, dependencies: { [header.documentId]: header.revision, [footer.documentId]: footer.revision, [design.documentId]: design.revision } }, status: 201 });
  await publicPage.reload();
  await expect(publicPage.getByRole('heading', { name: 'Real released header' })).toBeVisible();
  await expect(publicPage.getByRole('heading', { name: 'Real released footer' })).toBeVisible();
  const renderedIds = await publicPage.locator('[data-lab-id]').evaluateAll((elements) => elements.map((element) => element.getAttribute('data-lab-id')));
  assert.equal(new Set(renderedIds).size, renderedIds.length, 'Header/body/footer retain separate render identities even when stored UUIDs match');
  for (const width of [1280, 768, 390]) { await publicPage.setViewportSize({ width, height: 900 }); assert(await publicPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Overflow at ${width}`); }
  await publicPage.goto(store + '/cart');
  await expect(publicPage.getByRole('heading', { name: 'Real released header' })).toHaveCount(0);
  assert.equal((await fetch(admin + '/api/v1/cms/visual-preview/isolated-e2e/2')).status, 404);
  const access = await page.evaluate(async () => {
    const response = await fetch('/api/v1/cms/preview-session', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Commerce-Admin': '1' }, body: JSON.stringify({ kind: 'PAGE', key: 'isolated-e2e', version: 2, expectedRevision: 3 }) });
    if (!response.ok) throw Error(`Preview grant ${response.status}: ${await response.text()}`);
    return response.json();
  });
  assert(!access.token, 'Raw preview tokens never enter client JSON');
  const preview = await context.newPage(); preview.on('pageerror', (error) => errors.push(error.message)); await preview.goto(admin + access.url);
  await expect(preview.locator('.lab-document')).toContainText('Edited through real Admin and PostgreSQL'); await preview.close();
  assert.equal((await context.request.get(admin + '/api/v1/cms/visual-preview/isolated-e2e/2')).status(), 404, 'Authenticated requests still require a preview grant');
  const grantId = new URL(admin + access.url).searchParams.get('grant');
  await db.cmsPreviewSession.update({ where: { id: grantId }, data: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await context.request.get(admin + access.url)).status(), 404, 'Expired previews fail closed');
  await publicPage.goto(store + '/isolated-e2e');
  const live = await request('/admin/cms/visual/pages/isolated-e2e');
  await request('/admin/cms/visual/pages/isolated-e2e/restore', { method: 'POST', body: { sourceVersion: 1, expectedRevision: live.revision }, status: 201 });
  assert.equal((await request('/storefront/cms/PAGE/isolated-e2e', { role: null })).content.tree[0].props.text, 'Edited through real Admin and PostgreSQL');
  const restored = await request('/admin/cms/visual/pages/isolated-e2e');
  await request('/admin/cms/visual/pages/isolated-e2e/rollback', { method: 'POST', body: { version: 1, expectedRevision: restored.revision }, status: 201 });
  await publicPage.reload(); await expect(publicPage.getByRole('heading', { name: 'First published database snapshot' })).toBeVisible();
  const rolledBack = await request('/admin/cms/visual/pages/isolated-e2e');
  await request('/admin/cms/visual/pages/isolated-e2e/unpublish', { method: 'POST', body: { expectedRevision: rolledBack.revision }, status: 201 });
  await request('/storefront/cms/PAGE/isolated-e2e', { role: null, status: 410 });
  const withdrawn = await publicPage.reload(); assert.equal(withdrawn.status(), 404, 'Withdrawn visual route must have an actual HTTP 404');
  await expect(publicPage.getByRole('heading', { name: 'Page not found', exact: true })).toBeVisible();
  await request('/admin/cms/visual/pages/autosave-e2e/draft', { method: 'PUT', body: { content: { ...document('Autosave initial'), registryVersion: 1 }, expectedRevision: 0 } });
  const auto = await context.newPage(); auto.on('pageerror', (error) => errors.push(error.message));
  await auto.goto(admin + '/cms/visual/pages/autosave-e2e');
  await expect(auto.getByRole('checkbox', { name: 'Autosave', exact: true })).toBeChecked();
  await auto.frameLocator('.lab-viewport iframe').getByRole('heading', { name: 'Autosave initial' }).click();
  await auto.getByRole('tab', { name: 'Content', exact: true }).click();
  await auto.getByLabel('text', { exact: true }).fill('Debounced and persisted automatically');
  await expect.poll(async () => (await request('/admin/cms/visual/pages/autosave-e2e')).revision, { timeout: 45000 }).toBe(2);
  await expect(auto.getByLabel('Save status', { exact: true })).toHaveText('Saved to CMS');
  await request('/storefront/cms/PAGE/autosave-e2e', { role: null, status: 404 });
  assert.equal(await db.cmsSaveOperation.count({ where: { key: 'autosave-e2e' } }), 1);
  await context.setOffline(true);
  await auto.getByLabel('text', { exact: true }).fill('Offline local change');
  await expect(auto.getByText('Offline — local changes are retained')).toBeVisible();
  await context.setOffline(false);
  await expect.poll(async () => (await request('/admin/cms/visual/pages/autosave-e2e')).revision, { timeout: 45000 }).toBe(3);
  await auto.getByRole('checkbox', { name: 'Autosave', exact: true }).uncheck();
  await auto.getByLabel('text', { exact: true }).fill('Preview flushes this edit');
  await auto.getByRole('button', { name: 'Preview saved version', exact: true }).click();
  await expect(auto.frameLocator('iframe[title="Authenticated saved version"]').getByRole('heading', { name: 'Preview flushes this edit' })).toBeVisible();
  assert.equal((await request('/admin/cms/visual/pages/autosave-e2e')).revision, 4);
  assert.deepEqual(errors, []);
  console.log('PASS: fresh production artifacts + real Admin sessions/API/PostgreSQL/Storefront; draft isolation, manual edit/save/publication, authoritative catalog, CAS/RBAC/413, restore isolation, rollback, withdrawal and responsive output.');
} finally {
  await browser?.close();
  for (const child of children.reverse()) { child.kill(); }
  await Promise.all(children.map((child) => child.exitCode !== null ? undefined : new Promise((resolve) => child.once('exit', resolve))));
  for (const stream of streams) stream.end();
  await db.$disconnect();
}
