import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateCommerceBindings } from './cms-commerce-bindings.js';

const page = (type: string, props: Record<string, unknown>) => ({ format: 'ds-mart-page', schemaVersion: 2, registryVersion: 2, title: 'Binding test', design: { source: 'site' }, tree: [{ id: randomUUID(), type, props, styles: { source: 'inherit', values: { background: '#ffffff', color: '#123456', padding: 0, margin: 0, radius: 0 }, bindings: {} }, slots: {} }] });
describe('live commerce publication bindings', () => {
  afterEach(() => vi.unstubAllEnvs());
  function fixture() {
    vi.stubEnv('CMS_VISUAL_COMMERCE_ENABLED', 'true');
    return { $queryRaw: vi.fn().mockResolvedValue([{ id: randomUUID() }]), cmsDocument: { findFirst: vi.fn().mockResolvedValue({ id: randomUUID() }) } };
  }
  it('leaves legacy and registry 1 content independent of commerce infrastructure', async () => {
    await validateCommerceBindings({} as never, { sections: [] });
    await validateCommerceBindings({} as never, { ...page('text.paragraph', { text: 'Copy', size: 16, align: 'left' }), registryVersion: 1, tree: [] });
  });
  it('requires an explicit capability and correct route context', async () => {
    vi.stubEnv('CMS_VISUAL_COMMERCE_ENABLED', 'false');
    await expect(validateCommerceBindings({} as never, page('commerce.product-price', { source: 'current' }))).rejects.toThrow('disabled');
    fixture();
    await expect(validateCommerceBindings({} as never, page('commerce.product-price', { source: 'current' }))).rejects.toThrow('Single Product');
    await expect(validateCommerceBindings({} as never, page('commerce.product-grid', { source: 'context', limit: 4, columns: 2 }))).rejects.toThrow('archive');
  });
  it('accepts product context only in a validated product template', async () => {
    const tx = fixture();
    await validateCommerceBindings(tx as never, { format: 'ds-mart-template', schemaVersion: 1, type: 'product', name: 'PDP', document: page('commerce.product-price', { source: 'current' }) });
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
  it('checks selected product visibility and category ancestry with parameterized SQL', async () => {
    const tx = fixture(), id = randomUUID();
    await validateCommerceBindings(tx as never, page('commerce.product-price', { source: 'selected', productId: id }));
    const sql = tx.$queryRaw.mock.calls[0][0];
    expect(sql.values).toContain(id);
    expect(sql.strings.join(' ')).toContain('deletedAt');
    expect(sql.strings.join(' ')).toContain('WITH RECURSIVE parents');
    tx.$queryRaw.mockResolvedValue([]);
    await expect(validateCommerceBindings(tx as never, page('commerce.product-price', { source: 'selected', productId: id }))).rejects.toThrow('not publicly available');
  });
  it('rejects hidden categories and unpublished navigation', async () => {
    const tx = fixture(); tx.$queryRaw.mockResolvedValue([]);
    await expect(validateCommerceBindings(tx as never, page('commerce.product-grid', { source: 'category', categoryId: randomUUID(), limit: 4, columns: 2 }))).rejects.toThrow('category');
    tx.cmsDocument.findFirst.mockResolvedValue(null as never);
    await expect(validateCommerceBindings(tx as never, page('site.navigation', { menuKey: 'main', direction: 'horizontal' }))).rejects.toThrow('published menu');
  });
});
