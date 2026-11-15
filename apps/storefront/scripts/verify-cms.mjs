import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load as sharedFixture } from '../../admin/scripts/builder-lab-fixtures.mjs';

const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
const stub = (name) => { function TestComponent(props) { return React.createElement('div', { 'data-component': name }, props.children); } return TestComponent; };
const fallback = { siteName: 'DS Mart', theme: { primary: '#0076AB', background: '#F5F8FC', foreground: '#0B2344', surface: '#FFFFFF', border: '#DFE8F2' }, home: [] };
const storefront = { fallbackConfig: fallback, resolveApiBaseUrl: () => 'https://api.test/api/v1', imageUrl: (url) => url?.startsWith('/') ? `https://api.test${url}` : url, product: (p) => p, getCategories: async () => [], getFeaturedProducts: async () => [] };
function load(path, overrides = {}, extra = '') {
  const source = readFileSync(new URL(path, root), 'utf8') + extra;
  const code = ts.transpileModule(source, { fileName: path, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const loaded = { exports: {} };
  const localRequire = (id) => {
    if (id in overrides) return overrides[id];
    if (id === 'react') return { ...React, cache: (fn) => fn };
    if (id === 'next/navigation') return { unstable_rethrow() {}, notFound() { throw new Error('NEXT_NOT_FOUND'); } };
    if (id === 'next/link') return { __esModule: true, default: (props) => React.createElement('a', props) };
    if (id.includes('storefront')) return storefront;
    if (id.startsWith('.')) return new Proxy({}, { get: (_, name) => stub(String(name)) });
    return require(id);
  };
  new Function('require', 'exports', 'module', code)(localRequire, loaded.exports, loaded);
  return loaded.exports;
}
async function materialize(node) {
  node = await node;
  if (Array.isArray(node)) return Promise.all(node.map(async (child, index) => { const value = await materialize(child); return React.isValidElement(value) ? React.cloneElement(value, { key: value.key ?? index }) : value; }));
  if (!React.isValidElement(node)) return node;
  if (typeof node.type === 'function') return materialize(node.type(node.props));
  return React.cloneElement(node, {}, await materialize(node.props.children));
}

// Proxy status must be decided before Next starts streaming its root layout.
{
  const previous = process.env.CMS_VISUAL_PAGES_ENABLED, previousSite = process.env.CMS_VISUAL_SITE_ENABLED;
  const original = globalThis.fetch;
  class PublicResponse extends Response { static next() { return { kind: 'next' }; } }
  const next = PublicResponse;
  const { proxy } = load('src/proxy.ts', { 'next/server': { NextResponse: next } });
  const req = (path) => ({ method: 'GET', url: `https://store.test${path}`, nextUrl: { pathname: path } });
  try {
    process.env.CMS_VISUAL_PAGES_ENABLED = 'true';
    for (const status of [404, 410]) {
      const calls = [];
      globalThis.fetch = async (url, options) => { calls.push({ url: String(url), options }); return String(url).endsWith('/cms/not-found') ? new Response('<h1>Published 404 design</h1>') : new Response(null, { status }); };
      const response = await proxy(req('/about')); assert.equal(response.status, 404); assert.match(await response.text(), /Published 404 design/); assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
      assert.equal(new URL(calls.at(-1).url).hostname, '127.0.0.1'); assert.equal(calls.at(-1).options.headers.Cookie, undefined);
    }
    globalThis.fetch = async () => new Response(null, { status: 503 });
    assert.equal((await proxy(req('/about'))).kind, 'next');
    globalThis.fetch = async () => { throw Error('offline'); };
    assert.equal((await proxy(req('/about'))).kind, 'next');
    for (const path of ['/cart', '/checkout/payment', '/orders/123']) assert.equal((await proxy(req(path))).kind, 'next');
    process.env.CMS_VISUAL_PAGES_ENABLED = 'false'; process.env.CMS_VISUAL_SITE_ENABLED = 'false';
    assert.equal((await proxy(req('/about'))).kind, 'next');
  } finally { globalThis.fetch = original; if (previous === undefined) delete process.env.CMS_VISUAL_PAGES_ENABLED; else process.env.CMS_VISUAL_PAGES_ENABLED = previous; if (previousSite === undefined) delete process.env.CMS_VISUAL_SITE_ENABLED; else process.env.CMS_VISUAL_SITE_ENABLED = previousSite; }
}
const html = async (node) => renderToStaticMarkup(await materialize(node));
const envelope = (content, assets = []) => ({ content, assets, version: 1 });
const originalFetch = globalThis.fetch;
try {
  const signing = load('src/lib/cms-revalidation.ts'), invalidatedPaths = [];
  const revalidation = load('src/app/api/cms-revalidate/route.ts', { '../../../lib/cms-revalidation': signing, 'next/cache': { revalidatePath: (...args) => invalidatedPaths.push(args) } });
  const signingKey = 'isolated-regression-secret-32-characters', originalKey = process.env.CMS_REVALIDATION_SECRET;
  const eventBody = JSON.stringify({ sequence: '1', kind: 'PAGE', key: 'about', action: 'UNPUBLISHED' });
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', signingKey).update(timestamp + '.' + eventBody).digest('hex');
  assert.throws(() => signing.validateRevalidation(eventBody, '1000000000000', signature, signingKey), /Unauthorized/);
  assert.throws(() => signing.validateRevalidation(eventBody, timestamp, '0'.repeat(64), signingKey), /Unauthorized/);
  assert.throws(() => signing.validateRevalidation(eventBody.replace('about', '../cart'), timestamp, signature, signingKey), /Unauthorized/);
  try {
    process.env.CMS_REVALIDATION_SECRET = signingKey;
    const request = () => new Request('https://shop.test/api/cms-revalidate', { method: 'POST', headers: { 'X-CMS-Timestamp': timestamp, 'X-CMS-Signature': signature }, body: eventBody });
    assert.equal((await revalidation.POST(request())).status, 200);
    assert.deepEqual(invalidatedPaths, [['/about'], ['/'], ['/sitemap.xml']]);
    assert.equal((await revalidation.POST(request())).status, 200);
    assert.equal(invalidatedPaths.length, 3, 'authenticated retry is idempotent');
    assert.equal((await revalidation.POST(new Request('https://shop.test/api/cms-revalidate', { method: 'POST', body: 'x'.repeat(8193) }))).status, 413);
    assert.equal((await revalidation.POST(new Request('https://shop.test/api/cms-revalidate', { method: 'POST', body: eventBody }))).status, 401);
  } finally { if (originalKey === undefined) delete process.env.CMS_REVALIDATION_SECRET; else process.env.CMS_REVALIDATION_SECRET = originalKey; }
  const catalogAdapter = load('src/lib/storefront.ts');
  const oldWindow = globalThis.window, oldPublicApi = process.env.NEXT_PUBLIC_STOREFRONT_API_URL, oldPrivateApi = process.env.STOREFRONT_API_BASE_URL;
  try {
    globalThis.window = {};
    process.env.NEXT_PUBLIC_STOREFRONT_API_URL = 'https://public-api.test/api/v1/';
    process.env.STOREFRONT_API_BASE_URL = 'http://private-internal.test/api/v1';
    const browserAdapter = load('src/lib/storefront.ts');
    assert.equal(browserAdapter.resolveApiBaseUrl(), 'https://public-api.test/api/v1', 'native browser helpers must not read the private server API address');
  } finally {
    if (oldWindow === undefined) delete globalThis.window; else globalThis.window = oldWindow;
    if (oldPublicApi === undefined) delete process.env.NEXT_PUBLIC_STOREFRONT_API_URL; else process.env.NEXT_PUBLIC_STOREFRONT_API_URL = oldPublicApi;
    if (oldPrivateApi === undefined) delete process.env.STOREFRONT_API_BASE_URL; else process.env.STOREFRONT_API_BASE_URL = oldPrivateApi;
  }
  const publicPrice = { id: 'price', name: 'Price', slug: 'price', currency: 'BDT', price: '100', effectivePrice: '80', availableStock: 1 };
  assert.equal(catalogAdapter.product({ ...publicPrice, compareAtPrice: '150' }).compareAtPrice, 150);
  assert.equal(catalogAdapter.product({ ...publicPrice, compareAtPrice: '70' }).compareAtPrice, 100);
  assert.equal(catalogAdapter.product(publicPrice).compareAtPrice, 100, 'old DTOs retain sale regular-price fallback');
  const purchase = load('src/components/product-purchase.tsx', {
    '../lib/cart': { useCart: () => ({ lines: [] }) },
    'next/navigation': { useRouter: () => ({ push() {} }) },
    '../lib/i18n': { useLanguage: () => ({ t: (key) => key, formatPrice: (n) => `BDT ${n}`, formatNumber: String, isBn: false }) },
  });
  const purchaseProps = { product: { id: 'product', name: 'Real catalog product', price: 100, availableStock: 3, variants: [{ id: 'variant', name: 'Option', price: 120, availableStock: 3 }] }, variantId: 'variant', onVariantChange() {} };
  const purchaseHtml = (view, instanceId) => renderToStaticMarkup(React.createElement(purchase.ProductPurchase, { ...purchaseProps, view, instanceId }));
  const fullPurchase = purchaseHtml('full');
  for (const part of ['price', 'stock', 'variants', 'cart']) assert(fullPurchase.includes(`data-purchase-part="${part}"`));
  for (const part of ['price', 'stock', 'variants', 'cart']) {
    const result = purchaseHtml(part, 'widget');
    assert(result.includes(`data-purchase-part="${part}"`));
    for (const other of ['price', 'stock', 'variants', 'cart'].filter((value) => value !== part)) assert(!result.includes(`data-purchase-part="${other}"`));
    assert(!result.includes('pdp-mobile-sticky-bar'), 'composed widgets do not duplicate the native sticky bar');
  }
  assert(purchaseHtml('cart', 'first').includes('id="first-quantity"'));
  assert(purchaseHtml('cart', 'second').includes('aria-describedby="second-quantity-help"'));
  assert(fullPurchase.includes('id="product-quantity"'), 'native default keeps its existing quantity contract');
  const catalogProduct = { id: '00000000-0000-4000-8000-000000000001', name: 'Authoritative catalog title', slug: 'catalog-title', price: 100, currency: 'BDT', availableStock: 3, inStock: true };
  const productQueries = [];
  const liveDocument = load('src/components/visual-commerce/document.tsx', {
    '@commerce/visual-renderer': sharedFixture('renderer'),
    '../../lib/visual-catalog': { visualSelectedProducts: async (ids) => { assert.deepEqual(ids, [catalogProduct.id]); return [catalogProduct]; }, visualProducts: async (query) => { productQueries.push(query); return [catalogProduct]; }, visualCategories: async () => [], visualCatalogRead: async () => ({ total: 2, averageRating: 4.5 }) },
    './product-state': { VisualProductState: ({ children }) => children, VisualProductControl: stub('native-purchase'), VisualCartLink: stub('cart') },
  });
  const liveNode = (type, props, suffix) => ({ id: `00000000-0000-4000-8000-00000000000${suffix}`, type, props, styles: { source: 'local', values: { background: '#ffffff', color: '#123456', padding: 0, margin: 0, radius: 0 }, bindings: {} }, slots: {} });
  const livePage = { format: 'ds-mart-page', schemaVersion: 2, registryVersion: 2, title: 'Live', design: { source: 'site' }, tree: [liveNode('commerce.product-title', { source: 'selected', productId: catalogProduct.id, level: 'h2' }, 2), liveNode('commerce.product-grid', { source: 'context', limit: 4, columns: 2 }, 3)] };
  const commerceFlag = process.env.CMS_VISUAL_COMMERCE_ENABLED;
  try {
    process.env.CMS_VISUAL_COMMERCE_ENABLED = 'false';
    await assert.rejects(liveDocument.PublishedVisualDocument({ document: livePage, assets: [] }), /disabled/);
    process.env.CMS_VISUAL_COMMERCE_ENABLED = 'true';
    const renderedLive = await html(React.createElement(liveDocument.PublishedVisualDocument, { document: livePage, assets: [], context: { route: 'search' }, query: { q: 'cotton', sort: 'price-desc', min: '10', max: 'javascript:bad' } }));
    assert(renderedLive.includes('<h2>Authoritative catalog title</h2>'));
    assert.equal(productQueries[0].get('search'), 'cotton');
    assert.equal(productQueries[0].get('sortDirection'), 'desc');
    assert.equal(productQueries[0].get('minPrice'), '10');
    assert.equal(productQueries[0].has('maxPrice'), false);
  } finally { if (commerceFlag === undefined) delete process.env.CMS_VISUAL_COMMERCE_ENABLED; else process.env.CMS_VISUAL_COMMERCE_ENABLED = commerceFlag; }
  const cms = load('src/lib/cms.ts');
  globalThis.fetch = async () => new Response(null, { status: 410 });
  await assert.rejects(cms.getCmsPage('withdrawn'), /NEXT_NOT_FOUND/);
  let theme = { primary: '#123456', radius: 0, fontFamily: 'serif' };
  let settings = { storeName: 'Test Shop', tagline: 'Our tagline', description: 'Our description', logoAssetId: 'logo', footer: { columns: [], copyright: 'Custom copyright' } };
  globalThis.fetch = async (url) => Response.json(envelope(String(url).includes('/THEME/') ? theme : String(url).includes('/SITE_SETTINGS/') ? settings : { items: [] }, [{ id: 'logo', url: '/uploads/logo.webp' }]));
  let config = await cms.getCmsConfig();
  assert.equal(config.theme.primary, '#123456');
  assert.equal(config.tokens.radius, 0);
  assert.equal(config.theme.background, fallback.theme.background);
  assert.equal(config.siteName, 'Test Shop');
  const logo = load('src/components/brand-logo.tsx');
  const shell = load('src/components/store-shell.tsx', { '../lib/cms': cms, './brand-logo': logo, '../lib/i18n': { useLanguage: () => ({ t: (key) => key, locale: 'en', formatNumber: String }) } });
  const branding = await html(React.createElement(shell.Footer, { config }));
  for (const value of ['Test Shop', 'Our tagline', 'Our description', 'Custom copyright', 'https://api.test/uploads/logo.webp']) assert(branding.includes(value), value);
  assert(!(await html(React.createElement(logo.BrandLogo, { name: 'Other Shop' }))).includes('ds-mart.png'));
  const header = await html(React.createElement(shell.Header, { config }));
  assert(header.includes('Test Shop') && header.includes('https://api.test/uploads/logo.webp'));
  assert((await html(React.createElement(logo.BrandLogo, {}))).includes('/brand/ds-mart.png'));
  const layout = load('src/app/layout.tsx', { '../lib/cms': cms, 'next/font/google': { Hanken_Grotesk: () => ({}), Hind_Siliguri: () => ({}) }, 'next/server': { connection: async () => {} }, '../lib/tracking': { resolveTrackingConfig: () => ({}) } }, '\nexport { StoreFrame };');
  const metadata = await layout.generateMetadata();
  assert.equal(metadata.applicationName, 'Test Shop');
  assert.equal(metadata.description, 'Our description');
  const frame = await layout.StoreFrame({ children: null });
  assert.equal(frame.props.style['--lime'], '#123456');
  assert.equal(frame.props.style['--r-md'], '0px');
  const css = readFileSync(new URL('src/app/globals.css', root), 'utf8');
  for (const key of ['--c-ink', '--c-ink-2', '--c-muted', '--lime', '--bg-a', '--bg-b', '--bg-c', '--glass', '--glass-solid', '--c-line', '--r-md', '--r-lg', '--r-xl', '--gap', '--font-sans', '--body-size', '--heading-size', '--heading-font', '--secondary']) {
    assert(css.includes(`var(${key}`), `${key} is consumed by storefront styles`);
  }
  theme = {};
  config = await cms.getCmsConfig();
  assert.equal(config.theme.primary, fallback.theme.primary);
  const blocks = load('src/components/cms-sections.tsx', { '../lib/cms': { ...cms, sectionProducts: async () => [] } });
  const schema = load('../api/src/cms/cms-schema.ts');
  const types = Object.keys(schema.BLOCK_SCHEMAS);
  for (const type of types) {
    const config = { title: type, slides: [{ title: 'Slide' }], brands: [], collections: [], paragraphs: ['Text'], items: [], endsAt: '2099-01-01T00:00:00Z' };
    const element = blocks.CmsSections({ sections: [{ id: type, type, visible: true, config }], assets: [] });
    assert.equal(element.props.children.length, 1, `${type} admitted`);
    const rendered = await html(element);
    assert(rendered.includes('cms-section'), `${type} renders`);
    assert(/<section\b[^>]*>[\s\S]+<\/section>/.test(rendered), `${type} renderer produces content`);
  }
  assert.equal(await html(blocks.CmsSections({ sections: [{ id: 'bad', type: 'script', visible: true, config: {} }], assets: [] })), '');
  assert.equal(await html(blocks.CmsSections({ sections: [{ id: 'hidden', type: 'richText', visible: false, config: { paragraphs: ['Private'] } }], assets: [] })), '');
  let home = envelope({ title: 'Empty', sections: [] });
  const page = load('src/app/page.tsx', { '../lib/cms': { getHomePage: async () => home }, '../components/cms-sections': blocks, '../components/home-sections': { HomeSections: stub('fallback-home') } }, '\nexport { Home };');
  assert(!(await html(page.Home({ searchParams: Promise.resolve({ count: '2' }) }))).includes('fallback-home'));
  home = null;
  assert((await html(page.Home({}))).includes('fallback-home'));
  const canonicalPage = { format: 'ds-mart-page', schemaVersion: 2, registryVersion: 1, title: 'Canonical empty', design: { source: 'site' }, tree: [] };
  globalThis.fetch = async () => Response.json(envelope(canonicalPage));
  assert.deepEqual((await cms.published('PAGE', 'about')).content, canonicalPage);
  globalThis.fetch = async () => Response.json(envelope({ ...canonicalPage, registryVersion: 99 }));
  await assert.rejects(cms.published('PAGE', 'about'), (error) => error.reason === 'invalid');
  const dispatch = load('src/components/cms-page-content.tsx', { '@commerce/visual-renderer': sharedFixture('renderer'), './cms-sections': blocks });
  const emptyVisual = await html(React.createElement(dispatch.CmsPageContent, { content: canonicalPage, assets: [], showTitle: true }));
  assert(!emptyVisual.includes('fallback-home') && !emptyVisual.includes('<h1>'), 'empty canonical remains empty without legacy title injection');
  assert((await html(React.createElement(dispatch.CmsPageContent, { content: { title: 'Legacy title', sections: [] }, assets: [], showTitle: true }))).includes('Legacy title'));
  const outagePage = load('src/app/page.tsx', { '../lib/cms': { getHomePage: async () => { throw new cms.CmsUnavailableError('http'); } } }, '\nexport { Home };');
  await assert.rejects(outagePage.Home({}), cms.CmsUnavailableError);
  globalThis.fetch = async () => new Response(null, { status: 404 });
  assert.equal(await cms.published('PAGE', 'home'), null);
  globalThis.fetch = async () => new Response('Internal details', { status: 503 });
  await assert.rejects(cms.published('PAGE', 'home'), (e) => e.reason === 'http' && !e.message.includes('Internal'));
  globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(cms.published('PAGE', 'home'), (e) => e.reason === 'network');
  globalThis.fetch = async () => { throw new DOMException('expired', 'TimeoutError'); };
  await assert.rejects(cms.published('PAGE', 'home'), (e) => e.reason === 'timeout');
  for (const response of [() => new Response('{'), () => Response.json({ content: {}, assets: [] })]) {
    globalThis.fetch = async () => response();
    await assert.rejects(cms.published('PAGE', 'home'), (e) => e.reason === 'invalid');
  }
  globalThis.fetch = async () => new Response(null, { status: 404 });
  assert.equal((await cms.getCmsConfig()).siteName, 'DS Mart');
  console.log(`CMS regression checks passed: theme/defaults, branding/logo/SEO, ${types.length} blocks, unknown blocks, empty/missing home/count, HTTP/network/timeout/invalid responses.`);
} finally { globalThis.fetch = originalFetch; }
