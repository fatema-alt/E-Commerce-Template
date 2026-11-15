import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { validateTemplate, validateSiteDesign, validateSiteRelease, resolveAssignments, templateTypes } from '../runtime/site.js';
import { defaultDesign } from '../runtime/design.js';
const page = () => ({ format: 'ds-mart-page', schemaVersion: 2, registryVersion: 1, title: 'Template', design: { source: 'site' }, tree: [] });
const release = (assignments) => ({ format: 'ds-mart-site-release', schemaVersion: 1, designVersionId: null, assignments });
test('site contracts validate eight template types, design tokens and strict envelopes', () => {
  for (const type of templateTypes) assert.equal(validateTemplate({ format: 'ds-mart-template', schemaVersion: 1, type, name: type, document: page() }).type, type);
  assert.deepEqual(validateSiteDesign({ format: 'ds-mart-site-design', schemaVersion: 1, tokens: defaultDesign }).tokens, defaultDesign);
  assert.throws(() => validateSiteDesign({ format: 'ds-mart-site-design', schemaVersion: 1, tokens: { ...defaultDesign, css: 'evil' } }));
  assert.throws(() => validateTemplate({ format: 'ds-mart-template', schemaVersion: 1, type: 'header', name: 'Header', document: { ...page(), registryVersion: 99 } }));
  assert.throws(() => validateSiteRelease({ ...release([]), script: 'evil' }));
  assert.throws(() => validateSiteDesign({ format: 'ds-mart-site-design', schemaVersion: 1, get tokens() { throw Error('getter executed'); } }), /Non-JSON/);
});
test('assignment resolution is deterministic and rejects equal-priority conflicts', () => {
  const global = randomUUID(), product = randomUUID(), specific = randomUUID(), id = randomUUID();
  const value = release([
    { type: 'header', versionId: global, condition: { scope: 'global' } },
    { type: 'header', versionId: product, condition: { scope: 'route', route: 'product' } },
    { type: 'header', versionId: specific, condition: { scope: 'product', id } },
  ]);
  assert.equal(resolveAssignments(value, { route: 'product', productId: id }).header, specific);
  assert.equal(resolveAssignments(value, { route: 'product', productId: randomUUID() }).header, product);
  assert.equal(resolveAssignments(value, { route: 'shop' }).header, global);
  assert.equal(resolveAssignments({ ...value, assignments: [...value.assignments].reverse() }, { route: 'product', productId: id }).header, specific);
  assert.throws(() => validateSiteRelease(release([value.assignments[0], { ...value.assignments[0], versionId: randomUUID() }])), /Ambiguous/);
  assert.throws(() => validateSiteRelease(release([{ type: 'product', versionId: product, condition: { scope: 'global' } }])), /Incompatible/);
  assert.throws(() => validateSiteRelease(release([{ type: 'shop', versionId: product, condition: { scope: 'route', route: 'product' } }])), /Incompatible/);
  assert.throws(() => validateSiteRelease(release(Array.from({ length: 65 }, () => value.assignments[0]))));
  assert.throws(() => validateSiteRelease({ ...release([value.assignments[0]]), designVersionId: global }), /design cannot also/);
});
