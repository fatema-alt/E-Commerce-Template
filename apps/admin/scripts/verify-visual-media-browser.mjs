import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

export async function verifyVisualMedia(page, context, _origin, apiOrigin) {
  const state = async () => (await context.request.get(`${apiOrigin}/visual-fixture/state`)).json();
  const initial = await state(), calls = [];
  page.on('request', (request) => { if (request.url().includes('/builder-lab/')) calls.push(request.url()); });
  await page.getByRole('button', { name: 'Manage Persistent image', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Persistent image', exact: true })).toBeVisible();
  await page.getByLabel('Alternative text', { exact: true }).fill('Persistent library alternative');
  await page.getByRole('button', { name: 'Save library alternative text', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Manage Persistent library alternative', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Manage Persistent library alternative', exact: true }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete unreferenced asset', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'retained by a CMS version' })).toBeVisible();
  await page.getByRole('button', { name: 'Close asset', exact: true }).click();
  await page.getByLabel('Upload CMS image', { exact: true }).setInputFiles({ name: 'persistent.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1kAAAAASUVORK5CYII=', 'base64') });
  await expect(page.getByRole('button', { name: 'Manage Uploaded image', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Manage Uploaded image', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Uploaded image', exact: true })).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete unreferenced asset', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Manage Uploaded image', exact: true })).toHaveCount(0);
  const final = await state(); assert.equal(final.assets.length, 2); assert.deepEqual(final.versions, initial.versions); assert.equal(final.publication, 'unchanged');
  assert.equal(await page.evaluate(() => window.__labStorageAccess), 0); assert.deepEqual(calls, []);
  console.log('PASS: persistent media upload/preview/metadata, retained-reference delete rejection, unreferenced delete and unchanged page/publication without Lab storage.');
}
