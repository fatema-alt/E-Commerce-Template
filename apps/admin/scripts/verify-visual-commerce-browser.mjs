import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

export async function verifyVisualCommerce(page, context, origin, apiOrigin) {
  const state = async () => (await context.request.get(`${apiOrigin}/visual-fixture/state`)).json();
  const initial = await state(), nodes = initial.versions[0].tree[0].slots.content;
  assert.equal(nodes.length, 19);
  const native = await context.newPage(), errors = [];
  native.on('pageerror', (error) => errors.push(error.message));
  const response = await native.goto(`${origin}/api/v1/cms/visual-preview/production-test/1`);
  assert.equal(response.status(), 200); assert.match(response.headers()['cache-control'], /no-store/);
  await expect(native.locator('.lab-document')).toContainText('Live public catalog product');
  await expect(native.locator('.lab-document')).toContainText('Sanitized public product copy');
  await expect(native.locator('.lab-document')).toContainText('Public store branding');
  await expect(native.locator('.lab-document')).toContainText('Shop catalog');
  await expect(native.locator('.lab-document')).toContainText('4.5 / 5 (2)');
  for (const node of nodes) await expect(native.locator(`[data-lab-id="${node.id}"]`)).toHaveCount(1);
  assert.deepEqual(errors, []); await native.close(); await page.close();
  page = await context.newPage(); page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}/cms/visual/pages/production-test`, { waitUntil: 'domcontentloaded' });
  // A fresh page must complete authoritative session hydration before inspecting
  // the iframe, especially after the native RSC graph's first compilation.
  await page.locator('.lab-viewport iframe').waitFor({ timeout: 45000 });
  const frame = page.frameLocator('.lab-viewport iframe');
  await expect(frame.locator('.lab-document')).toContainText('Live public catalog product');
  await expect(frame.locator('.lab-document')).toContainText('Sanitized public product copy');
  await expect(frame.locator('.lab-document')).toContainText('Shop catalog');
  await expect(frame.locator('.lab-document')).not.toContainText('Public data unavailable');
  const title = nodes.find((node) => node.type === 'commerce.product-title');
  await frame.locator(`[data-lab-id="${title.id}"] h1`).click();
  await page.getByRole('tab', { name: 'Style', exact: true }).click();
  await page.getByLabel('level', { exact: true }).selectOption({ label: 'h2' });
  await expect(frame.locator(`[data-lab-id="${title.id}"] h2`)).toContainText('Live public catalog product');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByLabel('Save status', { exact: true })).toHaveText('Saved to CMS');
  assert.equal((await state()).versions.at(-1).tree[0].slots.content.find((node) => node.id === title.id).props.level, 'h2');
  await page.getByRole('button', { name: 'Duplicate selected', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Redo', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByLabel('Save status', { exact: true })).toHaveText('Saved to CMS');
  const saved = (await state()).versions.at(-1), ids = saved.tree[0].slots.content.map((node) => node.id);
  assert.equal(ids.length, 20); assert.equal(new Set(ids).size, 20); assert.equal(saved.registryVersion, 2);
  for (const [label, width] of [['Desktop', 1280], ['Tablet', 768], ['Mobile', 390]]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect.poll(() => frame.locator('html').evaluate(() => innerWidth)).toBe(width);
  }
  assert.equal((await state()).publication, 'unchanged');
  assert.equal(await page.evaluate(() => window.__labStorageAccess), 0);
  assert.deepEqual(errors, []);
  console.log('PASS: all 19 real-data commerce/site editor and native RSC bindings, property edits, nested UUID save/duplicate/undo/redo and responsive iframe widths without publication.');
}
